# Graph Report - AdvanceRAG  (2026-08-27)

## Corpus Check
- Corpus is ~27,846 words - fits in a single context window. You may not need a graph.

## Summary
- 390 nodes · 637 edges · 24 communities (23 shown, 1 thin omitted)
- Extraction: 91% EXTRACTED · 9% INFERRED · 0% AMBIGUOUS · INFERRED: 56 edges (avg confidence: 0.82)
- Token cost: 116,000 input · 21,220 output

## Community Hubs (Navigation)
- Answer Orchestration & LLM Client
- Frontend App Shell & i18n
- API Endpoints & Index Building
- Document Loading & Arabic PDF
- RAG Design Rationale & Docs
- Frontend Runtime Dependencies
- TypeScript Compiler Config
- Frontend Build & Dev Tooling
- shadcn Registry Config
- Multimodal Chat Input Component
- Index Object & Doc Scoping
- Frontend RAG Hooks (upload/stream)
- UI Screenshot Analysis
- Gradient Tracing Background
- Index State & Persistence
- Playwright Screenshot Tester

## God Nodes (most connected - your core abstractions)
1. `compilerOptions` - 19 edges
2. `useI18n()` - 16 edges
3. `build_context()` - 12 edges
4. `ask()` - 11 edges
5. `load_index()` - 11 edges
6. `Pharma-RAG System` - 11 edges
7. `setup()` - 10 edges
8. `useRAGsy()` - 10 edges
9. `ask_stream()` - 10 edges
10. `chat_json()` - 10 edges

## Surprising Connections (you probably didn't know these)
- `Lazily memoized get_embedder(), warmed at startup` --references--> `get_embedder()`  [INFERRED]
  CLAUDE.md → src/retrieval/embedder.py
- `Intent routing: lookup / overview / unclear` --references--> `expand()`  [INFERRED]
  CLAUDE.md → src/generation/query_expansion.py
- `Per-document scope filter (sources=)` --references--> `multi_hybrid_search()`  [INFERRED]
  CLAUDE.md → src/retrieval/Hy_search.py
- `Overview intent skips HyDE and reranking` --references--> `rerank()`  [INFERRED]
  CLAUDE.md → src/retrieval/reranker.py
- `build_context() shared retrieval for ask / ask_stream` --references--> `build_context()`  [INFERRED]
  CLAUDE.md → src/generation/answer.py

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **RAG query pipeline** — readme_query_expansion, readme_hybrid_search, readme_rrf, readme_llm_reranking, readme_streaming_sse [EXTRACTED 0.90]
- **LLM-call budget flow (4 lookup / 3 overview)** — claude_interpret, claude_intent_routing, readme_query_expansion, claude_overview_no_hyde, claude_build_context [INFERRED 0.75]
- **Arabic / RTL support** — claude_arabic_pdf_pipeline, claude_nfkc_normalization, requirements_pymupdf, claude_rtl_logical_css, claude_i18n_translations [INFERRED 0.80]
- **Document upload and scoping flow** — ui_check_document_dropzone, ui_check_supported_formats_display, ui_check_replace_existing_documents, ui_check_document_scope_list, ui_check_asking_across_all_documents [INFERRED 0.85]
- **Ask-a-question conversation flow** — ui_check_empty_state, ui_check_chat_input, ui_check_ready_status [INFERRED 0.75]

## Communities (24 total, 1 thin omitted)

### Community 0 - "Answer Orchestration & LLM Client"
Cohesion: 0.08
Nodes (42): build_context() shared retrieval for ask / ask_stream, ask_question(), ask_question_stream(), _main(), يقرأ ملفاً، يقطّعه، ويضيفه للفهرس الدائم. يرجّع Index., setup(), main(), قياس زمني للـ pipeline: الفهرسة + الأسئلة. python scripts/bench.py… (+34 more)

### Community 1 - "Frontend App Shell & i18n"
Cohesion: 0.10
Nodes (36): App(), ChatBotApp(), nextId(), useIsMobile(), ChatArea(), ChatInput(), CodeBlock(), markdownComponents (+28 more)

### Community 2 - "API Endpoints & Index Building"
Cohesion: 0.08
Nodes (42): ask_endpoint(), ask_stream_endpoint(), AskRequest, _clean_sources(), health(), _index(), lifespan(), يمسح الفهرس بالكامل. الرفع تراكمي، فهذا الطريق لتنظيف بيانات قديمة. (+34 more)

### Community 3 - "Document Loading & Arabic PDF"
Cohesion: 0.08
Nodes (28): PyMuPDF-first Arabic PDF extraction, All UI text in translations.js; labels prop, NFKC normalization of extracted text, _pdf_tables() strict acceptance gate, RTL via logical CSS properties only, Theme + language stamped on <html> before first paint, HTMLParser, Google Fonts: Plus Jakarta Sans + IBM Plex Sans Arabic (+20 more)

