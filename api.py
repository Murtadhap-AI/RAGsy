import asyncio
import json
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, File, HTTPException, UploadFile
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


class AskRequest(BaseModel):
    question: str


def _index():
    index = _state.get("index")
    if index is None or len(index) == 0:
        raise HTTPException(status_code=400, detail="ارفع ملف أول — الفهرس فارغ")
    return index


@app.get("/")
async def health():
    index = _state.get("index")
    return {
        "status": "ok",
        "indexed_chunks": len(index) if index else 0,
        "supported_formats": SUPPORTED_EXTENSIONS,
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
    try:
        answer = await ask_question(index, body.question)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"فشل استدعاء مزوّد الـ LLM: {exc}")

    return {"question": body.question, "answer": answer}


@app.post("/ask/stream")
async def ask_stream_endpoint(body: AskRequest):
    index = _index()

    async def events():
        try:
            async for piece in ask_question_stream(index, body.question):
                yield f"data: {json.dumps({'delta': piece}, ensure_ascii=False)}\n\n"
        except Exception as exc:
            yield f"data: {json.dumps({'error': str(exc)}, ensure_ascii=False)}\n\n"
        yield "data: [DONE]\n\n"

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
