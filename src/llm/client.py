"""طبقة LLM موحّدة فوق أي endpoint متوافق مع OpenAI (Groq / xAI / Together / vLLM).

العميل يُبنى مرة وحدة على مستوى الموديول — يعني connection pooling، بلا إعادة
مصافحة TLS مع كل استدعاء، وبلا أي مفهوم يشبه keep_alive=0 مال Ollama.
"""

import json
import re

from openai import AsyncOpenAI, OpenAI

from config import (
    CHAT_MODEL,
    LLM_API_KEY,
    LLM_BASE_URL,
    LLM_EXTRA_BODY,
    LLM_MAX_RETRIES,
    LLM_TIMEOUT,
)

_kwargs = dict(
    base_url=LLM_BASE_URL,
    api_key=LLM_API_KEY or "missing-key",
    timeout=LLM_TIMEOUT,
    max_retries=LLM_MAX_RETRIES,
)

client = OpenAI(**_kwargs)
aclient = AsyncOpenAI(**_kwargs)

_THINK_RE = re.compile(r"<think>.*?</think>", re.DOTALL | re.IGNORECASE)
_OPEN_THINK_RE = re.compile(r"^.*?</think>", re.DOTALL | re.IGNORECASE)


def strip_think(text):
    """يشيل كتل <think>…</think> — نماذج الـ reasoning تطلعها افتراضياً وتكسر التحليل."""
    if not text:
        return ""
    text = _THINK_RE.sub("", text)
    if "</think>" in text.lower():
        text = _OPEN_THINK_RE.sub("", text)
    return text.strip()


def extract_json(text):
    """يحلل JSON حتى لو النموذج غلّفه بـ ```json أو نص زائد."""
    text = strip_think(text)
    if not text:
        return None

    fence = re.search(r"```(?:json)?\s*(.*?)```", text, re.DOTALL)
    if fence:
        text = fence.group(1).strip()

    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass

    # آخر محاولة: أول كتلة {...} متوازنة بالنص
    start = text.find("{")
    if start == -1:
        return None
    depth = 0
    for i in range(start, len(text)):
        if text[i] == "{":
            depth += 1
        elif text[i] == "}":
            depth -= 1
            if depth == 0:
                try:
                    return json.loads(text[start : i + 1])
                except json.JSONDecodeError:
                    return None
    return None


def _body(extra):
    merged = dict(LLM_EXTRA_BODY)
    if extra:
        merged.update(extra)
    return merged or None


async def chat_json(prompt, model=None, max_tokens=512, extra_body=None):
    """استدعاء واحد يرجّع dict. يتراجع بأمان إذا المزوّد ما يدعم response_format."""
    messages = [{"role": "user", "content": prompt}]
    common = dict(
        model=model or CHAT_MODEL,
        messages=messages,
        temperature=0,
        max_tokens=max_tokens,
        extra_body=_body(extra_body),
    )

    try:
        resp = await aclient.chat.completions.create(
            response_format={"type": "json_object"}, **common
        )
    except Exception:
        # بعض المزوّدين/النماذج ما تدعم JSON mode — نعيد المحاولة بدونها
        resp = await aclient.chat.completions.create(**common)

    return extract_json(resp.choices[0].message.content)


async def chat_text(messages, model=None, max_tokens=1024, temperature=0.2, extra_body=None):
    resp = await aclient.chat.completions.create(
        model=model or CHAT_MODEL,
        messages=messages,
        temperature=temperature,
        max_tokens=max_tokens,
        extra_body=_body(extra_body),
    )
    return strip_think(resp.choices[0].message.content)


async def chat_stream(messages, model=None, max_tokens=1024, temperature=0.2, extra_body=None):
    """يبث الجواب توكن-توكن — المستخدم يشوف أول كلمة فوراً بدل ما يستنى السلسلة كاملة."""
    stream = await aclient.chat.completions.create(
        model=model or CHAT_MODEL,
        messages=messages,
        temperature=temperature,
        max_tokens=max_tokens,
        stream=True,
        extra_body=_body(extra_body),
    )

    in_think = False
    async for chunk in stream:
        if not chunk.choices:
            continue
        piece = chunk.choices[0].delta.content
        if not piece:
            continue

        # تصفية كتل التفكير أثناء البث
        if "<think>" in piece.lower():
            in_think = True
            continue
        if "</think>" in piece.lower():
            in_think = False
            continue
        if in_think:
            continue

        yield piece
