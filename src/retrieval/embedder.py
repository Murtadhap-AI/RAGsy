"""الفهرسة: FastEmbed محلي (ONNX/CPU) + Chroma دائم + BM25.

فروق جوهرية عن النسخة القديمة:
  * نموذج الـ embedding يتحمّل مرة وحدة (singleton) بدل استدعاء HTTP لكل chunk.
  * كل الـ chunks تنعمل embedding بدفعة واحدة، و `add` واحد بدل واحد لكل chunk.
  * PersistentClient بدل الـ client المؤقت — الفهرس يبقى بعد إعادة التشغيل.
"""

import hashlib
import re
from dataclasses import dataclass, field
from typing import Any

import chromadb
from rank_bm25 import BM25Okapi

from config import CHROMA_PATH, COLLECTION_NAME, EMBEDDING_MODEL

_TOKEN_RE = re.compile(r"\w+", re.UNICODE)

_embedder = None
_client = None


def tokenize(text):
    return _TOKEN_RE.findall(text.lower())


def get_embedder():
    """تحميل كسول ومرة وحدة — تحميل النموذج يكلف ثواني، ما نريده مع كل طلب."""
    global _embedder
    if _embedder is None:
        from fastembed import TextEmbedding

        _embedder = TextEmbedding(model_name=EMBEDDING_MODEL)
    return _embedder


def embed_texts(texts):
    """embedding بدفعة واحدة لكل النصوص. محلي بالكامل — صفر استدعاءات شبكة."""
    if not texts:
        return []
    return [vec.tolist() for vec in get_embedder().embed(list(texts))]


def get_client():
    global _client
    if _client is None:
        _client = chromadb.PersistentClient(path=CHROMA_PATH)
    return _client


def _get_collection():
    try:
        return get_client().get_or_create_collection(
            COLLECTION_NAME, embedding_function=None
        )
    except TypeError:
        return get_client().get_or_create_collection(COLLECTION_NAME)


@dataclass
class Index:
    """كل ما يحتاجه الاسترجاع بمكان واحد، مع خريطة id→نص تكسر الاعتماد
    الهش القديم على تطابق ترتيب `chunk_{i}` مع مواقع القائمة.

    `source_by_id` تربط كل مقطع بالمستند اللي طلع منه — تخدم حصر البحث
    بمستند محدد وعرض قائمة المستندات بالواجهة."""

    collection: Any
    bm25: Any
    ids: list = field(default_factory=list)
    chunks: list = field(default_factory=list)
    text_by_id: dict = field(default_factory=dict)
    source_by_id: dict = field(default_factory=dict)

    def __len__(self):
        return len(self.chunks)

    def source_counts(self):
        """مصدر → عدد مقاطعه بالفهرس، بترتيب الاسم."""
        counts = {}
        for cid in self.ids:
            src = self.source_by_id.get(cid, "?")
            counts[src] = counts.get(src, 0) + 1
        return dict(sorted(counts.items()))


def _chunk_id(source, text):
    digest = hashlib.sha1(text.encode("utf-8")).hexdigest()[:16]
    return f"{source}::{digest}"


def bulid_index(chunks, source="doc", reset=False):
    """يضيف الـ chunks للمجموعة الدائمة ويرجّع فهرساً محدّثاً.

    reset=True يمسح كل شي ويعيد البناء من الصفر (السلوك القديم).
    الافتراضي إضافي — رفع ملف جديد ما يمسح الملفات السابقة.
    """
    if reset:
        try:
            get_client().delete_collection(COLLECTION_NAME)
        except Exception:
            pass

    collection = _get_collection()

    if chunks:
        # ids مبنية على hash المحتوى: upsert نفس الملف مرتين ما يكرر البيانات
        ids, texts, seen = [], [], set()
        for ch in chunks:
            cid = _chunk_id(source, ch)
            if cid in seen:
                continue
            seen.add(cid)
            ids.append(cid)
            texts.append(ch)

        embeddings = embed_texts(texts)

        batch = 1000  # Chroma يحدد سقفاً لحجم الدفعة
        for i in range(0, len(ids), batch):
            collection.upsert(
                ids=ids[i : i + batch],
                embeddings=embeddings[i : i + batch],
                documents=texts[i : i + batch],
                metadatas=[{"source": source}] * len(ids[i : i + batch]),
            )

    return load_index(collection)


def load_index(collection=None):
    """يبني الفهرس من محتوى Chroma الموجود — يُستدعى عند إقلاع السيرفر
    حتى ما نفقد الفهرس بإعادة التشغيل."""
    collection = collection or _get_collection()

    stored = collection.get(include=["documents", "metadatas"])
    ids = stored.get("ids") or []
    docs = stored.get("documents") or []
    metas = stored.get("metadatas") or []

    # نحاذي الأطوال يدوياً — بيانات قديمة ممكن تكون بلا metadata أصلاً
    rows = []
    for pos, cid in enumerate(ids):
        text = docs[pos] if pos < len(docs) else None
        if not text:
            continue
        meta = metas[pos] if pos < len(metas) else None
        source = (meta or {}).get("source") or "?"
        rows.append((cid, text, source))

    ids = [cid for cid, _, _ in rows]
    docs = [text for _, text, _ in rows]

    bm25 = BM25Okapi([tokenize(d) for d in docs]) if docs else None

    return Index(
        collection=collection,
        bm25=bm25,
        ids=ids,
        chunks=docs,
        text_by_id={cid: text for cid, text, _ in rows},
        source_by_id={cid: source for cid, _, source in rows},
    )


def reset_index():
    """يمسح المجموعة بالكامل ويرجّع فهرساً فارغاً.

    ضروري لأن الرفع صار تراكمياً: بدون هذا تبقى مستندات قديمة بالفهرس
    وتتسرب لنتائج البحث.
    """
    try:
        get_client().delete_collection(COLLECTION_NAME)
    except Exception:
        pass
    return load_index()
