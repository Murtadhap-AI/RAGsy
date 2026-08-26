"""فحص سريع للاتصال بمزوّد الـ LLM قبل تشغيل النظام.

    python scripts/check_llm.py
"""

import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from config import CHAT_MODEL, FAST_MODEL, LLM_BASE_URL, LLM_API_KEY  # noqa: E402
from src.llm.client import client  # noqa: E402


def main():
    print(f"base_url   : {LLM_BASE_URL}")
    print(f"api_key    : {'✓ موجود' if LLM_API_KEY else '✗ مفقود — املأ .env'}")
    print(f"chat_model : {CHAT_MODEL}")
    print(f"fast_model : {FAST_MODEL}")
    print("-" * 50)

    if not LLM_API_KEY:
        return 1

    try:
        models = sorted(m.id for m in client.models.list().data)
        print(f"النماذج المتاحة ({len(models)}):")
        for m in models:
            print(f"  - {m}")
    except Exception as exc:
        print(f"تعذّر جلب قائمة النماذج: {exc}")

    print("-" * 50)
    for label, model in (("CHAT_MODEL", CHAT_MODEL), ("FAST_MODEL", FAST_MODEL)):
        start = time.perf_counter()
        try:
            resp = client.chat.completions.create(
                model=model,
                messages=[{"role": "user", "content": "Reply with the single word: ok"}],
                max_tokens=64,
                temperature=0,
            )
            took = time.perf_counter() - start
            print(f"{label} ({model}): ✓ {took:.2f}s → {resp.choices[0].message.content!r}")
        except Exception as exc:
            print(f"{label} ({model}): ✗ {exc}")
            return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
