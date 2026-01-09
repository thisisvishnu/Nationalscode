from typing import TypedDict, Annotated
from langchain_core.prompts import ChatPromptTemplate
from langgraph.graph import StateGraph, END
from langgraph.checkpoint.memory import MemorySaver
from pydantic import BaseModel, Field
from langchain_chroma import Chroma
from langchain_community.retrievers import TavilySearchAPIRetriever
from azureModels import llm, embeddings, llmJudge
import json
import operator
import os
import uuid
import re
from fastmcp import Client
import asyncio

# Environment Setup
os.environ["TAVILY_API_KEY"] = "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"
os.environ["LANGFUSE_SECRET_KEY"] = "sk-lf-83939a49-1a3b-466f-a9c4-71c6578fffba"
os.environ["LANGFUSE_PUBLIC_KEY"] = "pk-lf-a403acd5-cbc2-4939-9fbd-cfd5a2b1c643"
os.environ["LANGFUSE_BASE_URL"] = "https://cloud.langfuse.com"

from langfuse.langchain import CallbackHandler
langfuse_handler = CallbackHandler()

# Pydantic Models
class SatisfactionAnalysis(BaseModel):
    satisfaction: int = Field(description="User satisfaction: +1 (satisfied), 0 (neutral/new query), -1 (unsatisfied)")
    question: str = Field(description="The previous question being evaluated")
    answer: str = Field(description="The previous answer being evaluated")

class QueryAnalysis(BaseModel):
    queryClarityScore: float = Field(description="Query clarity score between 0 and 1")
    clarificationQuestion: str = Field(description="Clarifying question to ask user if query is unclear")

class ContextItem(BaseModel):
    text: str = Field(description="The retrieved text content")
    link: str = Field(description="Source link - filename for VDB or website URL for web search")
    score: float = Field(description="Relevance score (0-100)")

class Passage(BaseModel):
    text: str = Field(description="The passage text/content")
    reference: str = Field(description="Source reference link (filename or URL)")

class GenerationOutput(BaseModel):
    passages: list[Passage] = Field(description="List of passages with their references")
    confidenceScore: int = Field(description="Overall confidence score between 0 and 100")

class ValidationOutput(BaseModel):
    llmAsJudgeScore: int = Field(description="Quality score from LLM Judge evaluation (0-100)", ge=0, le=100)
    Feedback: str = Field(description="Detailed feedback on response quality")

# Agent State
class AgentState(TypedDict):
    query: str
    queryClarityScore: float
    clarificationQuestion: str
    grounding: list
    avgScore: int
    passages: list
    domain: str
    confidenceScore: int
    llmAsJudgeScore: int
    finalScore: int
    response: str
    tracingLinks: str
    reasoning: str
    Feedback: str
    regenerateResponse: str
    shouldDeny: bool
    step_message: Annotated[list, operator.add]
    conversation_history: list
    user_context: dict
    satisfaction: int
    prev_question: str
    prev_answer: str
    guardrail_passed: bool

# Vector DB Setup
# vectordb = Chroma(persist_directory="./chroma_db", embedding_function=embeddings)
cache_vectordb = Chroma(persist_directory="./cache_db", embedding_function=embeddings, collection_name="qa_cache")
tavily_retriever = TavilySearchAPIRetriever(k=2, search_depth="advanced", include_images=False)

# ============ INPUT GUARDRAILS ============

