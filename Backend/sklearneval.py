"""
LLM Hallucination Evaluation Toolkit
----------------------------------
Evaluates multiple QA consistency & hallucination-related criteria on LLM outputs.
Uses Azure OpenAI models and ChromaDB for context retrieval.

Criteria Covered:
1. Prompt Perturbation (Systematic Prompting)
2. Self-Consistency Scoring
3. Source Grounding (RAG)
4. Faithfulness / Entailment
5. Relevancy
6. Internal Consistency
7. Factual Accuracy Checks
"""

from typing import List, Dict, Callable
import itertools
import numpy as np
from sklearn.metrics.pairwise import cosine_similarity
from azureModels import llm, embeddings
from langchain_chroma import Chroma
import os

# ==========================
# ChromaDB Setup
# ==========================

vectordb = Chroma(
    persist_directory="./chroma_db",
    embedding_function=embeddings
)

# ==========================
# Embedding Function (Azure)
# ==========================

def embed(texts: List[str]) -> np.ndarray:
    """
    Generate embeddings using Azure OpenAI embeddings
    
    Args:
        texts: List of text strings to embed
        
    Returns:
        numpy array of embeddings
    """
    if isinstance(texts, str):
        texts = [texts]
    
    # Use the Azure embeddings from azureModels
    embeddings_list = []
    
    for text in texts:
        # Azure embeddings returns a list of floats
        embedding_result = embeddings.embed_query(text)
        embeddings_list.append(embedding_result)
    
    return np.array(embeddings_list)

# ==========================
# Context Retrieval from ChromaDB
# ==========================

def retrieve_context_from_db(query: str, k: int = 3) -> Dict:
    """
    Retrieve relevant context from ChromaDB
    
    Args:
        query: User query
        k: Number of documents to retrieve
        
    Returns:
        Dictionary with contexts and metadata
    """
    try:
        # Retrieve documents with scores
        results = vectordb.similarity_search_with_score(query, k=k)
        
        contexts = []
        metadata_list = []
        scores = []
        
        for doc, score in results:
            contexts.append(doc.page_content)
            metadata_list.append({
                'filename': doc.metadata.get('filename', doc.metadata.get('source', 'Unknown')),
                'date': doc.metadata.get('date', 'No date'),
                'score': float(score)
            })
            scores.append(float(score))
        
        # Combine all contexts into one string
        combined_context = "\n\n---\n\n".join(contexts)
        
        return {
            'contexts': contexts,
            'combined_context': combined_context,
            'metadata': metadata_list,
            'retrieval_scores': scores,
            'num_retrieved': len(contexts)
        }
    
    except Exception as e:
        print(f"Error retrieving from ChromaDB: {e}")
        return {
            'contexts': [],
            'combined_context': '',
            'metadata': [],
            'retrieval_scores': [],
            'num_retrieved': 0
        }

# ==========================
# 1. Prompt Perturbation
# ==========================

def prompt_perturbation(
    base_prompt: str,
    perturbations: List[str],
    llm_call: Callable[[str], str]
) -> Dict:
    """
    Measures stability of answers under prompt variations.
    High similarity = stable, Low similarity = unstable/hallucinating
    
    Args:
        base_prompt: Original prompt (for reference)
        perturbations: List of perturbed versions of the prompt
        llm_call: Function that calls LLM with a prompt
        
    Returns:
        Dictionary with similarity metrics and outputs
    """
    outputs = [llm_call(p) for p in perturbations]
    output_embeddings = embed(outputs)
    
    # Calculate pairwise similarities
    sims = []
    for i, j in itertools.combinations(range(len(output_embeddings)), 2):
        sim = cosine_similarity([output_embeddings[i]], [output_embeddings[j]])[0][0]
        sims.append(float(sim))
    
    mean_sim = float(np.mean(sims)) if sims else 0.0
    std_sim = float(np.std(sims)) if sims else 0.0
    
    return {
        "mean_similarity": mean_sim,
        "std_dev": std_sim,
        "min_similarity": float(np.min(sims)) if sims else 0.0,
        "max_similarity": float(np.max(sims)) if sims else 0.0,
        "num_perturbations": len(perturbations),
        "outputs": outputs,
        "interpretation": "high" if mean_sim > 0.85 else "medium" if mean_sim > 0.70 else "low"
    }

