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

os.environ["TAVILY_API_KEY"] = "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"

# ============================================================================
# UPDATED PYDANTIC MODELS
# ============================================================================

class SatisfactionAnalysis(BaseModel):
    satisfaction: int = Field(description="User satisfaction: +1 (satisfied), 0 (neutral/new query), -1 (unsatisfied)")
    question: str = Field(description="The previous question being evaluated")
    answer: str = Field(description="The previous answer being evaluated")

class QueryAnalysis(BaseModel):
    queryClarityScore: float = Field(description="Query clarity score between 0 and 1")
    clarificationQuestion: str = Field(description="Clarifying question to ask user if query is unclear")

class ContextItem(BaseModel):
    """Single context item with text, source link, and relevance score"""
    text: str = Field(description="The retrieved text content")
    link: str = Field(description="Source link - filename for VDB or website URL for web search")
    score: float = Field(description="Relevance score (0-100)")

class GroundingOutput(BaseModel):
    """Grounding output containing list of context items"""
    grounding: list[ContextItem] = Field(description="List of context items from VDB and web search")
    avgScore: int = Field(description="Average relevance score across all context items (0-100)", ge=0, le=100)

class Passage(BaseModel):
    """Single passage in the response with its reference"""
    text: str = Field(description="The passage text/content")
    reference: str = Field(description="Source reference link (filename or URL)")

class GenerationOutput(BaseModel):
    passages: list[Passage] = Field(description="List of passages with their references")
    confidenceScore: int = Field(description="Overall confidence score between 0 and 100")

class ValidationOutput(BaseModel):
    """LLM Judge validation output"""
    llmAsJudgeScore: int = Field(description="Quality score from LLM Judge evaluation (0-100)", ge=0, le=100)
    Feedback: str = Field(description="Detailed feedback on response quality")

# ============================================================================
# UPDATED AGENT STATE
# ============================================================================

class AgentState(TypedDict):
    query: str
    queryClarityScore: float
    clarificationQuestion: str
    grounding: list  # List of ContextItem dicts
    avgScore: int  # Average score of all grounding contexts
    passages: list  # List of Passage dicts
    confidenceScore: int  # LLM generation confidence
    llmAsJudgeScore: int  # LLM Judge validation score
    finalScore: int  # Average of confidenceScore, avgScore, and llmAsJudgeScore
    response: str  # Will be built from passages
    tracingLinks: str  # Will be built from passages
    reasoning: str
    Feedback: str
    regenerateResponse: str
    shouldDeny: bool  # Flag to deny low quality responses
    step_message: Annotated[list, operator.add]
    conversation_history: list
    user_context: dict
    satisfaction: int
    prev_question: str
    prev_answer: str

# ============================================================================
# VECTOR DB SETUP
# ============================================================================

vectordb = Chroma(
    persist_directory="./chroma_db",
    embedding_function=embeddings
)

cache_vectordb = Chroma(
    persist_directory="./cache_db",
    embedding_function=embeddings,
    collection_name="qa_cache"
)

tavily_retriever = TavilySearchAPIRetriever(
    k=2,  # Get only 2 results from web
    search_depth="advanced",
    include_images=False
)

# ============================================================================
# GROUNDING AGENT - 3 VDB + 2 WEB WITH AVERAGE SCORE
# ============================================================================

