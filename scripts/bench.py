"""قياس زمني للـ pipeline: الفهرسة + الأسئلة.

    python scripts/bench.py data/medications_database.md
"""

import asyncio
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from main import setup  # noqa: E402
from src.generation.answer import build_context  # noqa: E402
from src.generation.answer import ask  # noqa: E402
from src.retrieval.embedder import get_embedder  # noqa: E402

QUESTIONS = [
    "What is Metformin used for?",
    "What are the common side effects?",
    "What is the recommended dosage?",
]


async def main():
    path = sys.argv[1] if len(sys.argv) > 1 else "data/medications_database.md"
    if not Path(path).exists():
        print(f"الملف غير موجود: {path}")
        return 1

    start = time.perf_counter()
    get_embedder()
    print(f"تحميل نموذج الـ embedding : {time.perf_counter() - start:6.2f}s")

    start = time.perf_counter()
    index = setup(path, reset=True)
    print(f"الفهرسة ({len(index):>3} chunk)      : {time.perf_counter() - start:6.2f}s")
    print("-" * 55)

    totals = []
    for q in QUESTIONS:
        start = time.perf_counter()
        passages, intent, _ = await build_context(index, q)
        retrieval = time.perf_counter() - start

        start = time.perf_counter()
        answer = await ask(index, q)
        total = retrieval + (time.perf_counter() - start)
        totals.append(total)

        print(f"س: {q}  [{intent}]")
        print(f"   استرجاع+rerank: {retrieval:5.2f}s | الإجمالي: {total:5.2f}s | مقاطع: {len(passages)}")
        print(f"   ج: {answer[:120].replace(chr(10), ' ')}...")
        print()

    print("-" * 55)
    print(f"متوسط زمن السؤال: {sum(totals) / len(totals):.2f}s")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
