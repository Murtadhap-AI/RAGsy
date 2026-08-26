import re

from config import CHUNK_MAX_SIZE, CHUNK_OVERLAP

# الكسر على نهايات الجمل فقط — الفاصلة `,` مقصودة الاستثناء لأنها كانت
# تفتّت النص لشظايا قصيرة وتكثّر عدد الـ chunks بلا فائدة.
_SENT_RE = re.compile(r"(?<=[.!?])\s+")


def _hard_split(sentence, max_size):
    """جملة أطول من الحد لوحدها: نقسمها على حدود الكلمات بدل ما نهملها."""
    words = sentence.split()
    parts, current = [], ""
    for w in words:
        if current and len(current) + len(w) + 1 > max_size:
            parts.append(current)
            current = w
        else:
            current = f"{current} {w}".strip()
    if current:
        parts.append(current)
    return parts


def chunksfile(text, max_size=CHUNK_MAX_SIZE, overlap=CHUNK_OVERLAP):
    sentences = []
    for raw in _SENT_RE.split(text.strip()):
        s = raw.strip()
        if not s:
            continue
        if len(s) > max_size:
            sentences.extend(_hard_split(s, max_size))
        else:
            sentences.append(s)

    chunks = []
    current = []
    current_len = 0

    for s in sentences:
        if current and current_len + len(s) + 1 > max_size:
            chunks.append(" ".join(current))

            # overlap: نحمل آخر جملة/جملتين للـ chunk الجاي حتى ما ينقطع السياق
            tail, tail_len = [], 0
            for prev in reversed(current):
                if tail_len + len(prev) + 1 > overlap:
                    break
                tail.insert(0, prev)
                tail_len += len(prev) + 1
            current, current_len = tail, tail_len

        current.append(s)
        current_len += len(s) + 1

    if current:
        chunks.append(" ".join(current))

    return [c.strip() for c in chunks if c.strip()]
