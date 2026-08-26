"""توسيع الاستعلام: Multi-Query + HyDE بـ **استدعاء واحد** بدل اثنين.

الدمج يوفّر استدعاء كامل، ويحل بق التحليل القديم اللي كان ياخذ أول 3 أسطر
من كتلة <think> ويعتبرها الأسئلة المُعاد صياغتها.
"""

from config import FAST_MODEL, MULTI_QUERY_N
from src.llm.client import chat_json

# الـ schema موصوف صراحة مع مثال مكتمل — الصيغة المختصرة كانت تخلي النموذج
# يدمج المفتاحين ويحشر "hyde" كعنصر داخل مصفوفة queries.
_PROMPT = """Expand a search query for document retrieval.

Respond with ONE JSON object that has exactly two keys:
  "queries": an array of exactly {n} strings. Each string is a full alternative
             phrasing of the question, using different wording and synonyms.
  "hyde":    ONE string containing a hypothetical 2-3 sentence passage, written
             like an excerpt from a reference book, that would answer the question.

Example of the exact format expected:
{{"queries": ["first rephrasing of the question", "second rephrasing of the question", "third rephrasing of the question"], "hyde": "A short passage written in the style of a reference book that answers the question."}}

Question: {question}"""

_MIN_QUERY_LEN = 8


async def expand(question, n=MULTI_QUERY_N):
    """يرجّع (queries, hyde). عند أي فشل نتراجع للسؤال الأصلي لوحده."""
    try:
        data = await chat_json(
            _PROMPT.format(n=n, question=question),
            model=FAST_MODEL,
            max_tokens=600,
        )
    except Exception:
        return [], ""

    if not isinstance(data, dict):
        return [], ""

    hyde = data.get("hyde") or ""
    hyde = hyde.strip() if isinstance(hyde, str) else ""

    raw = data.get("queries") or []
    queries = []
    for q in raw:
        if not isinstance(q, str):
            continue
        q = q.strip()
        # تصفية دفاعية: النموذج أحياناً يحشر أسماء المفاتيح أو علامات ترقيم
        # كعناصر بالمصفوفة بدل ما يفصل الحقلين.
        if len(q) < _MIN_QUERY_LEN or q.lower() in {"hyde", "queries"}:
            continue
        if not hyde and len(q) > 120:
            # الحقل الطويل هو نص الـ HyDE اللي انحشر بالغلط بالمصفوفة
            hyde = q
            continue
        queries.append(q)

    return queries[:n], hyde