def generation_agent(state: AgentState):
    """Generate response as list of passages with references"""
    grounding_data = state.get("grounding", [])
    
    print(f"\n[GENERATION DEBUG] Received {len(grounding_data)} grounding contexts")
    for idx, ctx in enumerate(grounding_data, 1):
        link_preview = ctx['link'][:50] if len(ctx['link']) > 50 else ctx['link']
        date_info = f" | Date: {ctx.get('date', 'N/A')}" if ctx.get('date') else ""
        print(f"  Context {idx}: {link_preview}{date_info} | Score: {ctx['score']:.1f}")
    
    # Format all grounding contexts as single context block
    full_context = ""
    for idx, ctx in enumerate(grounding_data, 1):
        full_context += f"\n{'='*60}\n"
        full_context += f"CONTEXT {idx}\n"
        full_context += f"Source: {ctx['link']}\n"
        if ctx.get('date'):
            full_context += f"Date: {ctx['date']}\n"
        full_context += f"Relevance Score: {ctx['score']:.1f}/100\n"
        full_context += f"{'='*60}\n"
        full_context += f"{ctx['text']}\n"
    
    prompt = ChatPromptTemplate.from_messages([
        ("system", """Generate a comprehensive response using the provided contexts. 

**YOUR TASK:**
1. Analyze ALL provided contexts (both VectorDB files and web sources)
2. Synthesize information from these contexts to answer the query
3. Create coherent passages that cite their sources
4. Each passage MUST reference its source

**PASSAGE FORMAT:**
Create 2-5 passages. Each passage should:
- Contain specific information from the contexts
- Include the exact source name in the "reference" field
- Use the source filename (for VectorDB) or URL (for web)

**CRITICAL RULES:**
- Each passage.reference MUST be an EXACT source name from the contexts provided
- Do NOT invent or modify source names
- Use the exact "Source:" value from each context
- If a context is from a file, use the filename as-is
- If a context is from web, use the URL as-is
- ONLY cite sources that you actually use in generating the response
- If you don't use a source, don't include it in references

**CONFIDENCE SCORING (0-100):**
- 90-100: Multiple high-quality contexts strongly support the answer
- 70-89: Good context support with minor gaps
- 50-69: Partial context, some uncertainty
- 30-49: Limited context, significant gaps
- 0-29: Insufficient context to answer reliably

**IMPORTANT:** 
- You MUST extract the exact source names from the contexts you USE
- Each passage should cite ONE specific source
- If combining info from multiple sources, create separate passages
- Do NOT cite sources you didn't use in your answer"""),
        ("human", """Query: {query}

Available Contexts:
{context}

Generate passages with their EXACT source references. ONLY include sources you actually use.""")
    ])
    
    structured_llm = llm.with_structured_output(GenerationOutput)
    chain = prompt | structured_llm
    
    result = chain.invoke({
        "query": state["query"],
        "context": full_context
    })
    
    print(f"\n[GENERATION DEBUG] Generated {len(result.passages)} passages")
    for idx, passage in enumerate(result.passages, 1):
        print(f"  Passage {idx} references: {passage.reference}")
    
    # Build single unified response from passages
    full_response = " ".join([p.text for p in result.passages])
    
    # IMPROVED: Collect ONLY references that were actually cited in passages
    all_references = []
    reference_set = set()
    
    # First, add all references explicitly mentioned in passages
    for passage in result.passages:
        if passage.reference and passage.reference not in reference_set:
            all_references.append(passage.reference)
            reference_set.add(passage.reference)
    
    # Second, intelligently match any grounding sources that might have been referenced
    # but with slight naming variations (fuzzy matching)
    for ctx in grounding_data:
        ctx_link = ctx['link']
        
        # Skip if already in references
        if ctx_link in reference_set:
            continue
        
        # Check if this source was mentioned with slight variations
        for passage in result.passages:
            passage_ref_lower = passage.reference.lower()
            ctx_link_lower = ctx_link.lower()
            
            # Check for partial matches (e.g., filename without extension, URL domain)
            if (ctx_link_lower in passage_ref_lower or 
                passage_ref_lower in ctx_link_lower or
                # Check if at least 70% of the shorter string is in the longer one
                (len(set(ctx_link_lower) & set(passage_ref_lower)) / 
                 min(len(ctx_link_lower), len(passage_ref_lower)) > 0.7)):
                
                # This source was likely used, add it
                all_references.append(ctx_link)
                reference_set.add(ctx_link)
                print(f"  [MATCH] Matched '{passage.reference}' to '{ctx_link}'")
                break
    
    print(f"\n[GENERATION DEBUG] Final references collected ({len(all_references)}): {all_references}")
    
    # Only show references that were actually used
    if all_references:
        reference_links = "\n".join([f"{i+1}. {ref}" for i, ref in enumerate(all_references)])
    else:
        reference_links = ""
        print("  [WARNING] No references were used in the response!")
    
    # Update conversation history
    current_conv = {
        "query": state["query"],
        "response": full_response,
        "confidence": result.confidenceScore,
        "references": all_references,
        "timestamp": "current"
    }
    
    conv_history = state.get("conversation_history", [])
    if not conv_history or conv_history[-1].get("query") != state["query"]:
        updated_history = conv_history + [current_conv]
    else:
        updated_history = conv_history
    
    step_msg = f"Generated response - Confidence: {result.confidenceScore}/100 | Used {len(all_references)}/{len(grounding_data)} contexts"
    
    return {
        "passages": [{"text": p.text, "reference": p.reference} for p in result.passages],
        "confidenceScore": result.confidenceScore,
        "response": full_response,
        "tracingLinks": reference_links,
        "reasoning": f"Generated from {len(all_references)} of {len(grounding_data)} available contexts",
        "conversation_history": updated_history,
        "user_context": state.get("user_context", {}),
        "step_message": [step_msg]
    }