### Community 4 - "RAG Design Rationale & Docs"
Cohesion: 0.10
Nodes (32): @layer base wrapping so resets coexist with Tailwind, config.py reads .env; OpenAI-compatible provider, CORS allows localhost:5173 / 127.0.0.1:5173, Intent routing: lookup / overview / unclear, interpret() clarification + intent, LLM-call budget (4 lookup / 3 overview), Overview intent skips HyDE and reranking, SUPPORTED_EXTENSIONS derived from READERS, served by GET / (+24 more)

### Community 5 - "Frontend Runtime Dependencies"
Cohesion: 0.07
Nodes (27): class-variance-authority, clsx, fast-deep-equal, framer-motion, lucide-react, motion, dependencies, class-variance-authority (+19 more)

### Community 6 - "TypeScript Compiler Config"
Cohesion: 0.08
Nodes (24): compilerOptions, allowJs, checkJs, isolatedModules, jsx, lib, module, moduleDetection (+16 more)

### Community 7 - "Frontend Build & Dev Tooling"
Cohesion: 0.09
Nodes (21): allowScripts, esbuild@0.28.2, devDependencies, @types/react, @types/react-dom, typescript, vite, @vitejs/plugin-react (+13 more)

### Community 8 - "shadcn Registry Config"
Cohesion: 0.11
Nodes (17): aliases, components, hooks, lib, ui, utils, iconLibrary, rsc (+9 more)

### Community 9 - "Multimodal Chat Input Component"
Cohesion: 0.14
Nodes (10): AttachmentsButton, Button, buttonVariants, clsx(), cn(), FORMAT_ICONS, MultimodalInput, PureMultimodalInput() (+2 more)

### Community 10 - "Index Object & Doc Scoping"
Cohesion: 0.17
Nodes (11): Content-hash chunk ids (idempotent re-upload), useRAGsy rebuilds doc list from GET /; empty selected = all, Per-document scope filter (sources=), Index object (collection, bm25, text_by_id, source_by_id), useStream SSE parsing (partial lines, UTF-8, [DONE]), Frontend SSE parsing notes (partial line / UTF-8 / 400 / [DONE]), FastAPI, SSE Token Streaming (+3 more)

### Community 11 - "Frontend RAG Hooks (upload/stream)"
Cohesion: 0.29
Nodes (11): API_BASE, fetchHealth(), loadSelected(), loadStoredFiles(), readError(), resetIndex(), storeFiles(), uploadFile() (+3 more)

### Community 12 - "UI Screenshot Analysis"
Cohesion: 0.24
Nodes (12): Asking Across All Documents Scope Indicator, Chat Bot Assistant UI, Chat Query Input, File Upload Dropzone, Added Documents Checkbox List, Upload And Ask Empty State, Light Theme Green Accent, Backend Ready Status Indicator (+4 more)

### Community 13 - "Gradient Tracing Background"
Cohesion: 0.22
Nodes (9): GradientTracingBackground(), GradientTracingBackgroundProps, Kink, PALETTE, Trace, tracePath(), TRACES, GradientTracing() (+1 more)

### Community 14 - "Index State & Persistence"
Cohesion: 0.67
Nodes (4): Additive uploads; reset clears the index, Lazily memoized get_embedder(), warmed at startup, Module-level _state; Chroma survives restart, Persistent Chroma Index

## Ambiguous Edges - Review These
- `Theme + language stamped on <html> before first paint` → `Frontend README: dark mode only (stale)`  [AMBIGUOUS]
  ragsy-ui/README.md · relation: conceptually_related_to

## Knowledge Gaps
- **84 isolated node(s):** `$schema`, `style`, `rsc`, `tsx`, `config` (+79 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **What is the exact relationship between `Theme + language stamped on <html> before first paint` and `Frontend README: dark mode only (stale)`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._
- **Why does `Pharma-RAG System` connect `RAG Design Rationale & Docs` to `Index Object & Doc Scoping`?**
  _High betweenness centrality (0.029) - this node is a cross-community bridge._
- **Why does `rerank()` connect `Answer Orchestration & LLM Client` to `RAG Design Rationale & Docs`?**
  _High betweenness centrality (0.026) - this node is a cross-community bridge._
- **What connects `$schema`, `style`, `rsc` to the rest of the system?**
  _84 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Answer Orchestration & LLM Client` be split into smaller, more focused modules?**
  _Cohesion score 0.07756813417190776 - nodes in this community are weakly interconnected._
- **Should `Frontend App Shell & i18n` be split into smaller, more focused modules?**
  _Cohesion score 0.0977891156462585 - nodes in this community are weakly interconnected._
- **Should `API Endpoints & Index Building` be split into smaller, more focused modules?**
  _Cohesion score 0.07955596669750231 - nodes in this community are weakly interconnected._