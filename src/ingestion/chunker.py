import re
from config import CHUNK_MAX_SIZE


def chunksfile(text):
    sentences = re.split(r'(?<=[,.!?])\s+', text.strip())
    sentences = [s for s in sentences if s.strip()]

    chunks = []
    current = ""

    for i in sentences:
        if len(i) + len(current) <= CHUNK_MAX_SIZE:
            current += i + " "
        else:
            chunks.append(current.strip())
            current = i + " "

    if current:
        chunks.append(current.strip())

    return chunks