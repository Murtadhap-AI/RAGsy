"""فهم السؤال — الاستدعاء الأول بالـ pipeline.

يحوّل سؤال المستخدم الخام (غالباً عامّي عراقي، وأحياناً فيه غلط إملائي أو
غامض) إلى سؤال واضح، ويحدّد نيّته. الهدف إن المستخدم ما يحتاج صيغة معيّنة —
حتى لو المعنى قريب بس، البوت يفهم شنو يقصد.

عند أي فشل يتراجع لـ (السؤال نفسه, "lookup") فالـ pipeline يكمل طبيعي.
"""

from config import CHAT_MODEL
from src.llm.client import chat_json

_INTENTS = {"overview", "lookup", "unclear"}

_PROMPT = """You normalise a user's raw question about their indexed documents.

The question is often in colloquial Arabic (Iraqi dialect), may be misspelled,
terse, or vague. Do NOT require a specific phrasing — capture what they mean.

Indexed documents: {docs}

Return ONE JSON object with exactly these keys:
  "clarified": one clear, well-formed version of the question, in the SAME
               language the user used. Fix spelling, expand dialect into plain
               phrasing, and resolve "this file" / "هذا الملف" to the document
               name when only one document is listed. Never invent specifics the
               user did not ask for.
  "intent":   one of:
                "overview" - asks what a document is about, or for a summary /
                             the main points (e.g. "شنو قصة هذا الملف",
                             "لخصلي", "عن شنو يحجي", "شبيه هذا الملف")
                "lookup"   - asks for a specific fact, definition, number, or
                             detail found somewhere in the documents
                "unclear"  - too vague or garbled to tell what is being asked

Examples:
{{"clarified": "ما هو موضوع مستند ANS Ch.3 وما أهم النقاط الواردة فيه؟", "intent": "overview"}}
{{"clarified": "What is the recommended daily dose of metformin?", "intent": "lookup"}}

User question: {question}"""


async def interpret(question, doc_names=None):
    """يرجّع (clarified_question, intent)."""
    docs = ", ".join(doc_names) if doc_names else "(not specified)"

    try:
        data = await chat_json(
            _PROMPT.format(docs=docs, question=question),
            model=CHAT_MODEL,
            max_tokens=250,
        )
    except Exception:
        return question, "lookup"

    if not isinstance(data, dict):
        return question, "lookup"

    clarified = data.get("clarified")
    if not isinstance(clarified, str) or not clarified.strip():
        clarified = question

    intent = data.get("intent")
    if intent not in _INTENTS:
        intent = "lookup"

    return clarified.strip(), intent
