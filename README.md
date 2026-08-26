# 💊 Pharma-RAG

An advanced RAG (Retrieval-Augmented Generation) system for pharmaceutical knowledge retrieval.
Embeddings run **locally** (FastEmbed / ONNX — no server, no cost); generation runs through any
**OpenAI-compatible API** (Groq, xAI, Together, OpenRouter, or a local vLLM).

---

## 🧠 How It Works

Three LLM calls per question — the retrieval stage is entirely local.

```
User Question
     │
     ▼
┌──────────────────────────┐
│  Query Expansion  [LLM]  │  → Multi-Query (3 rewrites) + HyDE, in ONE call
└──────────────────────────┘
     │
     ▼
┌──────────────────────────┐
│  Hybrid Search  [local]  │  → FastEmbed batch → ChromaDB + BM25, zero network
│  + RRF                   │  → Reciprocal Rank Fusion over all query variants
└──────────────────────────┘
     │
     ▼
┌──────────────────────────┐
│  Reranking       [LLM]   │  → ALL candidates ranked in ONE call
└──────────────────────────┘
     │
     ▼
┌──────────────────────────┐
│  Answer          [LLM]   │  → Final answer, streamed token-by-token
└──────────────────────────┘
```

---

## ⚙️ Techniques Used

| Technique | What it does | Why it matters |
|-----------|-------------|----------------|
| **Multi-Query** | Rewrites the question 3 ways | Different phrasings retrieve different relevant chunks |
| **HyDE** | Generates a hypothetical answer and searches with it | Searches by answer shape, not just question keywords |
| **Hybrid Search** | Semantic (ChromaDB) + BM25 keyword | Catches meaning-based *and* exact-word matches |
| **RRF** | Merges every ranked list into one | Rewards chunks that surface across multiple queries |
| **LLM Reranking** | Ranks all candidates in a single batched call | Filters noise without paying one call per passage |
| **Streaming** | Server-Sent Events on `/ask/stream` | First token reaches the user immediately |
| **Persistent index** | Chroma `PersistentClient` | The index survives restarts; uploads are additive |
| **Multi-format ingest** | PDF, Word, PowerPoint, Excel, CSV, HTML, JSON, Markdown | One upload endpoint for every document you have |

---

## 📁 Project Structure

```
AdvanceRAG/
│
├── api.py                         ← FastAPI server (/upload, /ask, /ask/stream)
├── main.py                        ← CLI entry point
├── config.py                      ← Settings, all overridable via .env
├── .env.example                   ← Copy to .env and fill in your API key
├── Requirements.txt
│
├── data/                          ← Put your documents here (any supported format)
├── chroma/                        ← Persistent vector store (git-ignored)
│
├── scripts/
│   ├── check_llm.py               ← Verify provider connectivity + list models
│   ├── bench.py                   ← Time indexing and question latency
│   ├── selftest_local.py          ← Chunk/embed/search tests, no LLM needed
│   └── selftest_rerank.py         ← Proves the reranker reorders + falls back
│
└── src/
    ├── llm/
    │   └── client.py              ← Shared OpenAI-compatible client + JSON helpers
    ├── ingestion/
    │   ├── loader.py              ← Multi-format text extraction (15 types)
    │   └── chunker.py             ← Sentence-aware chunking with overlap
    ├── retrieval/
    │   ├── embedder.py            ← FastEmbed + persistent Chroma + BM25
    │   ├── Hy_search.py           ← Batched hybrid search with RRF
    │   └── reranker.py            ← Single-call batched LLM reranking
    └── generation/
        ├── query_expansion.py     ← Multi-Query + HyDE in one call
        └── answer.py              ← Pipeline orchestration + streaming
```

---

## 🚀 Getting Started

### 1. Install dependencies

```bash
pip install -r Requirements.txt
```

### 2. Configure your provider

```bash
cp .env.example .env
```

Then edit `.env` with your endpoint and key:

```ini
LLM_BASE_URL=https://api.groq.com/openai/v1
LLM_API_KEY=gsk_...
CHAT_MODEL=openai/gpt-oss-120b
FAST_MODEL=openai/gpt-oss-20b
LLM_EXTRA_BODY={"reasoning_effort": "low", "reasoning_format": "hidden"}
```

Any OpenAI-compatible endpoint works — only `LLM_BASE_URL` changes:

| Provider | `LLM_BASE_URL` |
|---|---|
| Groq Cloud | `https://api.groq.com/openai/v1` |
| xAI Grok | `https://api.x.ai/v1` |
| Together | `https://api.together.xyz/v1` |
| Local vLLM | `http://localhost:8000/v1` |

Verify the connection and see which models your key can reach:

```bash
python scripts/check_llm.py
```

> **Reasoning models:** if your model emits `<think>` blocks, set `LLM_EXTRA_BODY` to
> suppress them. Reasoning tokens count against `max_tokens`, so a budget that is too
> small returns empty content.

### 3. Add your data

