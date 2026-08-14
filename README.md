# 💊 Pharma-RAG


A fully local, advanced RAG (Retrieval-Augmented Generation) system built for pharmaceutical knowledge retrieval. No API keys. No cloud. Everything runs on your machine.

---

## 🧠 How It Works

A single question goes through a multi-stage pipeline before an answer is generated:

```
User Question
     │
     ▼
┌─────────────────────┐
│   Query Expansion   │  → Multi-Query (3 versions) + HyDE (hypothetical answer)
└─────────────────────┘
     │
     ▼
┌─────────────────────┐
│   Hybrid Search     │  → Semantic Search (ChromaDB) + Keyword Search (BM25)
└─────────────────────┘
     │
     ▼
┌─────────────────────┐
│       RRF           │  → Reciprocal Rank Fusion merges both results
└─────────────────────┘
     │
     ▼
┌─────────────────────┐
│     Reranking       │  → LLM scores each candidate (0–10)
└─────────────────────┘
     │
     ▼
┌─────────────────────┐
│  Answer Generation  │  → Final answer from top-ranked context
└─────────────────────┘
```

---

## ⚙️ Techniques Used

| Technique | What it does | Why it matters |
|-----------|-------------|----------------|
| **Multi-Query** | Generates 3 versions of the question | Different phrasings retrieve different relevant chunks |
| **HyDE** | Generates a hypothetical answer and searches with it | Searches by answer shape, not just question keywords |
| **Hybrid Search** | Combines semantic + BM25 keyword search | Catches both meaning-based and exact-word matches |
| **RRF** | Merges two ranked lists into one | Rewards chunks that appear in both searches |
| **LLM Reranking** | Scores each candidate from 0–10 | Filters noise and keeps only the most relevant chunks |

---

## 📁 Project Structure

```
pharma-rag/
│
├── main.py                        ← Entry point
├── config.py                      ← All settings in one place
├── requirements.txt
├── .gitignore
│
├── data/                          ← Put your .md database here
│
└── src/
    ├── ingestion/
    │   ├── loader.py              ← Reads the file from disk
    │   └── chunker.py            ← Splits text into chunks
    │
    ├── retrieval/
    │   ├── embedder.py           ← Builds ChromaDB + BM25 index
    │   ├── hybrid_search.py      ← Semantic + keyword search with RRF
    │   └── reranker.py           ← LLM-based reranking
    │
    └── generation/
        ├── query_expansion.py    ← Multi-Query + HyDE
        └── answer.py             ← Final answer generation
```

---

## 🚀 Getting Started

### 1. Clone the repo

```bash
git clone https://github.com/your-username/pharma-rag.git
cd pharma-rag
```

### 2. Install dependencies

```bash
pip install -r requirements.txt
```

### 3. Pull the required models

```bash
ollama pull qwen3:8b
ollama pull nomic-embed-text
```

### 4. Add your data

Place your `.md` medications database inside the `data/` folder:

```
data/
└── medications_database.md
```

### 5. Run

```bash
python main.py
```

---

## 🔧 Configuration

All settings are in `config.py` — change models or search parameters without touching the code:

```python
CHAT_MODEL      = "qwen3:8b"         # LLM for generation and reranking
EMBEDDING_MODEL = "nomic-embed-text"  # Embedding model
CHUNK_MAX_SIZE  = 300                 # Max characters per chunk
SEARCH_TOP_N    = 4                   # Results before reranking
RERANK_TOP_N    = 4                   # Results after reranking
RRF_K           = 60                  # RRF fusion constant
```

---

## 🛠️ Built With

- [Ollama](https://ollama.com) — Run LLMs locally
- [ChromaDB](https://www.trychroma.com) — Vector database
- [rank-bm25](https://github.com/dorianbrown/rank_bm25) — BM25 keyword search

---

## 👤 Author

Built by **Murtadha** — pharmacy student & AI engineering enthusiast from Iraq.