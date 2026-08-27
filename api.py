import asyncio
import json
import os
from contextlib import asynccontextmanager
from typing import List, Optional

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from config import DATA_DIR
from main import ask_question, ask_question_stream, setup
from src.ingestion.loader import SUPPORTED_EXTENSIONS
from src.retrieval.embedder import get_embedder, load_index, reset_index

_state = {}


@asynccontextmanager
async def lifespan(app: FastAPI):
    # نحمّل نموذج الـ embedding ونفتح الفهرس عند الإقلاع، لا مع أول طلب.
    # load_index يقرأ من Chroma الدائم — الفهرس ينجو من إعادة التشغيل.
    await asyncio.to_thread(get_embedder)
    _state["index"] = await asyncio.to_thread(load_index)
    yield
    _state.clear()


app = FastAPI(title="AdvanceRAG", lifespan=lifespan)

# واجهة ragsy-ui تعمل على أصل مختلف (5173) — بدون هذا المتصفح يحجب كل طلب.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


class AskRequest(BaseModel):
    question: str
    # أسماء المستندات اللي نحصر البحث بيها. غياب الحقل أو قائمة فارغة = كل المستندات.
    sources: Optional[List[str]] = None


def _index():
    index = _state.get("index")
    if index is None or len(index) == 0:
        raise HTTPException(status_code=400, detail="ارفع ملف أول — الفهرس فارغ")
    return index


def _clean_sources(index, requested):
    """يصفّي المصادر المطلوبة على الموجود بالفهرس فعلاً.

    None (أو ما بقي منها شي بعد التصفية) = بحث بكل المستندات — تدهور
    آمن لو الواجهة أرسلت اختياراً قديماً لمستند انحذف.
    """
    if not requested:
        return None
    known = set(index.source_by_id.values())
    picked = [s for s in requested if s in known]
    return picked or None


@app.get("/")
async def health():
    index = _state.get("index")
    return {
        "status": "ok",
        "indexed_chunks": len(index) if index else 0,
        "supported_formats": SUPPORTED_EXTENSIONS,
        # قائمة المستندات المفهرسة — الواجهة تقراها لعرض خيارات حصر البحث
        "documents": (
            [{"source": s, "chunks": n} for s, n in index.source_counts().items()]
            if index else []
        ),
    }


@app.post("/upload")
async def upload(file: UploadFile = File(...), reset: bool = False):
    # basename يمنع path traversal — اسم مثل ../../x كان يكتب خارج مجلد data
    filename = os.path.basename(file.filename or "")
    if not filename:
        raise HTTPException(status_code=400, detail="اسم ملف غير صالح")

    extension = os.path.splitext(filename)[1].lower()
    if extension not in SUPPORTED_EXTENSIONS:
        raise HTTPException(
            status_code=415,
            detail=f"صيغة غير مدعومة: {extension or '(بلا امتداد)'}. "
                   f"المدعوم: {', '.join(SUPPORTED_EXTENSIONS)}",
        )

    os.makedirs(DATA_DIR, exist_ok=True)
    file_path = os.path.join(DATA_DIR, filename)

    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="الملف فارغ")
    with open(file_path, "wb") as f:
        f.write(content)

    try:
        # الاستخراج والفهرسة تشتغل على CPU — نرميها لخيط منفصل حتى ما نحجب event loop
        _state["index"] = await asyncio.to_thread(setup, file_path, reset)
    except (ValueError, ImportError) as exc:
        raise HTTPException(status_code=415, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"فشلت الفهرسة: {exc}")

    return {
        "status": "indexed",
        "file": filename,
        "format": extension,
        "indexed_chunks": len(_state["index"]),
    }


@app.post("/reset")
async def reset():
    """يمسح الفهرس بالكامل. الرفع تراكمي، فهذا الطريق لتنظيف بيانات قديمة."""
    _state["index"] = await asyncio.to_thread(reset_index)
    return {"status": "cleared", "indexed_chunks": 0}


@app.post("/ask")
async def ask_endpoint(body: AskRequest):
    index = _index()
    sources = _clean_sources(index, body.sources)
    try:
        answer = await ask_question(index, body.question, sources)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"فشل استدعاء مزوّد الـ LLM: {exc}")

    return {"question": body.question, "answer": answer}


@app.post("/ask/stream")
async def ask_stream_endpoint(body: AskRequest):
    index = _index()
    sources = _clean_sources(index, body.sources)

    async def events():
        try:
            async for piece in ask_question_stream(index, body.question, sources):
                yield f"data: {json.dumps({'delta': piece}, ensure_ascii=False)}\n\n"
        except Exception as exc:
            yield f"data: {json.dumps({'error': str(exc)}, ensure_ascii=False)}\n\n"
        yield "data: [DONE]\n\n"

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
