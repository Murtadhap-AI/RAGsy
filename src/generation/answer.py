import ollama
from config import CHAT_MODEL
from src.generation.query_expansion import generate_multi_query, generate_answer
from src.retrieval.Hy_search import hybrid_search
from src.retrieval.reranker import rerank


def ask(collection, bm25, chunks, question):
    multi_query = generate_multi_query(question)
    all_quiery = [question] + multi_query

    hy_doc = generate_answer(question)
    all_quiery.append(hy_doc)

    all_result = []

    for query in all_quiery:
        result = hybrid_search(query, bm25, chunks, collection)
        all_result.extend(result)

    unique_results = list(dict.fromkeys(all_result))

    reranked_result = rerank(question, unique_results, top_n=4)

    context = "\n\n".join(reranked_result)

    response = ollama.chat(
        model=CHAT_MODEL,
        messages=[
            {
                "role": "user",
                "content": f"Based on the following context, please answer the question strictly in English.\n\nContext:\n{context}\n\nQuestion: {question}"
            }
        ]
    )

    ollama.chat(model=CHAT_MODEL, keep_alive=0)

    return response["message"]["content"]