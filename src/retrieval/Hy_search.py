import ollama
from config import EMBEDDING_MODEL, SEARCH_TOP_N, RRF_K


def reciprocal_rank_fusion(semantic_result, keyword_result, k=RRF_K):
    scores = {}

    for rank, doc in enumerate(semantic_result):
        scores[doc] = scores.get(doc, 0) + 1 / (1 + rank + k)

    for rank, doc in enumerate(keyword_result):
        scores[doc] = scores.get(doc, 0) + 1 / (1 + rank + k)

    sorted_docs = sorted(scores.items(), key=lambda x: x[1], reverse=True)
    return [doc for doc, score in sorted_docs]


def hybrid_search(question, bm25, chunks, collection, n=SEARCH_TOP_N):
    q_embedding = ollama.embeddings(
        model=EMBEDDING_MODEL,
        prompt=question
    )["embedding"]

    semantic_result = collection.query(
        query_embeddings=[q_embedding],
        n_results=n * 2
    )
    semantic_ids = semantic_result['ids'][0]

    tokens = question.lower().split()
    scores = bm25.get_scores(tokens)

    top_indics = sorted(
        range(len(scores)),
        key=lambda i: scores[i],
        reverse=True
    )[:n * 2]

    keyword_ids = [f"chunk_{word_id}" for word_id in top_indics]

    fused = reciprocal_rank_fusion(semantic_ids, keyword_ids)
    top_id = fused[:n]

    ollama.embeddings(model=EMBEDDING_MODEL, keep_alive=0)

    return [chunks[int(i.split("_")[1])] for i in top_id]