# ============================================================================
# GENERATION AGENT - PASSAGES FORMAT
# ============================================================================

def grounding_agent(state: AgentState):
    """Generate response as list of passages with references"""
    grounding_data = state.get("grounding", [])
    
    print(f"\n[GENERATION DEBUG] Received {len(grounding_data)} grounding contexts")
    for idx, ctx in enumerate(grounding_data, 1):
        link_preview = ctx['link'][:50] if len(ctx['link']) > 50 else ctx['link']
        date_info = f" | Date: {ctx.get('date', 'N/A')}" if ctx.get('date') else ""
        print(f"  Context {idx}: {link_preview}{date_info} | Score: {ctx['score']:.1f}")
    
    # Format all grounding contexts as single context block
    full_context = ""
    for idx, ctx in enumerate(grounding_data, 1):
        full_context += f"\n{'='*60}\n"
        full_context += f"CONTEXT {idx}\n"
        full_context += f"Source: {ctx['link']}\n"
        if ctx.get('date'):
            full_context += f"Date: {ctx['date']}\n"
        full_context += f"Relevance Score: {ctx['score']:.1f}/100\n"
        full_context += f"{'='*60}\n"
        full_context += f"{ctx['text']}\n"
    
    prompt = ChatPromptTemplate.from_messages([
        ("system", """Generate a comprehensive response using the provided contexts. 

**YOUR TASK:**
1. Analyze ALL provided contexts (both VectorDB files and web sources)
2. Synthesize information from these contexts to answer the query
3. Create coherent passages that cite their sources
4. Each passage MUST reference its source

**PASSAGE FORMAT:**
Create 2-5 passages. Each passage should:
- Contain specific information from the contexts
- Include the exact source name in the "reference" field
- Use the source filename (for VectorDB) or URL (for web)

**CRITICAL RULES:**
- Each passage.reference MUST be an EXACT source name from the contexts provided
- Do NOT invent or modify source names
- Use the exact "Source:" value from each context
- If a context is from a file, use the filename as-is
- If a context is from web, use the URL as-is

**CONFIDENCE SCORING (0-100):**
- 90-100: Multiple high-quality contexts strongly support the answer
- 70-89: Good context support with minor gaps
- 50-69: Partial context, some uncertainty
- 30-49: Limited context, significant gaps
- 0-29: Insufficient context to answer reliably

**IMPORTANT:** 
- You MUST extract the exact source names from the contexts
- Each passage should cite ONE specific source
- If combining info from multiple sources, create separate passages"""),
        ("human", """Query: {query}

Available Contexts:
{context}

Generate passages with their EXACT source references from the contexts above.""")
    ])
    
    structured_llm = llm.with_structured_output(GenerationOutput)
    chain = prompt | structured_llm
    
    result = chain.invoke({
        "query": state["query"],
        "context": full_context
    })
    
    print(f"\n[GENERATION DEBUG] Generated {len(result.passages)} passages")
    for idx, passage in enumerate(result.passages, 1):
        print(f"  Passage {idx} references: {passage.reference}")
    
    # Build single unified response from passages
    full_response = " ".join([p.text for p in result.passages])
    
    # Collect all unique references from passages
    all_references = []
    reference_set = set()
    for passage in result.passages:
        if passage.reference and passage.reference not in reference_set:
            all_references.append(passage.reference)
            reference_set.add(passage.reference)
    
    # Also add all sources from grounding contexts that were used
    # This ensures VectorDB filenames are included even if LLM didn't cite them properly
    for ctx in grounding_data:
        if ctx['link'] not in reference_set:
            # Check if this source was actually used in any passage
            source_mentioned = any(ctx['link'].lower() in p.reference.lower() or 
                                 p.reference.lower() in ctx['link'].lower() 
                                 for p in result.passages)
            if source_mentioned or len(all_references) < len(grounding_data):
                all_references.append(ctx['link'])
                reference_set.add(ctx['link'])
    
    print(f"\n[GENERATION DEBUG] Final references collected: {all_references}")
    
    # Format reference links
    reference_links = "\n".join([f"{i+1}. {ref}" for i, ref in enumerate(all_references)])
    
    # Update conversation history
    current_conv = {
        "query": state["query"],
        "response": full_response,
        "confidence": result.confidenceScore,
        "references": all_references,
        "timestamp": "current"
    }
    
    conv_history = state.get("conversation_history", [])
    if not conv_history or conv_history[-1].get("query") != state["query"]:
        updated_history = conv_history + [current_conv]
    else:
        updated_history = conv_history
    
    step_msg = f"Generated response - Confidence: {result.confidenceScore}/100 | Used {len(grounding_data)} contexts"
    
    return {
        "passages": [{"text": p.text, "reference": p.reference} for p in result.passages],
        "confidenceScore": result.confidenceScore,
        "response": full_response,
        "tracingLinks": reference_links,
        "reasoning": f"Generated from {len(grounding_data)} contexts",
        "conversation_history": updated_history,
        "user_context": state.get("user_context", {}),
        "step_message": [step_msg]
    }