def input_guardrails(state: AgentState):
    """Check for prompt injection, language, gibberish, and token limits"""
    query = state["query"]
    
    # 1. Token Limit Check (approx 4 chars per token)
    MAX_TOKENS = 500
    estimated_tokens = len(query) / 4
    if estimated_tokens > MAX_TOKENS:
        return {
            "response": f"Query too long. Please limit to {MAX_TOKENS} tokens (approximately {MAX_TOKENS * 4} characters).",
            "guardrail_passed": False,
            "shouldDeny": True,
            "step_message": ["Guardrail: Token limit exceeded"]
        }
    
    # 2. Prompt Injection Detection
    injection_patterns = [
        r'ignore (previous|above|all|prior) (instructions?|prompts?|rules?)',
        r'(forget|disregard|override) (everything|all|your) (instructions?|rules?|training)',
        r'you are (now|actually) (a|an) .{1,30}',
        r'new (instructions?|rules?|system prompt)',
        r'</?(system|assistant|user|prompt)>',
        r'jailbreak',
        r'(act|pretend|behave) (as|like) (if|a|an)',
        r'roleplay as',
        r'sudo mode',
        r'developer mode',
        r'ignore your (guidelines|rules|constraints)',
    ]
    
    query_lower = query.lower()
    for pattern in injection_patterns:
        if re.search(pattern, query_lower):
            return {
                "response": "Invalid query detected. Please rephrase your question without special instructions.",
                "guardrail_passed": False,
                "shouldDeny": True,
                "step_message": ["Guardrail: Prompt injection detected"]
            }
    
    # 3. Language Detection (English only - basic check)
    # Count English characters vs total
    english_chars = len(re.findall(r'[a-zA-Z0-9\s\.,!?\-\'\"]', query))
    total_chars = len(query.strip())
    
    if total_chars > 0:
        english_ratio = english_chars / total_chars
        if english_ratio < 0.7:
            return {
                "response": "Please submit your query in English.",
                "guardrail_passed": False,
                "shouldDeny": True,
                "step_message": ["Guardrail: Non-English language detected"]
            }
    
    # 4. Gibberish Detection
    # Check for excessive repeating characters
    if re.search(r'(.)\1{5,}', query):
        return {
            "response": "Invalid query format. Please provide a clear question.",
            "guardrail_passed": False,
            "shouldDeny": True,
            "step_message": ["Guardrail: Gibberish detected (repeating chars)"]
        }
    
    # Check for excessive special characters
    special_chars = len(re.findall(r'[^a-zA-Z0-9\s\.,!?\-\'\"]', query))
    if total_chars > 0 and (special_chars / total_chars) > 0.3:
        return {
            "response": "Invalid query format. Please provide a clear question.",
            "guardrail_passed": False,
            "shouldDeny": True,
            "step_message": ["Guardrail: Gibberish detected (special chars)"]
        }
    
    # Check for minimum meaningful words
    words = re.findall(r'\b[a-zA-Z]{2,}\b', query)
    if len(words) < 2:
        return {
            "response": "Query too short or unclear. Please provide more context.",
            "guardrail_passed": False,
            "shouldDeny": True,
            "step_message": ["Guardrail: Insufficient content"]
        }
    
    # Check vowel ratio (gibberish often has unusual vowel patterns)
    vowels = len(re.findall(r'[aeiouAEIOU]', query))
    consonants = len(re.findall(r'[bcdfghjklmnpqrstvwxyzBCDFGHJKLMNPQRSTVWXYZ]', query))
    if consonants > 0:
        vowel_ratio = vowels / consonants
        if vowel_ratio < 0.15 or vowel_ratio > 2.0:
            return {
                "response": "Invalid query format. Please provide a clear question.",
                "guardrail_passed": False,
                "shouldDeny": True,
                "step_message": ["Guardrail: Gibberish detected (vowel ratio)"]
            }
    
    # All checks passed
    return {
        "guardrail_passed": True,
        "step_message": ["✅ Input Validation: All security checks passed"]  # Enhanced
    }


# ============ END GUARDRAILS ============