Upload any supported document — text is extracted automatically:

| Category | Extensions |
|---|---|
| Documents | `.pdf` `.docx` `.txt` `.md` `.markdown` `.rst` `.log` |
| Presentations | `.pptx` |
| Spreadsheets | `.xlsx` `.xlsm` `.csv` `.tsv` |
| Web / data | `.html` `.htm` `.json` |

Word tables, Excel sheets, and PowerPoint slides are flattened into readable text,
and PDFs keep `--- Page N ---` markers so the model can cite location.

> **Legacy formats** (`.doc`, `.ppt`, `.xls`) are not supported — re-save them as
> `.docx` / `.pptx` / `.xlsx`. **Scanned PDFs** contain no text layer and need OCR first;
> the API returns a clear error rather than indexing an empty document.

### 4. Run

```bash
python main.py                       # CLI
uvicorn api:app --reload             # API server
```

```bash
# uploads are ADDITIVE — every document stays in the index
curl -X POST -F "file=@report.pdf" http://127.0.0.1:8000/upload
curl -X POST -F "file=@notes.docx" http://127.0.0.1:8000/upload

# replace the index instead of adding to it
curl -X POST -F "file=@report.pdf" "http://127.0.0.1:8000/upload?reset=true"

# clear the index completely
curl -X POST http://127.0.0.1:8000/reset

curl -X POST -H "Content-Type: application/json"      -d '{"question":"What is Metformin used for?"}' http://127.0.0.1:8000/ask
```

### Endpoints

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/` | Health, chunk count, supported formats |
| `POST` | `/upload` | Index a document — `?reset=true` replaces instead of appends |
| `POST` | `/reset` | Clear the whole index |
| `POST` | `/ask` | Ask a question, get the full answer |
| `POST` | `/ask/stream` | Ask a question, stream tokens over SSE |

---

## ⚡ Performance

The pipeline was rebuilt around one principle: **spend network calls only where a
language model is genuinely required.** Everything else runs locally.

| Metric | Before | After |
|---|---|---|
| LLM calls per question | up to 23 | **3** |
| Network calls during retrieval | 5 | **0** (local embeddings) |
| Indexing 40 chunks | 80 operations | **2** |
| Question latency | minutes | **~1.8 s** |

Three changes account for most of it:

1. **No model eviction.** The old pipeline called Ollama with `keep_alive=0` ten times
   per question, dropping an 8B model from memory after every stage so the next stage
   reloaded it from disk. A shared HTTP client with connection pooling replaced it.
2. **Batched reranking.** Scoring candidates one LLM call at a time became a single
   call that ranks the whole pool.
3. **Local embeddings.** FastEmbed runs the embedding model in-process over ONNX, so
   query expansion, hybrid search, and BM25 finish in ~10 ms with no network at all.

A reasoning-model note worth keeping: the old reranker parsed scores with
`float(response)`, which threw on `<think>` output and fell through to `score = 0` for
every passage — reranking silently did nothing while costing 20 calls per question.
The reranker now parses JSON, and falls back to RRF order when the provider fails.

Reproduce the numbers:

```bash
python scripts/bench.py            # end-to-end timing
python scripts/selftest_local.py   # retrieval correctness, no API key needed
python scripts/selftest_rerank.py  # proves reranking reorders and degrades safely
```

---

## 🔧 Configuration

Every value in `config.py` reads from the environment first, so `.env` overrides
without touching code:

```python
CHAT_MODEL       = "openai/gpt-oss-120b"    # final answer
FAST_MODEL       = "openai/gpt-oss-20b"     # expansion + reranking
EMBEDDING_MODEL  = "BAAI/bge-small-en-v1.5" # local, via FastEmbed
CHUNK_MAX_SIZE   = 900                      # characters per chunk
CHUNK_OVERLAP    = 150                      # overlap keeps context intact
SEARCH_TOP_N     = 4                        # hits per query, per search side
CANDIDATE_POOL_N = 12                       # candidates reaching the reranker
RERANK_TOP_N     = 4                        # passages used as context
RRF_K            = 60                       # RRF fusion constant
```

---

## 🛠️ Built With

- [OpenAI Python SDK](https://github.com/openai/openai-python) — provider-agnostic LLM access
- [FastEmbed](https://github.com/qdrant/fastembed) — fast local ONNX embeddings
- [ChromaDB](https://www.trychroma.com) — vector database
- [rank-bm25](https://github.com/dorianbrown/rank_bm25) — BM25 keyword search
- [FastAPI](https://fastapi.tiangolo.com) — API layer with streaming
- [pypdf](https://github.com/py-pdf/pypdf) · [python-docx](https://github.com/python-openxml/python-docx) · [python-pptx](https://github.com/scanny/python-pptx) · [openpyxl](https://openpyxl.readthedocs.io) — document parsing

---

## 👤 Author

Built by **Murtadha** — pharmacy student & AI engineering enthusiast from Iraq.