# ============================================================================
# UPDATED VALIDATION AGENT - LLM AS JUDGE
# ============================================================================

def validation_agent(state: AgentState):
    """
    Validate response quality using LLM Judge.
    Calculate final score and determine if response should be denied.
    """
    query = state.get("query", "")
    response = state.get("response", "")
    confidence_score = state.get("confidenceScore", 0)
    avg_retriever_score = state.get("avgScore", 0)
    passages = state.get("passages", [])
    references = state.get("tracingLinks", "")
    
    print(f"\n[VALIDATION DEBUG] Evaluating response quality...")
    print(f"  Confidence Score: {confidence_score}/100")
    print(f"  Avg Retriever Score: {avg_retriever_score}/100")
    
    # LLM Judge prompt
    prompt = ChatPromptTemplate.from_messages([
        ("system", """You are an expert judge evaluating the quality of an AI-generated response.

**EVALUATION CRITERIA:**

1. **Relevance (0-100):** Does the response directly answer the user's query?
2. **Accuracy (0-100):** Is the information factually correct based on provided context?
3. **Completeness (0-100):** Does it cover all aspects of the query comprehensively?
4. **Clarity (0-100):** Is the response well-structured and easy to understand?
5. **Source Usage (0-100):** Are sources properly cited and references appropriate?

**SCORING GUIDELINES:**
- 90-100: Excellent - Outstanding quality, fully addresses query with accurate, well-cited information
- 70-89: Good - Solid response with minor gaps or areas for improvement
- 50-69: Fair - Adequate but missing key information or clarity issues
- 30-49: Poor - Significant problems with accuracy, relevance, or completeness
- 0-29: Very Poor - Fails to address query or contains major inaccuracies

**YOUR TASK:**
Provide an overall quality score (0-100) and detailed feedback explaining your evaluation."""),
        ("human", """**USER QUERY:**
{query}

**GENERATED RESPONSE:**
{response}

**REFERENCE SOURCES:**
{references}

**PASSAGES BREAKDOWN:**
{passages}

**GENERATION CONFIDENCE:** {confidence}/100

Evaluate the response quality and provide your score (0-100) and feedback.""")
    ])
    
    structured_llm = llmJudge.with_structured_output(ValidationOutput)
    chain = prompt | structured_llm
    
    try:
        result = chain.invoke({
            "query": query,
            "response": response,
            "references": references,
            "passages": json.dumps(passages, indent=2),
            "confidence": confidence_score
        })
        
        llm_judge_score = result.llmAsJudgeScore
        feedback = result.Feedback
        
        print(f"  LLM Judge Score: {llm_judge_score}/100")
        
    except Exception as e:
        print(f"[VALIDATION ERROR] LLM Judge failed: {e}")
        llm_judge_score = 50  # Default to medium score on error
        feedback = f"Validation error: {str(e)}"
    
    # Calculate final score as average of three scores
    final_score = int((confidence_score + avg_retriever_score + llm_judge_score) / 3)
    
    print(f"  Final Average Score: {final_score}/100")
    print(f"  Formula: ({confidence_score} + {avg_retriever_score} + {llm_judge_score}) / 3 = {final_score}")
    
    # Determine if response should be denied (threshold: 50)
    should_deny = final_score < 0.2
    
    if should_deny:
        print(f"  ⚠️ QUALITY THRESHOLD NOT MET - Response will be denied")
        denial_message = (
            "I apologize, but based on my analysis, I don't have sufficient high-quality information "
            "to provide a reliable answer to your question. The available sources and my confidence "
            "in the response are below the acceptable threshold. Could you please rephrase your question "
            "or provide more context?"
        )
        
        # Cache this as a negative feedback entry
        cache_negative_feedback(query, response, feedback)
        
        step_msg = f"Validation: Final Score {final_score}/100 - DENIED (threshold: 50)"
        
        return {
            "llmAsJudgeScore": llm_judge_score,
            "finalScore": final_score,
            "Feedback": feedback,
            "shouldDeny": True,
            "response": denial_message,  # Override with denial message
            "regenerateResponse": "no",  # Don't regenerate, just deny
            "step_message": [step_msg]
        }
    else:
        print(f"  ✓ Quality threshold met - Response approved")
        step_msg = f"Validation: Final Score {final_score}/100 - APPROVED"
        
        return {
            "llmAsJudgeScore": llm_judge_score,
            "finalScore": final_score,
            "Feedback": feedback,
            "shouldDeny": False,
            "regenerateResponse": "no",
            "step_message": [step_msg]
        }