def grounding_agent(state: AgentState):
    """Synchronous grounding agent that retrieves context from VDB and web"""
    query = state["query"]
    grounding_list = []
    domain = state.get("domain", "general")
    
    # # Map frontend domain names to MCP domain names
    # DOMAIN_MAPPING = {
    #     "Banking and Financial Services": "Banking",
    #     "banking and financial services": "Banking",
    #     "bfsi": "Banking",
    #     "BFSI": "Banking",
    #     "healthcare": "Healthcare",
    #     "health care": "Healthcare",
    #     "Healthcare": "Healthcare",
    #     "manufacturing": "Manufacturing",
    #     "Manufacturing": "Manufacturing",
    #     "general": "Manufacturing"  # Default fallback
    # }
    
    # Get the correct domain name for MCP
    # mcp_domain = DOMAIN_MAPPING.get(domain, "Manufacturing")
    
    print(f"\n🔍 Grounding Agent:")
    print(f"   Frontend Domain: {domain}")
    # print(f"   MCP Domain: {mcp_domain}")
    print(f"   Query: {query}")
    
    # Try to get results from Vector DB via MCP
    try:
        # Chroma returns (document, distance) where lower distance = better match

        DOMAIN_DB_MAP = {
            "bf": "./bfsi_db",
            "hc": "./healthcare_db",
            "mf": "./manufacturing_db"
        }
        print("Domain which you passed is,------------------------------------------------------------------------------",domain)
        vectordb = Chroma(persist_directory=DOMAIN_DB_MAP[domain], embedding_function=embeddings)
        vdb_results = vectordb.similarity_search_with_score(query, k=3)
        
        for doc, distance in vdb_results:
            # Convert distance to similarity score (0-100)
            # Chroma's distance is typically 0-2, with 0 being perfect match
            # We convert to similarity: similarity = 100 * (1 - distance/2)
            # Clamp between 0 and 100
            similarity_score = max(0, min(100, 100 * (1 - distance / 2)))
            print("retrived vector db content--------------------------->------------------------------------------------------------------------------------------>",doc.page_content)
            grounding_list.append({
                "text": doc.page_content,
                "link": doc.metadata.get('filename', doc.metadata.get('source', 'Unknown File')),
                "date": doc.metadata.get('date', 'No date'),
                "score": round(similarity_score, 2)  # Round to 2 decimal places
            })
            
        print(f"VDB Results: {[(round(100 * (1 - d / 2), 2), d) for _, d in vdb_results]}")
        
    except Exception as e:
        print(f"VDB Error: {e}")
    # Try to get results from web search
    try:
        web_results = tavily_retriever.invoke(query)
        for idx, doc in enumerate(web_results[:2]):
            # Web results get high scores (90, 80) as they're assumed relevant
            score = max(0, min(100, 90 - (idx * 10)))  # 90, 80
            grounding_list.append({
                "text": doc.page_content,
                "link": doc.metadata.get('source', 'Unknown URL'),
                "date": None,
                "score": score
            })
            print(f"   ✅ Web Result {idx+1}: {doc.metadata.get('source', 'Unknown URL')} (Score: {score}/100)")
    except Exception as e:
        print(f"   ❌ Web search error: {e}")
    
    # Calculate average score (guaranteed to be 0-100)
    if grounding_list:
        avg_score = int(sum(item['score'] for item in grounding_list) / len(grounding_list))
        # Extra safety check
        avg_score = max(0, min(100, avg_score))
    else:
        avg_score = 0
        print(f"   ⚠️ No grounding sources found!")
    
    print(f"\n📊 Grounding Summary:")
    print(f"   Total contexts: {len(grounding_list)}")
    print(f"   Individual scores: {[item['score'] for item in grounding_list]}")
    print(f"   Average score: {avg_score}/100\n")
    
    return {
        "grounding": grounding_list,
        "avgScore": avg_score,
        "step_message": [
            f"🔍 Evidence Aggregation: Retrieved {len(grounding_list)} sources",
            f"📊 Source Quality: Average relevance score {avg_score}/100"
        ]  # Enhanced with 2 messages
    }

def generation_agent(state: AgentState):
    grounding_data = state.get("grounding", [])
    
    full_context = ""
    for idx, ctx in enumerate(grounding_data, 1):
        full_context += f"\n{'='*60}\nCONTEXT {idx}\nSource: {ctx['link']}\n"
        if ctx.get('date'):
            full_context += f"Date: {ctx['date']}\n"
        full_context += f"Relevance Score: {ctx['score']:.1f}/100\n{'='*60}\n{ctx['text']}\n"
    
    prompt = ChatPromptTemplate.from_messages([
        ("system", """Generate a comprehensive response using the provided contexts. Create 2-5 passages, each with exact source references from contexts. Each passage.reference MUST be an EXACT source name from the contexts provided. Confidence score (0-100): 90-100 (excellent), 70-89 (good), 50-69 (partial), 30-49 (limited), 0-29 (insufficient)."""),
        ("human", "Query: {query}\n\nAvailable Contexts:\n{context}\n\nGenerate passages with EXACT source references.")
    ])
    
    result = (prompt | llm.with_structured_output(GenerationOutput)).invoke({
        "query": state["query"],
        "context": full_context
    })
    
    full_response = " ".join([p.text for p in result.passages])
    all_references = list(dict.fromkeys([p.reference for p in result.passages if p.reference]))
    reference_links = "\n".join([f"{i+1}. {ref}" for i, ref in enumerate(all_references)])
    
    current_conv = {
        "query": state["query"],
        "response": full_response,
        "confidence": result.confidenceScore,
        "references": all_references,
        "timestamp": "current"
    }
    
    conv_history = state.get("conversation_history", [])
    updated_history = conv_history + [current_conv] if not conv_history or conv_history[-1].get("query") != state["query"] else conv_history
    
    return {
        "passages": [{"text": p.text, "reference": p.reference} for p in result.passages],
        "confidenceScore": result.confidenceScore,
        "response": full_response,
        "tracingLinks": reference_links,
        "reasoning": f"Generated from {len(grounding_data)} contexts",
        "conversation_history": updated_history,
        "user_context": state.get("user_context", {}),
        "step_message": [
            f"✍️ Response Generation: Created {len(result.passages)} passages",
            f"🎯 Generation Confidence: {result.confidenceScore}/100"
        ]  # Enhanced with 2 messages
    }

