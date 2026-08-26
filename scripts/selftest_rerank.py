import asyncio, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from src.retrieval.reranker import rerank

# المقطع الصحيح موضوع بالمرتبة الأخيرة عمداً
cands = [
    "Amoxicillin is a penicillin-class antibiotic for respiratory and ear infections.",
    "Omeprazole is a proton pump inhibitor for reflux disease, dosed 20 mg daily.",
    "Atorvastatin lowers LDL cholesterol; side effects include muscle aches.",
    "Metformin decreases hepatic glucose production and is dosed up to 2000 mg daily.",
    "Lisinopril is an ACE inhibitor. A persistent dry cough occurs in ten percent of patients and it is contraindicated in pregnancy.",
]
q = "Which drug causes a dry cough and must be avoided in pregnancy?"

async def main():
    top = await rerank(q, cands, top_n=3)
    print("قبل (ترتيب RRF الوهمي):")
    for i, c in enumerate(cands): print(f"  {i}. {c[:65]}...")
    print("\nبعد rerank:")
    for i, c in enumerate(top): print(f"  {i}. {c[:65]}...")
    ok = "Lisinopril" in top[0]
    print(f"\n{'✅ الـ reranker رفع المقطع الصحيح من المرتبة 5 إلى 1' if ok else '❌ فشل'}")
    assert ok

    # اختبار التراجع الآمن عند فشل الاستدعاء
    import src.retrieval.reranker as R
    orig = R.chat_json
    async def boom(*a, **k): raise RuntimeError("provider down")
    R.chat_json = boom
    fb = await rerank(q, cands, top_n=3)
    R.chat_json = orig
    print(f"عند فشل المزوّد → تراجَع لترتيب RRF: {'✅' if fb == cands[:3] else '❌'} ({len(fb)} مقاطع)")
    assert fb == cands[:3]

asyncio.run(main())
