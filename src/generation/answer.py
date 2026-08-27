"""منسّق الـ pipeline — 4 استدعاءات LLM لسؤال lookup، 3 لسؤال overview.

  1. interpret()            → يفهم السؤال العامّي/الغامض ويحدّد نيّته (استدعاء واحد)
  2. expand()               → توسيع (+ HyDE لأسئلة lookup فقط) — استدعاء واحد
  3. multi_hybrid_search()  → محلي بالكامل، صفر شبكة
  4. rerank()               → استدعاء واحد — lookup فقط (overview ياخذ ترتيب RRF)
  5. الجواب النهائي         → استدعاء واحد (مع دعم البث)

كان 3 استدعاءات؛ أُضيف `interpret()` عمداً حتى ما يعتمد المستخدم على صيغة
سؤال معيّنة — سؤال عامّي قريب المعنى يكفي.
"""

from config import (
    CANDIDATE_POOL_N,
    CHAT_MODEL,
    OVERVIEW_POOL_N,
    OVERVIEW_TOP_N,
    RERANK_TOP_N,
    SEARCH_TOP_N,
)
from src.generation.interpret import interpret
from src.generation.query_expansion import expand
from src.llm.client import chat_stream, chat_text
from src.retrieval.Hy_search import multi_hybrid_search
from src.retrieval.reranker import rerank

_LANG_RULE = (
    " Always reply in the same language as the question — if the question is in "
    "Arabic, the entire answer must be in Arabic, even when the context is in "
    "another language."
)

_SYSTEM_LOOKUP = (
    "You answer strictly from the provided context. Understand the intent behind "
    "the question even if it is phrased loosely or colloquially. If the context "
    "genuinely does not contain the answer, say so plainly instead of guessing."
    + _LANG_RULE
)

_SYSTEM_OVERVIEW = (
    "You describe what the provided context is about and lay out its main points. "
    "The context is excerpts from one or more documents and may be fragmentary or "
    "out of order — synthesise the best overview you can from it. Only say it is "
    "insufficient if it is essentially empty."
    + _LANG_RULE
)

_SYSTEM_UNCLEAR = (
    "The user's question is vague. State briefly how you understood it, answer "
    "that from the provided context, then invite the user to rephrase if you got "
    "it wrong. Do not guess beyond the context."
    + _LANG_RULE
)

_SYSTEMS = {
    "lookup": _SYSTEM_LOOKUP,
    "overview": _SYSTEM_OVERVIEW,
    "unclear": _SYSTEM_UNCLEAR,
}

_NO_CONTEXT = (
    "لا يوجد محتوى مفهرس يطابق هذا السؤال. الرجاء رفع مستند أولاً.\n"
    "No indexed content matched this question. Please upload a document first."
)

# رسالة نظيفة بدل رمي خطأ Groq الخام (413/rate_limit) للمستخدم
_RATE_LIMITED = (
    "مزوّد الـ LLM رفض الطلب: تجاوزت حدّ الاستهلاك (Groq المجاني ~8000 توكن/دقيقة). "
    "انتظر شوية وحاول، أو بدّل CHAT_MODEL لموديل أخف، أو ترقّي خطة Groq.\n"
    "LLM provider rejected the request: rate limit exceeded (Groq free tier "
    "~8000 tokens/min). Wait a moment and retry, use a lighter CHAT_MODEL, or "
    "upgrade the Groq plan."
)

# نقصّ كل مقطع قبل الـ prompt النهائي حتى يبقى الطلب تحت حد الـ TPM.
# lookup يحتاج تفصيل أكثر؛ overview يحتاج تغطية أوسع بمقاطع أقصر.
_CLIP_LOOKUP = 850
_CLIP_OVERVIEW = 420
_ANSWER_MAX_TOKENS = 768


def _is_rate_limit(exc):
    s = str(exc).lower()
    return any(
        m in s
        for m in ("rate_limit", "rate limit", "tokens per minute", "request too large")
    )


def _context(passages, intent):
    clip = _CLIP_OVERVIEW if intent == "overview" else _CLIP_LOOKUP
    return "\n\n---\n\n".join(p[:clip].strip() for p in passages)


def _doc_names(index, sources):
    if sources:
        return sorted(set(sources))
    return list(index.source_counts())


async def build_context(index, question, sources=None):
    """فهم السؤال → توسيع → بحث هجين → (rerank لأسئلة lookup).

    مشتركة بين الوضع العادي ووضع البث. ترجّع (passages, intent, clarified).
    `sources` يحصر الاسترجاع بمستندات محددة (None = الكل)."""
    clarified, intent = await interpret(question, _doc_names(index, sources))

    queries, hyde = await expand(clarified, intent)
    all_queries = [clarified, question] + queries
    if hyde:
        all_queries.append(hyde)

    overview = intent == "overview"
    candidates = multi_hybrid_search(
        all_queries,
        index,
        n=(OVERVIEW_TOP_N if overview else SEARCH_TOP_N),
        pool=(OVERVIEW_POOL_N if overview else CANDIDATE_POOL_N),
        sources=sources,
    )
    if not candidates:
        return [], intent, clarified

    if overview:
        # لسؤال "لخّص/شنو هذا الملف" المطلوب تغطية واسعة مو ترتيب دقيق —
        # ترتيب RRF يكفي، ونوفّر استدعاء rerank كامل.
        passages = candidates[:OVERVIEW_TOP_N]
    else:
        passages = await rerank(clarified, candidates, top_n=RERANK_TOP_N)
    return passages, intent, clarified


def _messages(context, question, clarified, intent):
    asked = question
    if clarified and clarified.strip() != question.strip():
        asked = f"{question}\n\n(Interpreted as: {clarified})"
    return [
        {"role": "system", "content": _SYSTEMS.get(intent, _SYSTEM_LOOKUP)},
        {"role": "user", "content": f"Context:\n{context}\n\nQuestion: {asked}"},
    ]


async def ask(index, question, sources=None):
    passages, intent, clarified = await build_context(index, question, sources)
    if not passages:
        return _NO_CONTEXT

    messages = _messages(_context(passages, intent), question, clarified, intent)
    try:
        return await chat_text(messages, model=CHAT_MODEL, max_tokens=_ANSWER_MAX_TOKENS)
    except Exception as exc:
        if _is_rate_limit(exc):
            return _RATE_LIMITED
        raise


async def ask_stream(index, question, sources=None):
    """نفس المسار بس يبث الجواب — المستخدم يشوف أول كلمة فوراً."""
    passages, intent, clarified = await build_context(index, question, sources)
    if not passages:
        yield _NO_CONTEXT
        return

    messages = _messages(_context(passages, intent), question, clarified, intent)
    try:
        async for piece in chat_stream(
            messages, model=CHAT_MODEL, max_tokens=_ANSWER_MAX_TOKENS
        ):
            yield piece
    except Exception as exc:
        if _is_rate_limit(exc):
            yield _RATE_LIMITED
            return
        raise
