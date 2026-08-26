"""منسّق الـ pipeline — 3 استدعاءات LLM لكل سؤال بدل 23.

  1. expand()               → توسيع + HyDE (استدعاء واحد)
  2. multi_hybrid_search()  → محلي بالكامل، صفر شبكة
  3. rerank()               → استدعاء واحد لكل المرشحين
  4. الجواب النهائي         → استدعاء واحد (مع دعم البث)
"""

from config import CHAT_MODEL, RERANK_TOP_N
from src.generation.query_expansion import expand
from src.llm.client import chat_stream, chat_text
from src.retrieval.Hy_search import multi_hybrid_search
from src.retrieval.reranker import rerank

_SYSTEM = (
    "You answer strictly from the provided context. "
    "If the context does not contain the answer, say so plainly instead of guessing. "
    "Answer in English."
)

_NO_CONTEXT = "No indexed content matched this question. Please upload a document first."


async def build_context(index, question, top_n=RERANK_TOP_N):
    """المراحل من التوسيع للـ rerank — مشتركة بين الوضع العادي ووضع البث."""
    queries, hyde = await expand(question)

    all_queries = [question] + queries
    if hyde:
        all_queries.append(hyde)

    candidates = multi_hybrid_search(all_queries, index)
    if not candidates:
        return []

    return await rerank(question, candidates, top_n=top_n)


def _messages(context, question):
    return [
        {"role": "system", "content": _SYSTEM},
        {
            "role": "user",
            "content": f"Context:\n{context}\n\nQuestion: {question}",
        },
    ]


async def ask(index, question, top_n=RERANK_TOP_N):
    passages = await build_context(index, question, top_n)
    if not passages:
        return _NO_CONTEXT

    context = "\n\n---\n\n".join(passages)
    return await chat_text(_messages(context, question), model=CHAT_MODEL, max_tokens=1024)


async def ask_stream(index, question, top_n=RERANK_TOP_N):
    """نفس المسار بس يبث الجواب — المستخدم يشوف أول كلمة فوراً."""
    passages = await build_context(index, question, top_n)
    if not passages:
        yield _NO_CONTEXT
        return

    context = "\n\n---\n\n".join(passages)
    async for piece in chat_stream(_messages(context, question), model=CHAT_MODEL, max_tokens=1024):
        yield piece