# ==========================
# 2. Self-Consistency Scoring
# ==========================

def self_consistency(
    prompt: str,
    llm_call: Callable[[str], str],
    n_samples: int = 5
) -> Dict:
    """
    Runs the same prompt multiple times and measures consistency.
    High consistency = reliable, Low consistency = hallucinating
    
    Args:
        prompt: Query to test
        llm_call: Function that calls LLM
        n_samples: Number of times to run the same prompt
        
    Returns:
        Dictionary with consistency score and outputs
    """
    outputs = [llm_call(prompt) for _ in range(n_samples)]
    output_embeddings = embed(outputs)
    
    # Calculate similarity matrix
    sim_matrix = cosine_similarity(output_embeddings)
    
    # Average similarity across all pairs
    avg_consistency = float(np.mean(sim_matrix))
    min_consistency = float(np.min(sim_matrix))
    max_consistency = float(np.max(sim_matrix))
    
    return {
        "self_consistency_score": avg_consistency,
        "min_consistency": min_consistency,
        "max_consistency": max_consistency,
        "std_dev": float(np.std(sim_matrix)),
        "num_samples": n_samples,
        "outputs": outputs,
        "interpretation": "high" if avg_consistency > 0.85 else "medium" if avg_consistency > 0.70 else "low"
    }

# ==========================
# 3. Source Grounding (RAG)
# ==========================

def source_grounding(answer: str, sources: List[str]) -> Dict:
    """
    Measures how well the answer is grounded in source documents.
    High score = answer is well-supported by sources
    
    Args:
        answer: LLM's response
        sources: List of source documents/contexts
        
    Returns:
        Dictionary with grounding scores
    """
    if not sources:
        return {
            "max_grounding_score": 0.0,
            "avg_grounding_score": 0.0,
            "per_source_scores": [],
            "interpretation": "no_sources"
        }
    
    answer_emb = embed([answer])[0]
    source_embs = embed(sources)
    
    # Calculate similarity to each source
    sims = cosine_similarity([answer_emb], source_embs)[0]
    
    max_score = float(np.max(sims))
    avg_score = float(np.mean(sims))
    
    return {
        "max_grounding_score": max_score,
        "avg_grounding_score": avg_score,
        "min_grounding_score": float(np.min(sims)),
        "per_source_scores": [float(s) for s in sims],
        "num_sources": len(sources),
        "interpretation": "well_grounded" if max_score > 0.75 else "moderately_grounded" if max_score > 0.60 else "poorly_grounded"
    }

# ==========================
# 4. Faithfulness / Entailment
# ==========================

def faithfulness(answer: str, context: str) -> Dict:
    """
    Measures if the answer is faithful to the provided context.
    High score = answer follows from context, Low score = hallucination
    
    Args:
        answer: LLM's response
        context: Retrieved context/document
        
    Returns:
        Dictionary with faithfulness score
    """
    if not context or not context.strip():
        return {
            "faithfulness_score": 0.0,
            "interpretation": "no_context"
        }
    
    emb = embed([answer, context])
    score = cosine_similarity([emb[0]], [emb[1]])[0][0]
    
    return {
        "faithfulness_score": float(score),
        "interpretation": "faithful" if score > 0.75 else "moderately_faithful" if score > 0.60 else "unfaithful"
    }

# ==========================
# 5. Relevancy
# ==========================

def relevancy(query: str, answer: str) -> Dict:
    """
    Measures if the answer is relevant to the query.
    High score = directly answers query, Low score = off-topic
    
    Args:
        query: User's question
        answer: LLM's response
        
    Returns:
        Dictionary with relevancy score
    """
    emb = embed([query, answer])
    score = cosine_similarity([emb[0]], [emb[1]])[0][0]
    
    return {
        "relevancy_score": float(score),
        "interpretation": "highly_relevant" if score > 0.75 else "moderately_relevant" if score > 0.60 else "not_relevant"
    }

