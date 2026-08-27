"""يشغّل المتصفح برمجياً، يفتح واجهة ragsy-ui، ويلتقط Screenshot.

    python scripts/screenshot_tester.py                 # http://localhost:5173 → ui_check.png
    python scripts/screenshot_tester.py URL OUT WIDTHxHEIGHT

يحتاج: pip install playwright  &&  python -m playwright install chromium
"""

import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

# الرابط الفعلي لواجهة ragsy-ui (Vite). يُقبل http://localhost:3000 كبديل شائع.
DEFAULT_URL = "http://localhost:5173"
ROOT = Path(__file__).resolve().parents[1]


def capture(url=DEFAULT_URL, out="ui_check.png", width=1440, height=900):
    out_path = (ROOT / out) if not Path(out).is_absolute() else Path(out)

    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": width, "height": height},
                                device_scale_factor=2)
        print(f"→ {url}")
        page.goto(url, wait_until="networkidle", timeout=30_000)

        # ننتظر تركيب React ثم استقرار الحركات (framer-motion) والخطوط
        page.wait_for_selector(".app, #root > *", timeout=15_000)
        page.wait_for_timeout(1200)

        page.screenshot(path=str(out_path), full_page=True)
        browser.close()

    print(f"✓ حُفظت: {out_path}  ({out_path.stat().st_size // 1024} KB)")
    return out_path


if __name__ == "__main__":
    args = sys.argv[1:]
    url = args[0] if len(args) > 0 else DEFAULT_URL
    out = args[1] if len(args) > 1 else "ui_check.png"
    w, h = (args[2].lower().split("x") + ["900"])[:2] if len(args) > 2 else (1440, 900)
    capture(url, out, int(w), int(h))