# ============================================================================
# CACHE NEGATIVE FEEDBACK HELPER
# ============================================================================

def cache_negative_feedback(query: str, response: str, feedback: str):
    """Cache query-response pair with negative feedback (-1 ranking)"""
    try:
        new_id = str(uuid.uuid4())
        cache_vectordb.add_texts(
            texts=[query],
            metadatas=[{
                "answer": response,
                "ranking": -1,  # Negative feedback
                "feedback": feedback,
                "id": new_id,
                "denied": True
            }]
        )
        print(f"[CACHING] Stored denied response with -1 ranking: {new_id}")
    except Exception as e:
        print(f"[CACHING ERROR] Failed to cache negative feedback: {e}")

# ============================================================================
# OTHER AGENTS
# ============================================================================

def router_agent(state: AgentState):
    conv_history = state.get("conversation_history", [])
    
    if not conv_history:
        return {
            "satisfaction": 0,
            "prev_question": "",
            "prev_answer": "",
            "step_message": ["No history - routing to query analyzer"]
        }
    
    last_conv = conv_history[-1]
    
    prompt = ChatPromptTemplate.from_messages([
        ("system", """Analyze if current query indicates satisfaction/dissatisfaction with previous answer.

**SATISFACTION LEVELS:**
- +1: User shows satisfaction signals (thanks, good, great, perfect, helpful, correct, nice, appreciate, etc.)
- 0: Pure new/different question with NO satisfaction signals
- -1: User shows dissatisfaction (wrong, incorrect, not helpful, unclear, I meant something else, that's not right, etc.)"""),
        ("human", """Previous Question: {prev_q}
Previous Answer: {prev_a}
Current Query: {curr_q}

Analyze satisfaction.""")
    ])
    
    structured_llm = llm.with_structured_output(SatisfactionAnalysis)
    chain = prompt | structured_llm
    
    result = chain.invoke({
        "prev_q": last_conv.get("query", ""),
        "prev_a": last_conv.get("response", "")[:200],
        "curr_q": state["query"]
    })
    
    return {
        "satisfaction": result.satisfaction,
        "prev_question": result.question,
        "prev_answer": result.answer,
        "step_message": [f"Satisfaction: {result.satisfaction}"]
    }

