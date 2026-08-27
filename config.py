# config.py — كل الإعدادات بمكان وحدة
import json
import os

from dotenv import load_dotenv

load_dotenv()


def _int(name, default):
    try:
        return int(os.getenv(name, default))
    except ValueError:
        return default


# --- مزوّد الـ LLM (أي endpoint متوافق مع OpenAI: Groq / xAI / Together / vLLM) ---
LLM_BASE_URL = os.getenv("LLM_BASE_URL", "https://api.groq.com/openai/v1")
LLM_API_KEY = os.getenv("LLM_API_KEY", "")
LLM_TIMEOUT = float(os.getenv("LLM_TIMEOUT", "60"))
LLM_MAX_RETRIES = _int("LLM_MAX_RETRIES", 2)

# CHAT_MODEL للجواب النهائي، FAST_MODEL للتوسيع والـ rerank (أرخص وأسرع)
CHAT_MODEL = os.getenv("CHAT_MODEL", "llama-3.3-70b-versatile")
FAST_MODEL = os.getenv("FAST_MODEL", CHAT_MODEL)

# باراميترات إضافية خاصة بالمزوّد، مثلاً {"reasoning_effort": "none"} لتعطيل وضع التفكير
try:
    LLM_EXTRA_BODY = json.loads(os.getenv("LLM_EXTRA_BODY", "{}"))
except json.JSONDecodeError:
    LLM_EXTRA_BODY = {}

# --- الـ Embeddings: محلية عبر FastEmbed (بدون شبكة، بدون كلفة) ---
EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "BAAI/bge-small-en-v1.5")

# --- التقطيع ---
CHUNK_MAX_SIZE = _int("CHUNK_MAX_SIZE", 900)
CHUNK_OVERLAP = _int("CHUNK_OVERLAP", 150)

# --- الاسترجاع ---
SEARCH_TOP_N = _int("SEARCH_TOP_N", 4)
RRF_K = _int("RRF_K", 60)
CANDIDATE_POOL_N = _int("CANDIDATE_POOL_N", 12)  # المرشحون اللي يوصلون للـ rerank
RERANK_TOP_N = _int("RERANK_TOP_N", 4)
MULTI_QUERY_N = _int("MULTI_QUERY_N", 3)

# أسئلة "شنو هذا الملف / لخّصه" تحتاج سياق أوسع وأكثر تنوعاً من سؤال محدد.
# مضبوطة حتى الطلب النهائي يبقى تحت حد الـ TPM المتقشّف مال Groq المجاني (8000).
OVERVIEW_POOL_N = _int("OVERVIEW_POOL_N", 16)
OVERVIEW_TOP_N = _int("OVERVIEW_TOP_N", 7)

# --- التخزين ---
CHROMA_PATH = os.getenv("CHROMA_PATH", "chroma")
COLLECTION_NAME = os.getenv("COLLECTION_NAME", "pharma")
DATA_DIR = os.getenv("DATA_DIR", "data")
