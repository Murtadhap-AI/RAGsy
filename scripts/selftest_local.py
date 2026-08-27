"""يختبر كل المسار المحلي بدون أي استدعاء LLM."""
import sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from src.ingestion.loader import fr_schunks
from src.ingestion.chunker import chunksfile
from src.retrieval.embedder import bulid_index, load_index, get_embedder
from src.retrieval.Hy_search import multi_hybrid_search

t = time.perf_counter()
text = fr_schunks("data/medications_database.md")
chunks = chunksfile(text)
print(f"chunks: {len(chunks)}  (أطول: {max(len(c) for c in chunks)} حرف)")
for i, c in enumerate(chunks[:2]):
    print(f"  [{i}] {c[:90]}...")

t = time.perf_counter(); get_embedder(); print(f"\nتحميل النموذج : {time.perf_counter()-t:.2f}s")
t = time.perf_counter(); index = bulid_index(chunks, source="medications_database.md", reset=True)
print(f"الفهرسة        : {time.perf_counter()-t:.2f}s  → {len(index)} chunk بالفهرس")

queries = ["What is Metformin used for?", "metformin diabetes treatment", "type 2 diabetes oral drug"]
t = time.perf_counter()
res = multi_hybrid_search(queries, index)
print(f"بحث هجين (3 استعلامات): {time.perf_counter()-t:.3f}s → {len(res)} مرشح")
print(f"  أفضل نتيجة: {res[0][:110]}...")
assert "Metformin" in res[0], "المرشح الأول لازم يذكر Metformin"

# حصر النطاق بمستند: مصدر غير موجود → صفر، المصدر الصحيح → نفس النتيجة
scoped_ghost = multi_hybrid_search(queries, index, sources={"ghost.md"})
scoped_ok = multi_hybrid_search(queries, index, sources={"medications_database.md"})
print(f"حصر النطاق: مصدر خاطئ → {len(scoped_ghost)}  |  مصدر صحيح → {len(scoped_ok)}")
assert scoped_ghost == [], "مصدر غير موجود لازم يرجّع صفر مرشحين"
assert scoped_ok and "Metformin" in scoped_ok[0], "الحصر بالمصدر الصحيح لازم يبقى يشتغل"

# اختبار البقاء: نعيد التحميل من القرص كأن السيرفر أُعيد تشغيله
reloaded = load_index()
print(f"\nإعادة التحميل من القرص: {len(reloaded)} chunk  (بقاء الفهرس ✓)")
assert len(reloaded) == len(index)
assert set(reloaded.source_by_id.values()) == {"medications_database.md"}, "source_by_id لازم ينبني من metadata"

r2 = multi_hybrid_search(["side effects of atorvastatin"], reloaded)
print(f"  atorvastatin → {r2[0][:110]}...")
assert "torvastatin" in r2[0]

# idempotency: إعادة فهرسة نفس الملف ما تكرر البيانات
again = bulid_index(chunks, source="medications_database.md")
print(f"\nإعادة فهرسة نفس الملف: {len(again)} chunk (لازم نفس العدد — بلا تكرار)")
assert len(again) == len(index)

print("\n✅ كل الاختبارات المحلية نجحت")
