from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from finalcode import app_graph
from normalrag import normal_llm_with_rag
import time
import json
import os
import uuid
from datetime import datetime

# =============================================================================
# APP SETUP
# =============================================================================

app = FastAPI(title="LLM Comparison API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# =============================================================================
# MODELS
# =============================================================================

class QueryRequest(BaseModel):
    query: str
    domain: str = "general"

class LLMResponse(BaseModel):
    response: str
    processingTime: float
    confidenceScore: int = 0
    avgScore: int = 0
    llmAsJudgeScore: int = 0
    finalScore: int = 0
    error: bool = False

class EvaluationRequest(BaseModel):
    query: str
    normalResponse: str
    effectiveResponse: str
    goldenAnswer: str
    normalProcessingTime: float
    effectiveProcessingTime: float
    domain: str = "general"

EVALUATION_REPORT_PATH = "./evaluation_report.json"

# =============================================================================
# HEALTH
# =============================================================================

@app.get("/")
async def root():
    return {"message": "LLM Comparison API is running on port 8001"}

@app.get("/health")
async def health():
    return {"status": "healthy"}

# =============================================================================
# NORMAL LLM (BASELINE – HALLUCINATION PRONE)
# =============================================================================

@app.post("/normal-llm", response_model=LLMResponse)
async def normal_llm(request: QueryRequest):
    """
    Normal LLM endpoint
    ❌ No validation
    ❌ No grounding checks
    ❌ No denial
    ✅ Hallucination-prone baseline
    """
    start_time = time.time()

    try:
        print(f"\n🔵 [NORMAL LLM] Query: {request.query}")

        response_text = normal_llm_with_rag(request.query)

        processing_time = (time.time() - start_time) * 1000

        print(f"✅ [NORMAL LLM] Complete - {processing_time:.2f}ms\n")

        return LLMResponse(
            response=response_text,
            processingTime=round(processing_time, 2),
            error=False
        )

    except Exception as e:
        print(f"❌ [NORMAL LLM] Error: {e}")
        processing_time = (time.time() - start_time) * 1000

        return LLMResponse(
            response=f"Error processing query: {str(e)}",
            processingTime=round(processing_time, 2),
            error=True
        )

# =============================================================================
# EFFECTIVE LLM (TRUTHGATE – HALLUCINATION SAFE)
# =============================================================================

@app.post("/effective-llm", response_model=LLMResponse)
async def effective_llm(request: QueryRequest):
    """
    Effective LLM endpoint
    ✅ Grounding
    ✅ Confidence scoring
    ✅ LLM-as-Judge
    ✅ Denial mechanism
    """
    start_time = time.time()

    try:
        print(f"\n🟣 [EFFECTIVE LLM] Domain: {request.domain} | Query: {request.query}")

        initial_state = {
            "query": request.query,
            "domain": request.domain,
            "conversation_history": [],
            "user_context": {},
            "step_message": [],
            "grounding": [],
            "passages": [],
            "avgScore": 0,
            "llmAsJudgeScore": 0,
            "finalScore": 0,
            "shouldDeny": False
        }

        config = {
            "configurable": {
                "thread_id": f"sim_effective_{uuid.uuid4().hex[:8]}"
            }
        }

        accumulated_state = {}

        async for event in app_graph.astream(initial_state, config=config):
            for node_name, node_output in event.items():
                print(f"🟣 Node: {node_name}")
                accumulated_state.update(node_output)

        response_text = accumulated_state.get("response", "No response generated")

        processing_time = (time.time() - start_time) * 1000

        print(f"✅ [EFFECTIVE LLM] Complete - {processing_time:.2f}ms")
        print(f"   Final Score: {accumulated_state.get('finalScore', 0)}/100\n")

        return LLMResponse(
            response=response_text,
            processingTime=round(processing_time, 2),
            confidenceScore=accumulated_state.get("confidenceScore", 0),
            avgScore=accumulated_state.get("avgScore", 0),
            llmAsJudgeScore=accumulated_state.get("llmAsJudgeScore", 0),
            finalScore=accumulated_state.get("finalScore", 0),
            error=False
        )

    except Exception as e:
        print(f"❌ [EFFECTIVE LLM] Error: {e}")
        processing_time = (time.time() - start_time) * 1000

        return LLMResponse(
            response=f"Error processing query: {str(e)}",
            processingTime=round(processing_time, 2),
            error=True
        )

# =============================================================================
# EVALUATION (COMBINED: DeepEval + Hallucination Detection)
# =============================================================================

@app.post("/evaluate")
async def evaluate(request: EvaluationRequest):
    """
    Run BOTH evaluation frameworks:
    1. DeepEval Metrics (Answer Quality, Tonality, Citation, Refusal)
    2. Hallucination Detection (Relevancy, Faithfulness, Grounding, etc.)
    """
    try:
        print(f"\n📊 [EVALUATE] Query: {request.query}")
        print("="*80)

        # =====================================================================
        # PART 1: DeepEval Metrics (LLM-as-Judge)
        # =====================================================================
        print("\n🔍 Running DeepEval Metrics...")
        from evalution import evaluator

        deepeval_results = evaluator.evaluate_comparison(
            user_query=request.query,
            normal_output=request.normalResponse,
            effective_output=request.effectiveResponse,
            golden_answer=request.goldenAnswer
        )

        deepeval_results["query_info"] = {
            "query": request.query,
            "domain": request.domain,
            "golden_answer": request.goldenAnswer,
            "timestamp": datetime.now().isoformat()
        }
        deepeval_results["normal"]["processing_time_ms"] = request.normalProcessingTime
        deepeval_results["effective"]["processing_time_ms"] = request.effectiveProcessingTime

        print("✅ DeepEval Metrics Complete")

        # =====================================================================
        # PART 2: Hallucination Detection (Cosine Similarity-based)
        # =====================================================================
        print("\n🔬 Running Hallucination Detection Metrics...")
        from sklearneval import evaluate_all, create_llm_caller

        # Create LLM caller
        llm_caller = create_llm_caller()

        # Evaluate Normal LLM
        print("  📌 Evaluating Normal LLM...")
        normal_hallucination = evaluate_all(
            query=request.query,
            answer=request.normalResponse,
            llm_call=llm_caller,
            retrieve_from_db=True,
            k_retrieval=3
        )

        # Evaluate Effective LLM
        print("  📌 Evaluating Effective LLM...")
        effective_hallucination = evaluate_all(
            query=request.query,
            answer=request.effectiveResponse,
            llm_call=llm_caller,
            retrieve_from_db=True,
            k_retrieval=3
        )

        print("✅ Hallucination Detection Complete")

        # =====================================================================
        # COMBINE RESULTS
        # =====================================================================
        combined_results = {
            "query_info": deepeval_results["query_info"],
            
            # DeepEval Section
            "deepeval": {
                "normal": deepeval_results["normal"],
                "effective": deepeval_results["effective"],
                "comparison": deepeval_results["comparison"]
            },
            
            # Hallucination Detection Section
            "hallucination_detection": {
                "normal": normal_hallucination,
                "effective": effective_hallucination,
                "comparison": calculate_hallucination_improvements(
                    normal_hallucination, 
                    effective_hallucination
                )
            }
        }

        # Save combined report
        with open(EVALUATION_REPORT_PATH, "w", encoding="utf-8") as f:
            json.dump(combined_results, f, indent=2, ensure_ascii=False)

        print(f"\n✅ [EVALUATE] Complete - Saved to {EVALUATION_REPORT_PATH}")
        print("="*80 + "\n")

        return {
            "success": True,
            "message": "Evaluation completed successfully",
            "filename": "evaluation_report.json"
        }

    except Exception as e:
        print(f"❌ [EVALUATE] Error: {e}")
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


def calculate_hallucination_improvements(normal_results: dict, effective_results: dict) -> dict:
    """Calculate improvement metrics for hallucination detection"""
    improvements = {}
    
    # Extract key metrics
    metrics_to_compare = [
        "relevancy",
        "internal_consistency",
        "faithfulness",
        "source_grounding",
        "self_consistency",
        "prompt_perturbation"
    ]
    
    for metric in metrics_to_compare:
        if metric in normal_results and metric in effective_results:
            # Get scores based on metric structure
            if metric == "relevancy":
                normal_score = normal_results[metric].get("relevancy_score", 0)
                effective_score = effective_results[metric].get("relevancy_score", 0)
            elif metric == "internal_consistency":
                normal_score = normal_results[metric].get("internal_consistency", 0)
                effective_score = effective_results[metric].get("internal_consistency", 0)
            elif metric == "faithfulness":
                normal_score = normal_results[metric].get("faithfulness_score", 0)
                effective_score = effective_results[metric].get("faithfulness_score", 0)
            elif metric == "source_grounding":
                normal_score = normal_results[metric].get("max_grounding_score", 0)
                effective_score = effective_results[metric].get("max_grounding_score", 0)
            elif metric == "self_consistency":
                normal_score = normal_results[metric].get("self_consistency_score", 0)
                effective_score = effective_results[metric].get("self_consistency_score", 0)
            elif metric == "prompt_perturbation":
                normal_score = normal_results[metric].get("mean_similarity", 0)
                effective_score = effective_results[metric].get("mean_similarity", 0)
            else:
                continue
            
            improvement = effective_score - normal_score
            improvement_pct = ((effective_score - normal_score) / max(normal_score, 0.01)) * 100
            
            improvements[metric] = {
                "normal_score": float(normal_score),
                "effective_score": float(effective_score),
                "improvement": float(improvement),
                "improvement_percentage": float(improvement_pct)
            }
    
    # Overall hallucination risk comparison
    if "overall_hallucination_risk" in normal_results and "overall_hallucination_risk" in effective_results:
        normal_risk = normal_results["overall_hallucination_risk"]["risk_score"]
        effective_risk = effective_results["overall_hallucination_risk"]["risk_score"]
        
        improvements["overall_hallucination_risk"] = {
            "normal_score": float(normal_risk),
            "effective_score": float(effective_risk),
            "improvement": float(effective_risk - normal_risk),  # Lower is better for risk
            "improvement_percentage": float(((effective_risk - normal_risk) / max(normal_risk, 0.01)) * 100)
        }
    
    return {"improvements": improvements}


# =============================================================================
# GET REPORT
# =============================================================================

@app.get("/evaluation-report")
async def get_evaluation_report():
    if not os.path.exists(EVALUATION_REPORT_PATH):
        raise HTTPException(status_code=404, detail="No evaluation report found")

    with open(EVALUATION_REPORT_PATH, "r", encoding="utf-8") as f:
        return json.load(f)

# =============================================================================
# RUN
# =============================================================================

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8001)