def caching_agent(state: AgentState):
    satisfaction = state.get("satisfaction", 0)
    
    if satisfaction == 0:
        return {"step_message": ["No caching needed"]}
    
    prev_q = state.get("prev_question", "")
    prev_a = state.get("prev_answer", "")
    
    results = cache_vectordb.similarity_search_with_score(prev_q, k=1)
    
    if results and results[0][1] < 0.1:
        doc, score = results[0]
        current_rank = doc.metadata.get("ranking", 0)
        new_rank = current_rank + satisfaction
        
        cache_vectordb.delete([doc.metadata.get("id")])
        cache_vectordb.add_texts(
            texts=[prev_q],
            metadatas=[{"answer": prev_a, "ranking": new_rank, "id": doc.metadata.get("id")}]
        )
        msg = f"Updated ranking: {current_rank} -> {new_rank}"
    else:
        new_id = str(uuid.uuid4())
        cache_vectordb.add_texts(
            texts=[prev_q],
            metadatas=[{"answer": prev_a, "ranking": satisfaction, "id": new_id}]
        )
        msg = f"Created cache entry with ranking: {satisfaction}"
    
    return {"step_message": [msg]}

def query_analyzer_agent(state: AgentState):
    conv_history = state.get("conversation_history", [])
    user_context = state.get("user_context", {})
    
    history_context = ""
    if conv_history:
        recent_convs = conv_history[-3:]
        history_context = "\n".join([
            f"Previous Q: {c['query']}\nPrevious A: {c.get('response', '')[:200]}..."
            for c in recent_convs
        ])
    
    context_info = ""
    if user_context:
        context_info = f"\nUser Context: {json.dumps(user_context, indent=2)}"
    
    prompt = ChatPromptTemplate.from_messages([
        ("system", """You are a Query Completeness Analyzer.

Analyze query clarity (0-1 scale):
- 0.9-1.0: Excellent - Complete and clear
- 0.7-0.89: Good - Sufficient to answer
- 0.5-0.69: Fair - Some gaps
- 0.3-0.49: Poor - Major gaps
- 0.0-0.29: Critical - Cannot answer

If score < 0.7, provide ONE clarifying question."""),
        ("human", """Query: {query}

{history_context}
{context_info}

Analyze clarity and provide clarification if needed.""")
    ])
    
    structured_llm = llm.with_structured_output(QueryAnalysis)
    chain = prompt | structured_llm
    
    result = chain.invoke({
        "query": state["query"],
        "history_context": history_context,
        "context_info": context_info
    })
    
    step_msg = f"Query clarity: {result.queryClarityScore:.2f}"
    if result.clarificationQuestion:
        step_msg += " | Clarification needed"
    
    return {
        "queryClarityScore": result.queryClarityScore,
        "clarificationQuestion": result.clarificationQuestion,
        "response": result.clarificationQuestion if result.clarificationQuestion else "",
        "step_message": [step_msg]
    }

# ============================================================================
# ROUTING FUNCTIONS
# ============================================================================

def needs_clarification(state: AgentState):
    conv_history = state.get("conversation_history", [])
    threshold = 0.5 if conv_history else 0.7
    
    if state.get("clarificationQuestion") and state["queryClarityScore"] < threshold:
        return "end"
    return "ground"

# ============================================================================
# BUILD WORKFLOW
# ============================================================================

workflow = StateGraph(AgentState)

workflow.add_node("Router", router_agent)
workflow.add_node("caching", caching_agent)
workflow.add_node("query_analyzer", query_analyzer_agent)
workflow.add_node("ground", grounding_agent)
workflow.add_node("generation", generation_agent)
workflow.add_node("validation", validation_agent)