def validation_agent(state: AgentState):
    query = state.get("query", "")
    response = state.get("response", "")
    confidence_score = state.get("confidenceScore", 0)
    avg_retriever_score = state.get("avgScore", 0)
    passages = state.get("passages", [])
    references = state.get("tracingLinks", "")
    
    prompt = ChatPromptTemplate.from_messages([
        ("system", """You are an expert judge evaluating AI-generated response quality. Evaluate on: Relevance, Accuracy, Completeness, Clarity, Source Usage (0-100 each). Scoring: 90-100 (excellent), 70-89 (good), 50-69 (fair), 30-49 (poor), 0-29 (very poor). Provide overall score (0-100) and feedback."""),
        ("human", "**USER QUERY:**\n{query}\n\n**GENERATED RESPONSE:**\n{response}\n\n**REFERENCE SOURCES:**\n{references}\n\n**PASSAGES BREAKDOWN:**\n{passages}\n\n**GENERATION CONFIDENCE:** {confidence}/100\n\nEvaluate the response quality.")
    ])
    
    try:
        result = (prompt | llmJudge.with_structured_output(ValidationOutput)).invoke({
            "query": query,
            "response": response,
            "references": references,
            "passages": json.dumps(passages, indent=2),
            "confidence": confidence_score
        })
        llm_judge_score = result.llmAsJudgeScore
        feedback = result.Feedback
    except Exception as e:
        llm_judge_score = 50
        feedback = f"Validation error: {str(e)}"
    
    final_score = int((confidence_score + avg_retriever_score + llm_judge_score) / 3)
    print("\nEval Agent: Scores for evaluations")
    print(f"Confidence Score: {confidence_score}")
    print(f"Avg Retriever Score: {avg_retriever_score}")
    print(f"LLM Judge Score: {llm_judge_score}")
    print(f"Final Average Score: {final_score}/100")
    should_deny = final_score < 50
    
    if should_deny:
        denial_message = "I apologize, but I don't have sufficient high-quality information to provide a reliable answer. Could you please rephrase your question or provide more context?"
        try:
            new_id = str(uuid.uuid4())
            cache_vectordb.add_texts(
                texts=[query],
                metadatas=[{"answer": response, "ranking": -1, "feedback": feedback, "id": new_id, "denied": True}]
            )
        except:
            pass
        
        return {
            "llmAsJudgeScore": llm_judge_score,
            "finalScore": final_score,
            "Feedback": feedback,
            "shouldDeny": True,
            "response": denial_message,
            "regenerateResponse": "no",
            "step_message": [
                f"⚖️ Truth Alignment: Quality score {llm_judge_score}/100",
                f"📉 Final Score: {final_score}/100 (Below threshold)",
                "❌ Response Denied: Insufficient quality"
            ]  # Enhanced with 3 messages
        }
    
    return {
        "llmAsJudgeScore": llm_judge_score,
        "finalScore": final_score,
        "Feedback": feedback,
        "shouldDeny": False,
        "regenerateResponse": "no",
        "step_message": [
            f"⚖️ Truth Alignment: LLM Judge score {llm_judge_score}/100",
            f"📊 Combined Scores: Gen={confidence_score}, Retrieval={avg_retriever_score}, Judge={llm_judge_score}",
            f"✅ Final Quality Score: {final_score}/100 - APPROVED"
        ]  # Enhanced with 3 messages
    }

