# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A hybrid RAG system: a Python/FastAPI backend (`api.py` + `src/`) and a React/Vite
frontend (`ragsy-ui/`) that are developed and run as two separate processes.

## Commands

### Backend (repo root)

```bash
pip install -r Requirements.txt
python -m uvicorn api:app --reload      # http://localhost:8000
python main.py                          # CLI path, indexes data/ and asks one question
```

### Frontend (`ragsy-ui/`)

```bash
npm install
npm run dev        # http://localhost:5173
npm run build
npx tsc --noEmit   # type check; the app is mostly .jsx with allowJs
```

If `npm install` reports that `esbuild`'s install script was skipped (npm 11+
gates postinstall scripts), Vite will not run: `npm approve-scripts esbuild`,
then install again.

### Tests

There is no test runner. Verification is four standalone scripts:

```bash
python scripts/selftest_local.py    # retrieval correctness, no API key needed
python scripts/selftest_rerank.py   # proves reranking reorders and degrades safely
python scripts/check_llm.py         # provider connectivity check
python scripts/bench.py             # end-to-end timing
```

`selftest_local.py` is the one to reach for after touching chunking, embedding,
BM25, or fusion — it exercises the whole local path with zero LLM calls.

These scripts print Arabic, so on Windows they die with `UnicodeEncodeError`
under the default cp1252 console. Run them with `PYTHONUTF8=1` set (in
PowerShell: `$env:PYTHONUTF8 = "1"`).

## Backend architecture

### The LLM-call budget (4 for lookup, 3 for overview)

`src/generation/answer.py` is the orchestrator, and its structure is deliberate:
an earlier version made 23 LLM calls per question.

1. `interpret()` — colloquial/vague question → `(clarified, intent)` in **one**
   call (CHAT_MODEL). `intent` is `lookup` / `overview` / `unclear`.
2. `expand()` — query expansion in **one** call; HyDE is emitted **only** for
   `lookup` (for `overview` a hypothetical passage just invents a fake document
   and poisons retrieval)
3. `multi_hybrid_search()` — **entirely local, zero network**. `overview` widens
   the pool to `OVERVIEW_POOL_N`.
4. `rerank()` — **one** call, `lookup` only. `overview` skips it and takes the
   top `OVERVIEW_TOP_N` straight off the RRF fusion (coverage matters more than
   precise order for a summary).
5. final answer — one call, streaming or not; the system prompt switches on
   `intent` (`_SYSTEM_LOOKUP` / `_SYSTEM_OVERVIEW` / `_SYSTEM_UNCLEAR`).

`build_context()` returns `(passages, intent, clarified)` and is shared by
`ask()` and `ask_stream()`, so retrieval changes apply to both paths. The count
was 3 until per-phrasing robustness needed `interpret()`; do not add another
per-query or per-candidate call without the same kind of reason.

**Token budget matters here.** Groq's free tier caps gpt-oss-120b at ~8000
tokens/minute, and a fat `overview` prompt blew it (raw `413` in the UI). So
`answer.py` clips every passage before the final prompt (`_CLIP_OVERVIEW` /
`_CLIP_LOOKUP`), caps `_ANSWER_MAX_TOKENS`, and `OVERVIEW_TOP_N` / `reranker`'s
`_MAX_PASSAGE_CHARS` are tuned to fit. `ask()`/`ask_stream()` also catch the
rate-limit error (`_is_rate_limit`) and return `_RATE_LIMITED` instead of the
provider's raw string; the frontend's `messages.js` has a matching `RATE_LIMIT`
branch as a backstop.

### Retrieval

`src/retrieval/Hy_search.py` fuses two ranked lists with Reciprocal Rank Fusion:

- **semantic** — all expanded queries embedded in one batch, then a *single*
  Chroma query for all of them (not a loop)
- **keyword** — BM25 in pure Python

Embeddings are local via FastEmbed (`BAAI/bge-small-en-v1.5`), so indexing and
search cost nothing and need no network.

PDF text goes through PyMuPDF (`fitz`), not pypdf — pypdf reads Arabic glyphs in
visual order and returns scrambled text (`ﺘﻐﻞـواﺷ ﺎرـﺻ …`). pypdf stays as the
fallback in `_read_pdf_pypdf`. Every extracted text is then `NFKC`-normalised in
`fr_schunks` so Arabic presentation forms collapse to base letters and match
what a user types. `_pdf_tables()` appends `find_tables()` output per page, but
behind a strict gate (≥2 rows, >60% cells filled, ≥4 distinct values) because
`find_tables()` reads slide layouts as tables and floods the index with empty
`Col1|Col2` junk otherwise. If you touch `loader.py`, re-index existing PDFs —
old garbled chunks do not get replaced on their own. A PDF built from a
subsetted font with a broken `ToUnicode` map (some Canva/Docs exports) extracts
as garbage codepoints and is unrecoverable without OCR — not a bug to chase.

`multi_hybrid_search(..., sources=...)` scopes a question to a subset of
documents. The filter is applied on **both** sides — a Chroma `where` on the
semantic query and a position filter on BM25 — so an unselected document cannot
leak a candidate into the rerank. `sources=None` searches everything. The scope
threads through `build_context` → `ask`/`ask_stream`, and `api.py` takes it as
`AskRequest.sources` (unknown names are dropped; nothing left ⇒ search all).

### The Index object

