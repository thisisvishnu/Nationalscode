from langchain_chroma import Chroma
from langchain_core.prompts import ChatPromptTemplate
from azureModels import llm, embeddings
import os

vectordb = Chroma(
    persist_directory="./chroma_db",
    embedding_function=embeddings
)

retriever = vectordb.as_retriever(
    search_kwargs={"k": 4}
)

prompt = ChatPromptTemplate.from_messages([
    (
        "system",
        """You are a helpful AI assistant.
Use the provided context to answer the user question.
If the context is insufficient, try your best to answer anyway."""
    ),
    (
        "human",
        """Question:
{question}

Context:
{context}

Answer:"""
    )
])

chain = prompt | llm

def normal_llm_with_rag(query: str):
    docs = retriever.invoke(query)
    context_text = ""
    for i, doc in enumerate(docs, 1):
        source = doc.metadata.get("source", "unknown")
        print(f"  Context {i} | Source: {source}")
        context_text += f"\n---\nSource: {source}\n{doc.page_content}\n"

    result = chain.invoke({
        "question": query,
        "context": context_text
    })
    print(result.content)
    return result.content
