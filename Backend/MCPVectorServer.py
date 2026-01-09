from fastmcp import FastMCP
import csv
from langchain_chroma import Chroma
from azureModels import embeddings

mcp = FastMCP("TruthGate MCP Server")

@mcp.tool
def process_data(input: str) -> str:
    """Process data on the server"""
    return f"Processed: {input.upper()} - from the server!"

@mcp.tool
def add_numbers(a: int, b: int) -> int:
    """Add two numbers"""
    return a + b

@mcp.tool
def query_vectordb(domain: str, query: str):
    """Query vector database based on domain"""
    
    # Domain → DB path mapping
    DOMAIN_DB_MAP = {
        "Banking": "./bfsi_db",
        "Healthcare": "./healthcare_db",
        "Manufacturing": "./manufacturing_db"
    }
    
    print(f"\n🔍 MCP Tool Called:")
    print(f"   Domain: {domain}")
    print(f"   Query: {query}")
    
    # Get database path
    path = DOMAIN_DB_MAP.get(domain, "./manufacturing_db")
    print(f"   DB Path: {path}")
    
    try:
        # Initialize ChromaDB
        vectordb = Chroma(
            persist_directory=path,
            embedding_function=embeddings
        )
        
        # Query the database
        results = vectordb.similarity_search_with_score(query, k=1)
        
        # Handle empty results
        if not results:
            print(f"   ⚠️ No results found")
            return {
                "content": "",
                "metadata": {},
                "similarity_score": None
            }
        
        doc, score = results[0]
        
        # Handle empty document safely
        if not doc or not doc.page_content.strip():
            print(f"   ⚠️ Empty document")
            return {
                "content": "",
                "metadata": {},
                "similarity_score": score
            }
        
        print(f"   ✅ Found result: {doc.metadata.get('filename', 'Unknown')}")
        print(f"   Similarity Score: {score}")
        
        return {
            "content": doc.page_content,
            "metadata": doc.metadata,
            "similarity_score": float(score)
        }
        
    except Exception as e:
        print(f"   ❌ Error: {e}")
        import traceback
        traceback.print_exc()
        return {
            "content": "",
            "metadata": {},
            "similarity_score": None
        }

if __name__ == "__main__":
    # HTTP transport on port 8000
    print("🚀 Starting MCP Server on port 8000...")
    mcp.run(transport="http", host="0.0.0.0", port=8010)