`src/retrieval/embedder.py` defines `Index` (collection, bm25, ids, chunks,
`text_by_id`, `source_by_id`). The `text_by_id` map exists specifically to avoid
depending on list position matching a `chunk_{i}` id — don't reintroduce
positional lookup. `source_by_id` (built from Chroma metadata at load) backs
per-document scoping and the `GET /` `documents` list; `Index.source_counts()`
aggregates it.

Chunk ids are `f"{source}::{sha1(text)[:16]}"`, which makes re-uploading the
same document idempotent.

`get_embedder()` is lazily memoized because model load costs seconds; `api.py`
warms it in the lifespan handler so the first request is not the one that pays.

### State and persistence

Chroma is persistent (`chroma/`), so **the index survives restarts**. `api.py`
holds the live `Index` in a module-level `_state` dict, loaded once at startup.

Uploads are **additive** — each document is added to the existing index.
`?reset=true` on upload, or `POST /reset`, is the only way to clear it.

Indexing and extraction are CPU-bound, so `api.py` pushes them through
`asyncio.to_thread` to avoid blocking the event loop.

### Supported formats

`SUPPORTED_EXTENSIONS` in `src/ingestion/loader.py` is derived from the
`READERS` table and is **wider than the headline five** (also `.csv`, `.txt`,
`.json`, `.html`, `.htm`, `.log`, `.rst`, `.tsv`, `.xlsm`, `.markdown`). It is
served by `GET /` and the frontend reads it from there — never hardcode a
format list on either side.

## Frontend architecture (`ragsy-ui/`)

See `ragsy-ui/README.md` for its own structure notes. The parts that span
files:

### Two stylesheets, and why the layering matters

The app is hand-written CSS driven by tokens in `src/index.css`. Tailwind
(`src/tailwind.css`) exists **only** to support components pulled from the
shadcn / 21st.dev registry.

Because everything Tailwind emits lives in a cascade layer, the app's own base
element resets are wrapped in `@layer base`. Left unlayered they outrank every
Tailwind utility, and a bare `button { border: none }` silently strips registry
components of their styling.

### Theming and language

Both are stamped on `<html>` by an inline script in `index.html` **before first
paint** — otherwise a light-theme user sees a dark flash and an Arabic user sees
the layout snap from LTR to RTL when React mounts. `useTheme` / `LanguageProvider`
read that stamp back rather than recomputing it.

RTL works purely through `dir="rtl"` plus logical CSS properties
(`inset-inline-*`, `border-inline-*`, Tailwind `start-*`/`end-*`). There is no
RTL stylesheet — adding a physical `left`/`right` breaks Arabic silently.

All user-visible text lives in `src/i18n/translations.js`. The registry
component in `components/ui/` takes its strings via a `labels` prop so it
carries no hardcoded English.

### Document list and scope

`useRAGsy` rebuilds the document list from `GET /` `documents` on every health
poll — that is authoritative because the Chroma index outlives a reload
(localStorage is only a first-paint cache). Scope selection lives here too: an
**empty `selected` set means "all documents"** (the default), and a non-empty
set is always a strict subset — toggling the last one off, or every one on,
collapses back to "all". `App` passes `rag.activeSources` (null when "all") as
the third arg to `useStream`'s `start`; the sidebar renders a checkbox per file.

### Streaming

`src/hooks/useStream.js` reads the SSE body of `POST /ask/stream`. Two details
a naive reader gets wrong, both of which bite in practice:

- a network chunk can end mid-line → the trailing partial line is buffered
- a chunk can end mid-UTF-8-sequence → decoded with `{ stream: true }`
  (very visible with Arabic answers)

`/ask/stream` returns a plain `400` *before* the stream opens when the index is
empty, so `response.ok` is checked first. A body that ends without a `[DONE]`
frame is treated as a truncated answer and marked, not shown as complete.

### Messages shown to users

Backend errors are written for whoever runs the server (HTTP status lines,
indexing tracebacks, Arabic operator strings in `api.py`). `src/lib/messages.js`
maps them to a translation key and keeps the technical detail in the console.
Nothing developer-facing — chunk counts, "indexed", `uvicorn api:app` — belongs
in the interface.

## Configuration

All settings live in `config.py`, read from `.env` (see `.env.example`). The LLM
provider is any OpenAI-compatible endpoint (Groq by default; xAI, Together, and
vLLM work by changing `LLM_BASE_URL`).

`CHAT_MODEL` answers; `FAST_MODEL` handles expansion and reranking and should
stay the cheaper model. `LLM_EXTRA_BODY` passes provider-specific parameters as
JSON — e.g. `{"reasoning_effort": "none"}` to disable thinking mode.

CORS in `api.py` allows `localhost:5173` / `127.0.0.1:5173`; serving the UI from
another origin means adding it there.

## Language in this codebase

Backend comments and docstrings are in Arabic, and several `api.py` error
strings are Arabic. Match the surrounding language when editing a file rather
than converting it.
## Workflow & Debugging Rules

When analyzing a problem, bug, or feature request, you must follow this targeted approach:

* **Deduce First:** Rely on your existing understanding of this hybrid architecture (Backend/Frontend, RAG pipelines, API routing) to conceptually isolate the problem. 
* **Target Specific Files:** Identify the exact file(s) responsible for that specific logic (e.g., routing in `api.py`, frontend streaming in `useStream.js`, chunking in `embedder.py`). Read and edit *only* those specific files.
* **No Blind Scanning:** Do not perform global repository scans or read all files indiscriminately when given a specific issue. Assume you already know the project's logic and structure.
* **Explicit Full Scans:** Only read multiple unconnected files or sweep the entire codebase if the user explicitly instructs you to "find all problems," "scan the whole project," or perform a global review.