def router_agent(state: AgentState):
    conv_history = state.get("conversation_history", [])
    
    if not conv_history:
        return {
            "satisfaction": 0,
            "prev_question": "",
            "prev_answer": "",
            "step_message": ["📝 Tonality Check: First query in conversation"]  # Enhanced
        }
    
    last_conv = conv_history[-1]
    prompt = ChatPromptTemplate.from_messages([
        ("system", """Analyze satisfaction: +1 (satisfied), 0 (new question), -1 (dissatisfied)."""),
        ("human", "Previous Question: {prev_q}\nPrevious Answer: {prev_a}\nCurrent Query: {curr_q}\n\nAnalyze satisfaction.")
    ])
    
    result = (prompt | llm.with_structured_output(SatisfactionAnalysis)).invoke({
        "prev_q": last_conv.get("query", ""),
        "prev_a": last_conv.get("response", "")[:200],
        "curr_q": state["query"]
    })
    
    satisfaction_text = {
        1: "User satisfied with previous response",
        0: "New query detected",
        -1: "User unsatisfied, may need improvement"
    }.get(result.satisfaction, "Unknown")
    
    return {
        "satisfaction": result.satisfaction,
        "prev_question": result.question,
        "prev_answer": result.answer,
        "step_message": [f"📝 Tonality Analysis: {satisfaction_text}"]  # Enhanced
    }

def caching_agent(state: AgentState):
    satisfaction = state.get("satisfaction", 0)
    if satisfaction == 0:
        return {"step_message": ["💾 Cache Update: No caching required for new query"]}  # Enhanced
    
    prev_q = state.get("prev_question", "")
    prev_a = state.get("prev_answer", "")
    results = cache_vectordb.similarity_search_with_score(prev_q, k=1)
    
    if results and results[0][1] < 0.1:
        doc, score = results[0]
        current_rank = doc.metadata.get("ranking", 0)
        new_rank = current_rank + satisfaction
        cache_vectordb.delete([doc.metadata.get("id")])
        cache_vectordb.add_texts(texts=[prev_q], metadatas=[{"answer": prev_a, "ranking": new_rank, "id": doc.metadata.get("id")}])
        msg = f"💾 Cache Update: Ranking updated {current_rank} → {new_rank}"  # Enhanced
    else:
        new_id = str(uuid.uuid4())
        cache_vectordb.add_texts(texts=[prev_q], metadatas=[{"answer": prev_a, "ranking": satisfaction, "id": new_id}])
        msg = f"💾 Cache Update: New entry cached with ranking {satisfaction}"
    
    return {"step_message": [msg]}

def query_analyzer_agent(state: AgentState):
    conv_history = state.get("conversation_history", [])
    user_context = state.get("user_context", {})
    
    history_context = "\n".join([f"Previous Q: {c['query']}\nPrevious A: {c.get('response', '')[:200]}..." for c in conv_history[-3:]]) if conv_history else ""
    context_info = f"\nUser Context: {json.dumps(user_context, indent=2)}" if user_context else ""
    
    prompt = ChatPromptTemplate.from_messages([
        ("system", """You are a query clarity analyzer. Evaluate how clear and answerable a query is.

**Clarity Scoring Rubric (0.0 to 1.0):**

**0.9-1.0 (Excellent Clarity)** - Query is:
- Specific with clear intent
- Has well-defined scope
- Contains necessary context
- Unambiguous terminology
- Example: "What was Apple's revenue in Q3 2023?"

**0.7-0.89 (Good Clarity)** - Query is:
- Generally clear but minor details missing
- Slightly broad but manageable
- Example: "What is machine learning?"

**0.5-0.69 (Fair Clarity)** - Query has:
- Vague terms that need interpretation
- Missing important context
- Ambiguous scope
- Example: "How does it work?" or "Tell me about the report"

**0.3-0.49 (Poor Clarity)** - Query has:
- Multiple possible interpretations
- Missing critical information (who, what, when, where)
- Unclear pronouns without context
- Example: "What about that?" or "Status?"

**0.0-0.29 (Critical Ambiguity)** - Query is:
- Completely unclear or nonsensical
- Missing all necessary context
- Cannot be reasonably answered
- Example: "What?" or "Tell me"

**Analysis Criteria:**
1. **Specificity**: Does the query specify what information is needed?
2. **Context**: Is there enough context to understand the request?
3. **Scope**: Is the scope of the query clear (time period, subject, etc.)?
4. **Ambiguity**: Are there vague terms like "it", "that", "this", "the thing"?
5. **Completeness**: Does it have subject, verb, and object where needed?

**Clarification Rules:**
- If queryClarityScore >= 0.5: Set clarificationQuestion to "" (empty string)
- If queryClarityScore < 0.5: Provide a specific clarifying question that addresses the main ambiguity

Think step-by-step before scoring."""),
        ("human", """Query to analyze: "{query}"

{history_context}

Analyze this query's clarity step-by-step:
1. What is being asked?
2. What information is present vs. missing?
3. Are there ambiguous terms or pronouns?
4. Can this be answered without additional context?
5. What is the clarity score and why?""")
    ])
    
    result = (prompt | llm.with_structured_output(QueryAnalysis)).invoke({
        "query": state["query"],
        "history_context": history_context,
        "context_info": context_info
    })
    
    # Force empty clarification if score is good enough
    if result.queryClarityScore >= 0.5:
        result.clarificationQuestion = ""
    
    # Enhanced step messages with detailed information
    step_messages = []
    
    # Convert score to percentage for display
    clarity_percentage = int(result.queryClarityScore * 100)
    
    # Determine clarity level
    if result.queryClarityScore >= 0.9:
        clarity_level = "Excellent"
        emoji = "🟢"
    elif result.queryClarityScore >= 0.7:
        clarity_level = "Good"
        emoji = "🟢"
    elif result.queryClarityScore >= 0.5:
        clarity_level = "Fair"
        emoji = "🟡"
    elif result.queryClarityScore >= 0.3:
        clarity_level = "Poor"
        emoji = "🟠"
    else:
        clarity_level = "Critical"
        emoji = "🔴"
    
    # Add main clarity message
    step_messages.append(f"🔎 Clarity Assurance: Analyzing query clarity...")
    step_messages.append(f"{emoji} Query Clarity Score: {clarity_percentage}% ({clarity_level})")
    
    # Check if clarification is needed
    if len(result.clarificationQuestion.strip()) > 0:
        step_messages.append(f"❓ Clarification Required: Score below threshold")
        step_messages.append(f"⏸️ Awaiting User Input: Please provide additional context")
    else:
        step_messages.append(f"✅ Query Clear: Proceeding to evidence retrieval")
    
    print(f"\nQuery Clarity Score: {result.queryClarityScore}")
    print(f"Clarification Question: {result.clarificationQuestion}")
    
    return {
        "queryClarityScore": result.queryClarityScore,
        "clarificationQuestion": result.clarificationQuestion,
        "response": result.clarificationQuestion if len(result.clarificationQuestion.strip()) > 0 else "",
        "step_message": step_messages
    }




