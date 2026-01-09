import csv
import os
from datetime import datetime
from typing import Dict, Any
import json
from pathlib import Path

METRICS_CSV_PATH = "./metrics_data.csv"

# CSV Headers
CSV_HEADERS = [
    "timestamp",
    "session_id",
    "domain",
    "query",
    "response_length",
    "confidence_score",
    "avg_score",
    "llm_judge_score",
    "final_score",
    "should_deny",
    "query_clarity_score",
    "grounding_count",
    "passages_count",
    "processing_time_ms",
    "agent_clarity_assurance",
    "agent_evidence_aggregation",
    "agent_response_governance",
    "agent_truth_alignment",
    "agent_tonality",
    "guardrail_passed",
    "hallucination_risk_score"
]

def initialize_csv():
    """Initialize CSV file with headers if it doesn't exist"""
    if not os.path.exists(METRICS_CSV_PATH):
        with open(METRICS_CSV_PATH, 'w', newline='', encoding='utf-8') as f:
            writer = csv.DictWriter(f, fieldnames=CSV_HEADERS)
            writer.writeheader()
        print(f"✅ Initialized metrics CSV at {METRICS_CSV_PATH}")

def store_metrics(state: Dict[str, Any], session_id: str, processing_time_ms: float = 0):
    """Store metrics from agent state to CSV"""
    try:
        initialize_csv()
        
        # Calculate hallucination risk score (inverse of final score)
        final_score = state.get("finalScore", 0)
        hallucination_risk = 100 - final_score if final_score > 0 else 100
        
        # Extract agent completion statuses from step_messages
        step_messages = state.get("step_message", [])
        agent_statuses = {
            "agent_clarity_assurance": any("Clarity" in str(msg) or "query_analyzer" in str(msg) for msg in step_messages),
            "agent_evidence_aggregation": any("Grounding" in str(msg) or "grounding" in str(msg) for msg in step_messages),
            "agent_response_governance": any("Generated" in str(msg) or "generation" in str(msg) for msg in step_messages),
            "agent_truth_alignment": any("Validation" in str(msg) or "validation" in str(msg) for msg in step_messages),
            "agent_tonality": any("Feedback" in str(msg) or "Router" in str(msg) for msg in step_messages)
        }
        
        metrics_row = {
            "timestamp": datetime.now().isoformat(),
            "session_id": session_id,
            "domain": state.get("domain", "general"),
            "query": state.get("query", "")[:200],  # Truncate long queries
            "response_length": len(state.get("response", "")),
            "confidence_score": state.get("confidenceScore", 0),
            "avg_score": state.get("avgScore", 0),
            "llm_judge_score": state.get("llmAsJudgeScore", 0),
            "final_score": final_score,
            "should_deny": state.get("shouldDeny", False),
            "query_clarity_score": state.get("queryClarityScore", 1.0),
            "grounding_count": len(state.get("grounding", [])),
            "passages_count": len(state.get("passages", [])),
            "processing_time_ms": processing_time_ms,
            "agent_clarity_assurance": agent_statuses["agent_clarity_assurance"],
            "agent_evidence_aggregation": agent_statuses["agent_evidence_aggregation"],
            "agent_response_governance": agent_statuses["agent_response_governance"],
            "agent_truth_alignment": agent_statuses["agent_truth_alignment"],
            "agent_tonality": agent_statuses["agent_tonality"],
            "guardrail_passed": state.get("guardrail_passed", False),
            "hallucination_risk_score": hallucination_risk
        }
        
        with open(METRICS_CSV_PATH, 'a', newline='', encoding='utf-8') as f:
            writer = csv.DictWriter(f, fieldnames=CSV_HEADERS)
            writer.writerow(metrics_row)
        
        print(f"✅ Metrics stored for session {session_id}")
        return True
        
    except Exception as e:
        print(f"❌ Error storing metrics: {e}")
        import traceback
        traceback.print_exc()
        return False

def get_all_metrics():
    """Read all metrics from CSV"""
    try:
        if not os.path.exists(METRICS_CSV_PATH):
            return []
        
        with open(METRICS_CSV_PATH, 'r', encoding='utf-8') as f:
            reader = csv.DictReader(f)
            return list(reader)
    except Exception as e:
        print(f"❌ Error reading metrics: {e}")
        return []

def get_metrics_summary():
    """Generate summary statistics from metrics"""
    metrics = get_all_metrics()
    
    if not metrics:
        return {
            "total_queries": 0,
            "avg_final_score": 0,
            "avg_hallucination_risk": 0,
            "avg_confidence": 0,
            "guardrail_success_rate": 0,
            "denial_rate": 0,
            "domain_breakdown": {},
            "agent_usage": {
                "clarity_assurance": 0,
                "evidence_aggregation": 0,
                "response_governance": 0,
                "truth_alignment": 0,
                "tonality": 0
            }
        }
    
    total = len(metrics)
    
    # Calculate averages
    final_scores = [float(m.get("final_score", 0)) for m in metrics]
    hallucination_risks = [float(m.get("hallucination_risk_score", 0)) for m in metrics]
    confidence_scores = [float(m.get("confidence_score", 0)) for m in metrics]
    
    guardrails_passed = sum(1 for m in metrics if m.get("guardrail_passed") == "True")
    denials = sum(1 for m in metrics if m.get("should_deny") == "True")
    
    # Domain breakdown
    domain_counts = {}
    for m in metrics:
        domain = m.get("domain", "general")
        domain_counts[domain] = domain_counts.get(domain, 0) + 1
    
    # Agent usage
    agent_usage = {
        "clarity_assurance": sum(1 for m in metrics if m.get("agent_clarity_assurance") == "True"),
        "evidence_aggregation": sum(1 for m in metrics if m.get("agent_evidence_aggregation") == "True"),
        "response_governance": sum(1 for m in metrics if m.get("agent_response_governance") == "True"),
        "truth_alignment": sum(1 for m in metrics if m.get("agent_truth_alignment") == "True"),
        "tonality": sum(1 for m in metrics if m.get("agent_tonality") == "True")
    }
    
    return {
        "total_queries": total,
        "avg_final_score": sum(final_scores) / total if total > 0 else 0,
        "avg_hallucination_risk": sum(hallucination_risks) / total if total > 0 else 0,
        "avg_confidence": sum(confidence_scores) / total if total > 0 else 0,
        "guardrail_success_rate": (guardrails_passed / total * 100) if total > 0 else 0,
        "denial_rate": (denials / total * 100) if total > 0 else 0,
        "domain_breakdown": domain_counts,
        "agent_usage": agent_usage
    }