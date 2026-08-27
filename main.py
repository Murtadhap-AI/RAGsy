import asyncio
import os

from src.generation.answer import ask, ask_stream
from src.ingestion.chunker import chunksfile
from src.ingestion.loader import fr_schunks
from src.retrieval.embedder import bulid_index, load_index

__all__ = ["setup", "ask_question", "ask_question_stream", "load_index"]


def setup(file_name, reset=False):
    """يقرأ ملفاً، يقطّعه، ويضيفه للفهرس الدائم. يرجّع Index."""
    text = fr_schunks(file_name)
    chunks = chunksfile(text)
    source = os.path.basename(file_name)
    return bulid_index(chunks, source=source, reset=reset)


async def ask_question(index, question, sources=None):
    return await ask(index, question, sources=sources)


def ask_question_stream(index, question, sources=None):
    return ask_stream(index, question, sources=sources)


async def _main():
    index = setup(os.path.join("data", "medications_database.md"))
    print(f"indexed chunks: {len(index)}")
    answer = await ask_question(index, "What is Metformin used for?")
    print(answer)


if __name__ == "__main__":
    asyncio.run(_main())