def needs_clarification(state: AgentState):
    threshold = 0.5 if state.get("conversation_history", []) else 0.7
    return "end" if state.get("clarificationQuestion") and state["queryClarityScore"] < threshold else "grounding_node"
def check_guardrails(state: AgentState):
    """Router to check if guardrails passed"""
    return "query_analyzer" if state.get("guardrail_passed", False) else "end"

# Build Workflow
def check_guardrails(state: AgentState):
    """Router to check if guardrails passed"""
    return "query_analyzer" if state.get("guardrail_passed", False) else "end"

# Build Workflow
workflow = StateGraph(AgentState)
workflow.add_node("input_guardrails", input_guardrails)
workflow.add_node("router", router_agent)
workflow.add_node("caching", caching_agent)
workflow.add_node("query_analyzer", query_analyzer_agent)
workflow.add_node("grounding_node", grounding_agent)  # CHANGED: "grounding" → "grounding_node"
workflow.add_node("generation", generation_agent)
workflow.add_node("validation", validation_agent)

workflow.set_entry_point("input_guardrails")
workflow.add_conditional_edges("input_guardrails", check_guardrails, {"query_analyzer": "query_analyzer", "end": END})
workflow.add_edge("query_analyzer", "router")
workflow.add_edge("router", "caching")
workflow.add_conditional_edges("query_analyzer", needs_clarification, {"grounding_node": "grounding_node", "end": END})  # CHANGED
workflow.add_edge("grounding_node", "generation")  # CHANGED
workflow.add_edge("generation", "validation")
workflow.add_edge("validation", END)
workflow.add_edge("caching", END)

app_graph = workflow.compile(checkpointer=MemorySaver())

# Usage Function
async def run_agent_sync(query: str, conversation_id: str, use_langfuse: bool = True, domain: str = "Healthcare"):
    """Run the agent workflow"""
    config = {"configurable": {"thread_id": conversation_id}}
    if use_langfuse:
        config["callbacks"] = [langfuse_handler]

    # Use invoke() for synchronous workflow
    result = app_graph.invoke({
        "query": query,
        "domain": domain,
        "conversation_history": [],
        "user_context": {},
        "step_message": [],
        "grounding": [],
        "passages": [],
        "avgScore": 0,
        "llmAsJudgeScore": 0,
        "finalScore": 0,
        "shouldDeny": False,
        "guardrail_passed": False
    }, config=config)
    
    return result
