from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from finalcode import app_graph
from metrics_storage import store_metrics
from metrics_storage import get_all_metrics, get_metrics_summary

import time
import uuid
import json

app = FastAPI(title="LangGraph RAG WebSocket API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory session store (use Redis in production)
active_sessions = {}

@app.get("/")
async def root():
    return {"message": "LangGraph RAG WebSocket API is running"}

@app.get("/health")
async def health():
    return {"status": "healthy"}

@app.websocket("/ws/chat")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    print("✅ WebSocket connection accepted")
    
    session_id = None
    domain = None
    
    try:
        while True:
            data = await websocket.receive_json()
            query = data.get("query", "")
            received_session_id = data.get("session_id", None)
            received_domain = data.get("domain", "general")
            
            # START TIMING
            start_time = time.time()
            
            # ... existing session management code ...
            
            if not session_id:
                if received_session_id:
                    session_id = received_session_id
                    print(f"🔄 Resuming session: {session_id}")
                    if session_id in active_sessions:
                        domain = active_sessions[session_id].get("domain", received_domain)
                else:
                    session_id = str(uuid.uuid4())
                    domain = received_domain
                    print(f"🆕 New session created: {session_id} | Domain: {domain}")
                    await websocket.send_json({
                        "type": "session_init",
                        "session_id": session_id,
                        "domain": domain
                    })
            
            if received_domain and received_domain != domain:
                domain = received_domain
                print(f"🔄 Domain updated to: {domain}")
            
            print(f"📝 [Session: {session_id}] [Domain: {domain}] Received query: {query}")
            
            if not query:
                await websocket.send_json({
                    "type": "error",
                    "content": "Query is required"
                })
                continue
            
            # ... existing state management code ...
            
            if session_id in active_sessions:
                previous_state = active_sessions[session_id]
                print(f"📚 Found previous state with {len(previous_state.get('conversation_history', []))} conversations")
            else:
                previous_state = {
                    "conversation_history": [],
                    "user_context": {},
                    "domain": domain
                }
                print(f"🆕 Starting new conversation history with domain: {domain}")
            
            initial_state = {
                "query": query,
                "conversation_history": previous_state.get("conversation_history", []),
                "user_context": previous_state.get("user_context", {}),
                "domain": domain,
                "grounding": [],
                "passages": [],
                "avgScore": 0,
                "llmAsJudgeScore": 0,
                "finalScore": 0,
                "shouldDeny": False,
                "step_message": [],
                "guardrail_passed": False
            }
            
            config = {"configurable": {"thread_id": session_id}}
            
            accumulated_state = {}
            is_clarification = False
            
            try:
                async for event in app_graph.astream(initial_state, config=config):
                    print(f"📦 Event received: {event}")
                    
                    for node_name, node_output in event.items():
                        print(f"🔄 Node: {node_name}")
                        accumulated_state.update(node_output)
                        
                        step_messages = node_output.get("step_message", [])
                        if step_messages:
                            if isinstance(step_messages, str):
                                step_messages = [step_messages]
                            
                            for step_msg in step_messages:
                                print(f"📤 Sending step: {step_msg}")
                                await websocket.send_json({
                                    "type": "step",
                                    "node": node_name,
                                    "message": step_msg
                                })
                        
                        if node_name == "query_analyzer":
                            clarification = node_output.get("clarificationQuestion", "")
                            clarity_score = node_output.get("queryClarityScore", 1.0)
                            
                            print(f"🎯 Clarity Score: {clarity_score}, Clarification: '{clarification}'")
                            
                            conv_history = initial_state.get("conversation_history", [])
                            threshold = 0.5 if conv_history else 0.7
                            
                            if clarification and clarity_score < threshold:
                                print("⚠️ Clarification needed, will send after pipeline stops")
                                is_clarification = True
                
                # CALCULATE PROCESSING TIME
                processing_time_ms = (time.time() - start_time) * 1000
                
                print(f"✅ Pipeline complete. Is clarification: {is_clarification}")
                print(f"📊 Accumulated state keys: {accumulated_state.keys()}")
                
                # STORE METRICS TO CSV
                store_metrics(accumulated_state, session_id, processing_time_ms)
                
                active_sessions[session_id] = {
                    "conversation_history": accumulated_state.get("conversation_history", previous_state["conversation_history"]),
                    "user_context": accumulated_state.get("user_context", previous_state["user_context"]),
                    "domain": domain,
                    "last_query": query,
                    "last_response": accumulated_state.get("response", "")
                }
                
                print(f"💾 Saved session state. History length: {len(active_sessions[session_id]['conversation_history'])}")
                
                if is_clarification:
                    clarification_text = accumulated_state.get("clarificationQuestion", "")
                    print(f"📤 Sending clarification: {clarification_text}")
                    
                    await websocket.send_json({
                        "type": "complete",
                        "response": clarification_text,
                        "needsClarification": True,
                        "isComplete": True,
                        "session_id": session_id,
                        "domain": domain,
                        "conversation_count": len(active_sessions[session_id]['conversation_history'])
                    })
                else:
                    response = accumulated_state.get("response", "")
                    print(f"📤 Sending final response: {response[:100]}...")
                    
                    for char in response:
                        await websocket.send_json({
                            "type": "streaming",
                            "chunk": char
                        })
                    
                    await websocket.send_json({
                        "type": "complete",
                        "response": response,
                        "confidenceScore": accumulated_state.get("confidenceScore", 0),
                        "avgScore": accumulated_state.get("avgScore", 0),
                        "llmAsJudgeScore": accumulated_state.get("llmAsJudgeScore", 0),
                        "finalScore": accumulated_state.get("finalScore", 0),
                        "shouldDeny": accumulated_state.get("shouldDeny", False),
                        "tracingLinks": accumulated_state.get("tracingLinks", ""),
                        "reasoning": accumulated_state.get("reasoning", ""),
                        "metadata": accumulated_state.get("metadata", {}),
                        "Feedback": accumulated_state.get("Feedback", ""),
                        "needsClarification": False,
                        "isComplete": True,
                        "session_id": session_id,
                        "domain": domain,
                        "conversation_count": len(active_sessions[session_id]['conversation_history'])
                    })
                    
            except Exception as e:
                print(f"❌ Graph execution error: {e}")
                import traceback
                traceback.print_exc()
                await websocket.send_json({
                    "type": "error",
                    "content": f"Error: {str(e)}",
                    "isComplete": True
                })
            
    except WebSocketDisconnect:
        print(f"❌ Client disconnected. Session {session_id} preserved in memory.")
    except Exception as e:
        print(f"❌ WebSocket error: {e}")
        import traceback
        traceback.print_exc()




@app.get("/api/metrics/summary")
async def get_metrics_summary_endpoint():
    """Get summary statistics"""
    return get_metrics_summary()

@app.get("/api/metrics/all")
async def get_all_metrics_endpoint():
    """Get all metrics data"""
    return get_all_metrics()

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8080)