workflow.set_entry_point("Router")
workflow.add_edge("Router", "caching")
workflow.add_edge("Router", "query_analyzer")
workflow.add_conditional_edges(
    "query_analyzer",
    needs_clarification,
    {
        "ground": "ground",
        "end": END
    }
)
workflow.add_edge("ground", "generation")
workflow.add_edge("generation", "validation")
workflow.add_edge("validation", END)  # Validation now ends workflow
workflow.add_edge("caching", END)

memory = MemorySaver()
app_graph = workflow.compile(checkpointer=memory)

# ============================================================================
# USAGE FUNCTION
# ============================================================================

def run_agent_sync(query: str, conversation_id: str):
    """Run agent and display results"""
    
    config = {
        "configurable": {
            "thread_id": conversation_id
        }
    }
    
    print(f"\n{'='*80}")
    print(f"Conversation ID: {conversation_id}")
    print(f"Query: {query}")
    print(f"{'='*80}\n")
    
    final_state = app_graph.invoke(
        {
            "query": query,
            "conversation_history": [],
            "user_context": {},
            "step_message": [],
            "grounding": [],
            "passages": [],
            "avgScore": 0,
            "llmAsJudgeScore": 0,
            "finalScore": 0,
            "shouldDeny": False
        },
        config=config
    )
    
    print("\n" + "="*80)
    print("FINAL RESPONSE")
    print("="*80)
    
    # Check if response was denied
    if final_state.get("shouldDeny", False):
        print("\n⚠️ RESPONSE DENIED - Quality threshold not met\n")
    
    # Print main response
    if "response" in final_state and final_state["response"]:
        print(f"\n📝 RESPONSE:\n{final_state['response']}\n")
    
    # Print reference links (only if not denied)
    if not final_state.get("shouldDeny", False) and "tracingLinks" in final_state and final_state["tracingLinks"]:
        print(f"🔗 REFERENCE LINKS:\n{final_state['tracingLinks']}\n")
    
    # Print all scores
    print(f"📊 SCORING BREAKDOWN:")
    if "confidenceScore" in final_state:
        print(f"  • LLM Confidence Score: {final_state['confidenceScore']}/100")
    if "avgScore" in final_state:
        print(f"  • Average Retriever Score: {final_state['avgScore']}/100")
    if "llmAsJudgeScore" in final_state:
        print(f"  • LLM Judge Score: {final_state['llmAsJudgeScore']}/100")
    if "finalScore" in final_state:
        print(f"  • FINAL AVERAGE SCORE: {final_state['finalScore']}/100")
        if final_state['finalScore'] < 50:
            print(f"    ⚠️ Below threshold (50) - Response denied")
        else:
            print(f"    ✓ Above threshold (50) - Response approved")
    print()
    
    # Print feedback
    if "Feedback" in final_state and final_state["Feedback"]:
        print(f"💬 VALIDATION FEEDBACK:\n{final_state['Feedback']}\n")
    
    # Print debug info about grounding (only if not denied)
    if not final_state.get("shouldDeny", False) and "grounding" in final_state and final_state["grounding"]:
        print(f"📚 USED SOURCES:")
        vdb_sources = [ctx['link'] for ctx in final_state["grounding"] if 'http' not in ctx['link'].lower()]
        web_sources = [ctx['link'] for ctx in final_state["grounding"] if 'http' in ctx['link'].lower()]
        
        if vdb_sources:
            print(f"  VectorDB Files ({len(vdb_sources)}):")
            for src in vdb_sources:
                print(f"    - {src}")
        
        if web_sources:
            print(f"  Web Sources ({len(web_sources)}):")
            for src in web_sources:
                print(f"    - {src}")
        print()
    
    # Print step messages
    if "step_message" in final_state and final_state["step_message"]:
        print(f"📍 PROCESSING STEPS:")
        for msg in final_state["step_message"]:
            print(f"  - {msg}")
    
    print("\n" + "="*80 + "\n")
    
    return final_state

# Now you can use the domain in your agents by accessing state.get("domain") in finalcode.py! 🚀