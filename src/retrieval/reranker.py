"""إعادة ترتيب المرشحين باستدعاء LLM **واحد** بدل استدعاء لكل مقطع.

النسخة القديمة كانت تستدعي النموذج لكل مرشح (حتى 20 استدعاء)، وفوق ذلك
كان `float()` يفشل على مخرجات نماذج التفكير فينطي `score = 0` للجميع —
يعني الترتيب ما كان يتغير أصلاً بينما الكلفة تُدفع كاملة.
"""

from config import FAST_MODEL, RERANK_TOP_N
from src.llm.client import chat_json

_MAX_PASSAGE_CHARS = 480  # نقص المقاطع حتى يبقى الـ prompt صغير وتحت حد الـ TPM


def _build_prompt(question, candidates, top_n):
    listed = "\n\n".join(
        f"[{i}] {c[:_MAX_PASSAGE_CHARS]}" for i, c in enumerate(candidates)
    )
    return (
        "You rank passages by how well they answer a question.\n"
        f"Return ONLY JSON: {{\"ranking\": [indices]}} — the {top_n} best passage "
        "indices, most relevant first. Use only indices that appear below.\n\n"
        f"Question: {question}\n\nPassages:\n{listed}"
    )


async def rerank(question, candidates, top_n=RERANK_TOP_N):
    candidates = list(candidates)
    if len(candidates) <= top_n:
        return candidates

    try:
        data = await chat_json(
            _build_prompt(question, candidates, top_n),
            model=FAST_MODEL,
            max_tokens=256,
        )
        ranking = (data or {}).get("ranking") or []

        picked, seen = [], set()
        for idx in ranking:
            try:
                i = int(idx)
            except (TypeError, ValueError):
                continue
            if 0 <= i < len(candidates) and i not in seen:
                seen.add(i)
                picked.append(candidates[i])

        if picked:
            # نكمّل من ترتيب RRF إذا النموذج رجّع أقل من المطلوب
            for c in candidates:
                if len(picked) >= top_n:
                    break
                if c not in picked:
                    picked.append(c)
            return picked[:top_n]
    except Exception:
        pass

    # تراجع آمن: ترتيب RRF — وهو ترتيب صالح، مو عشوائي مثل حالة score=0 القديمة
    return candidates[:top_n]