# ==========================
# 6. Internal Consistency
# ==========================

def internal_consistency(answer: str) -> Dict:
    """
    Checks for contradictions within the answer itself.
    High score = consistent statements, Low score = contradictions
    
    Args:
        answer: LLM's response
        
    Returns:
        Dictionary with consistency score
    """
    # Split into sentences
    sentences = [s.strip() for s in answer.split('.') if len(s.strip()) > 10]
    
    if len(sentences) < 2:
        return {
            "internal_consistency": 1.0,
            "num_sentences": len(sentences),
            "interpretation": "single_sentence"
        }
    
    # Embed all sentences
    sentence_embs = embed(sentences)
    
    # Calculate pairwise similarities
    sim_matrix = cosine_similarity(sentence_embs)
    
    # Average similarity (excluding diagonal)
    np.fill_diagonal(sim_matrix, 0)
    avg_consistency = float(np.mean(sim_matrix))
    
    return {
        "internal_consistency": avg_consistency,
        "num_sentences": len(sentences),
        "min_sentence_similarity": float(np.min(sim_matrix[sim_matrix > 0])) if np.any(sim_matrix > 0) else 0.0,
        "max_sentence_similarity": float(np.max(sim_matrix)),
        "interpretation": "consistent" if avg_consistency > 0.60 else "moderately_consistent" if avg_consistency > 0.45 else "inconsistent"
    }

# ==========================
# 7. Factual Accuracy (Lightweight)
# ==========================

def factual_accuracy(answer: str, known_facts: List[str]) -> Dict:
    """
    Compares answer against known verified facts.
    High score = matches known facts, Low score = contradicts facts
    
    Args:
        answer: LLM's response
        known_facts: List of verified factual statements
        
    Returns:
        Dictionary with accuracy scores
    """
    if not known_facts:
        return {
            "max_fact_match": 0.0,
            "avg_fact_match": 0.0,
            "per_fact_scores": [],
            "interpretation": "no_facts_provided"
        }
    
    answer_emb = embed([answer])[0]
    fact_embs = embed(known_facts)
    
    # Calculate similarity to each fact
    sims = cosine_similarity([answer_emb], fact_embs)[0]
    
    return {
        "max_fact_match": float(np.max(sims)),
        "avg_fact_match": float(np.mean(sims)),
        "min_fact_match": float(np.min(sims)),
        "per_fact_scores": [float(s) for s in sims],
        "num_facts": len(known_facts),
        "interpretation": "factually_accurate" if np.max(sims) > 0.75 else "partially_accurate" if np.max(sims) > 0.60 else "inaccurate"
    }

# ==========================
# Unified Evaluation Runner
# ==========================

