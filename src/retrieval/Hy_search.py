"""بحث هجين (دلالي + كلمات مفتاحية) مدموج بـ RRF.

كل هذه المرحلة صارت محلية بالكامل: صفر استدعاءات شبكة.
كل استعلامات التوسيع تنعمل لها embedding بدفعة واحدة، وChroma يستقبلها
كلها بـ query واحد بدل حلقة تكرر استدعاء لكل استعلام.
"""

from config import CANDIDATE_POOL_N, RRF_K, SEARCH_TOP_N
from src.retrieval.embedder import embed_texts, tokenize


def reciprocal_rank_fusion(ranked_lists, k=RRF_K):
    """يدمج عدة قوائم مرتّبة من المعرّفات بصيغة RRF القياسية."""
    scores = {}
    for ranked in ranked_lists:
        for rank, doc_id in enumerate(ranked):
            scores[doc_id] = scores.get(doc_id, 0.0) + 1.0 / (k + rank + 1)
    return [doc_id for doc_id, _ in sorted(scores.items(), key=lambda x: x[1], reverse=True)]


def multi_hybrid_search(queries, index, n=SEARCH_TOP_N, pool=CANDIDATE_POOL_N, sources=None):
    """يرجّع مجموعة مرشحين مدموجة من كل الاستعلامات.

    `sources`: مجموعة أسماء مستندات لحصر البحث بيها. None = كل المستندات.
    الحصر ينطبق على الجانبين — `where` لـ Chroma وفلترة مواقع لـ BM25 —
    حتى ما يتسرب مقطع من مستند غير مختار للـ rerank.
    """
    if not index or not index.chunks:
        return []

    queries = [q for q in queries if q and q.strip()]
    if not queries:
        return []

    sources = set(sources) if sources else None

    allowed_idx = None
    if sources is not None:
        allowed_idx = {
            i for i, cid in enumerate(index.ids)
            if index.source_by_id.get(cid) in sources
        }
        if not allowed_idx:
            return []

    per_query = min(n * 2, len(index.chunks))
    ranked_lists = []

    # --- الجانب الدلالي: embedding بدفعة واحدة + استعلام Chroma واحد ---
    embeddings = embed_texts(queries)
    where = {"source": {"$in": list(sources)}} if sources is not None else None
    result = index.collection.query(
        query_embeddings=embeddings, n_results=per_query, where=where
    )
    ranked_lists.extend(result.get("ids") or [])

    # --- جانب الكلمات المفتاحية: BM25 بايثون خالص، كلفته صفر ---
    if index.bm25 is not None:
        for query in queries:
            tokens = tokenize(query)
            if not tokens:
                continue
            scores = index.bm25.get_scores(tokens)
            order = sorted(range(len(scores)), key=lambda i: scores[i], reverse=True)
            if allowed_idx is not None:
                order = [i for i in order if i in allowed_idx]
            ranked_lists.append([index.ids[i] for i in order[:per_query] if scores[i] > 0])

    fused = reciprocal_rank_fusion(ranked_lists)
    return [index.text_by_id[i] for i in fused[:pool] if i in index.text_by_id]


def hybrid_search(question, index, n=SEARCH_TOP_N):
    """واجهة الاستعلام المفرد — محفوظة للتوافق."""
    return multi_hybrid_search([question], index, n=n, pool=n)