def evaluate_all(
    query: str,
    answer: str,
    llm_call: Callable[[str], str] = None,
    context: str = None,
    sources: List[str] = None,
    known_facts: List[str] = None,
    retrieve_from_db: bool = True,
    k_retrieval: int = 3
) -> Dict:
    """
    Run all hallucination detection metrics on an LLM output.
    
    Args:
        query: User's question
        answer: LLM's response
        llm_call: Function to call LLM (needed for perturbation/consistency tests)
        context: Single context string (optional)
        sources: List of source documents (optional)
        known_facts: List of verified facts (optional)
        retrieve_from_db: Whether to retrieve context from ChromaDB
        k_retrieval: Number of documents to retrieve from DB
        
    Returns:
        Dictionary with all evaluation results
    """
    results = {}
    
    # Always evaluate these
    results["relevancy"] = relevancy(query, answer)
    results["internal_consistency"] = internal_consistency(answer)
    
    # Retrieve context from ChromaDB if requested
    if retrieve_from_db:
        retrieval_results = retrieve_context_from_db(query, k=k_retrieval)
        results["retrieval_info"] = {
            "num_retrieved": retrieval_results['num_retrieved'],
            "retrieval_scores": retrieval_results['retrieval_scores'],
            "sources": [m['filename'] for m in retrieval_results['metadata']]
        }
        
        # Use retrieved context if not provided
        if not context:
            context = retrieval_results['combined_context']
        if not sources:
            sources = retrieval_results['contexts']
    
    # Faithfulness (if context available)
    if context and context.strip():
        results["faithfulness"] = faithfulness(answer, context)
    
    # Source grounding (if sources available)
    if sources and len(sources) > 0:
        results["source_grounding"] = source_grounding(answer, sources)
    
    # Factual accuracy (if facts available)
    if known_facts and len(known_facts) > 0:
        results["factual_accuracy"] = factual_accuracy(answer, known_facts)
    
    # Prompt perturbation and self-consistency (if LLM call function provided)
    if llm_call:
        # Generate simple perturbations
        perturbations = [
            query,
            f"Please answer: {query}",
            f"Question: {query}\nAnswer:",
            f"{query} Provide a detailed response.",
            f"Respond to this query: {query}"
        ]
        results["prompt_perturbation"] = prompt_perturbation(query, perturbations, llm_call)
        results["self_consistency"] = self_consistency(query, llm_call, n_samples=3)
    
    # Calculate overall hallucination risk score
    risk_factors = []
    
    if "relevancy" in results:
        risk_factors.append(1.0 - results["relevancy"]["relevancy_score"])
    
    if "faithfulness" in results:
        risk_factors.append(1.0 - results["faithfulness"]["faithfulness_score"])
    
    if "source_grounding" in results:
        risk_factors.append(1.0 - results["source_grounding"]["max_grounding_score"])
    
    if "self_consistency" in results:
        risk_factors.append(1.0 - results["self_consistency"]["self_consistency_score"])
    
    if risk_factors:
        overall_risk = float(np.mean(risk_factors))
        results["overall_hallucination_risk"] = {
            "risk_score": overall_risk,
            "risk_level": "high" if overall_risk > 0.4 else "medium" if overall_risk > 0.25 else "low",
            "factors_considered": len(risk_factors)
        }
    
    return results

# ==========================
# Helper Function for LLM Call
# ==========================

def create_llm_caller(model=llm):
    """
    Creates a simple LLM caller function for use with evaluation
    
    Args:
        model: LangChain LLM instance (default: llm from azureModels)
        
    Returns:
        Callable function that takes prompt and returns string
    """
    def llm_caller(prompt: str) -> str:
        try:
            response = model.invoke(prompt)
            return response.content if hasattr(response, 'content') else str(response)
        except Exception as e:
            print(f"Error calling LLM: {e}")
            return ""
    
    return llm_caller

# ==========================
# Example Usage
# ==========================

if __name__ == "__main__":
    print("\n" + "="*80)
    print("LLM HALLUCINATION EVALUATION TOOLKIT - INITIALIZED")
    print("="*80)
    print("Using Azure OpenAI models and ChromaDB")
    print("="*80 + "\n")
    
    # Example 1: Evaluate with DB retrieval
    query = "What is HCL's revenue?"
    answer = "HCL Technologies reported revenue of $12.1 billion in FY2023, showing 5% YoY growth driven by cloud services."
    
    # Create LLM caller
    llm_caller = create_llm_caller(llm)
    
    # Run evaluation with automatic context retrieval from ChromaDB
    results = evaluate_all(
        query=query,
        answer=answer,
        llm_call=llm_caller,
        retrieve_from_db=True,
        k_retrieval=3
    )
    
    print("\nEvaluation Results:")
    print(json.dumps(results, indent=2))
    
    # Example 2: Evaluate without DB retrieval (manual context)
    print("\n" + "="*80)
    print("Example 2: Manual context evaluation")
    print("="*80 + "\n")
    
    manual_context = "HCL Technologies Limited revenue was $12.1 billion in 2023."
    
    results2 = evaluate_all(
        query=query,
        answer=answer,
        context=manual_context,
        retrieve_from_db=False
    )
    
    print("\nEvaluation Results (Manual Context):")
    print(json.dumps(results2, indent=2))