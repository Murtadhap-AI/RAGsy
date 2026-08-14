import ollama
import chromadb
import re
from rank_bm25 import BM25Okapi


# -------------------------------------------------
# القراءة: تقرأ الملف وترجع النص كاملاً
# -------------------------------------------------
def fr_schunks(filename):
    with open(filename, "r", encoding="utf-8") as f:
        return f.read()


# -------------------------------------------------
# استخراج الميتاداتا: تستخرج category واسم الدواء من النص
# -------------------------------------------------
def extract_metadata(text):
    lines = text.strip().split("\n")

    category = "unknown"
    drug_name = "unknown"

    # دور على الـ category
    for line in lines:
        match = re.search(r"category:\s*(.+)", line)
        if match:
            category = match.group(1).strip()
            break

    # دور على اسم الدواء (أول سطر مو فاضي ومو category)
    for line in lines:
        line = line.strip()
        if line and not line.startswith("category"):
            drug_name = line.split()[0]
            break

    return {"category": category, "drug_name": drug_name}  # ✅ بره كل الـ loops


# -------------------------------------------------
# التقطيع: تقطع النص الطويل إلى قطع صغيرة (chunks)
# -------------------------------------------------
def chunksfile(text):
    sentences = re.split(r'(?<=[,.!?])\s+', text.strip())
    sentences = [s for s in sentences if s.strip()]

    chunks = []
    current = ""
    max_size = 300

    for sentence in sentences:
        if len(sentence) + len(current) <= max_size:
            current += sentence + " "
        else:
            if current:
                chunks.append(current.strip())
            current = sentence + " "

    if current:
        chunks.append(current.strip())

    return chunks


# -------------------------------------------------
# بناء الـ Index: يحول الـ chunks إلى embeddings ويخزنها
# -------------------------------------------------
def bulid_index(chunks):
    client = chromadb.Client()

    try:
        client.delete_collection("pharma")
    except Exception:
        pass

    collection = client.create_collection("pharma")

    for i, chunk in enumerate(chunks):
        response = ollama.embeddings(
            model="nomic-embed-text",
            prompt=chunk
        )

        collection.add(
            ids=[f"chunk_{i}"],
            embeddings=[response["embedding"]],
            documents=[chunk]
        )

    # بناء BM25 للبحث بالكلمات المفتاحية
    tokenized = [chunk.lower().split() for chunk in chunks]
    bm25 = BM25Okapi(tokenized)

    # تحرير الموديل من الذاكرة
    ollama.embeddings(model="nomic-embed-text", keep_alive=0)

    return collection, bm25


# -------------------------------------------------
# توليد أسئلة متعددة: يولد 3 أسئلة مختلفة من السؤال الأصلي
# -------------------------------------------------
def generate_multi_query(question):
    prompt = f"""Generate 3 different versions of this question for document retrieval.
    Return ONLY the 3 questions, one per line, nothing else.
    Question: {question}"""

    response = ollama.chat(
        model="qwen3:8b",
        messages=[{"role": "user", "content": prompt}]
    )

    lines = response["message"]["content"].strip().split("\n")
    queries = [line.strip() for line in lines if line.strip()]

    ollama.chat(model="qwen3:8b", keep_alive=0)

    return queries[:3]


# -------------------------------------------------
# HyDE: يولد إجابة افتراضية لتوسيع نطاق البحث
# -------------------------------------------------
def generate_answer(question):
    prompt = f"""Write a short medical document passage (2-3 sentences) that would answer this question.
        Write as if from a medical reference book. Return ONLY the passage, nothing else.
        Question: {question}"""

    response = ollama.chat(
        model="qwen3:8b",
        messages=[{"role": "user", "content": prompt}]
    )

    ollama.chat(model="qwen3:8b", keep_alive=0)

    return response["message"]["content"].strip()


# -------------------------------------------------
# RRF: يدمج نتائج البحثين ويرتبهم بذكاء
# -------------------------------------------------
def reciprocal_rank_fusion(semantic_result, keyword_result, k=60):
    scores = {}

    for rank, doc in enumerate(semantic_result):
        scores[doc] = scores.get(doc, 0) + 1 / (1 + rank + k)

    for rank, doc in enumerate(keyword_result):
        scores[doc] = scores.get(doc, 0) + 1 / (1 + rank + k)

    sorted_docs = sorted(scores.items(), key=lambda x: x[1], reverse=True)
    return [doc for doc, score in sorted_docs]


# -------------------------------------------------
# Hybrid Search: يجمع البحث الدلالي + البحث بالكلمات
# -------------------------------------------------
def hybrid_search(question, bm25, chunks, collection, n=4):
    # البحث الدلالي (Semantic)
    q_embedding = ollama.embeddings(
        model="nomic-embed-text",
        prompt=question
    )["embedding"]

    semantic_result = collection.query(
        query_embeddings=[q_embedding],
        n_results=n * 2
    )
    semantic_ids = semantic_result['ids'][0]

    # البحث بالكلمات المفتاحية (BM25)
    tokens = question.lower().split()
    scores = bm25.get_scores(tokens)

    top_indices = sorted(
        range(len(scores)),
        key=lambda i: scores[i],
        reverse=True
    )[:n * 2]

    keyword_ids = [f"chunk_{idx}" for idx in top_indices]

    # دمج النتائج بـ RRF
    fused = reciprocal_rank_fusion(semantic_ids, keyword_ids)
    top_ids = fused[:n]

    ollama.embeddings(model="nomic-embed-text", keep_alive=0)

    return [chunks[int(i.split("_")[1])] for i in top_ids]


# -------------------------------------------------
# Reranking: يعطي كل نتيجة درجة ويرتب من الأفضل للأسوأ
# -------------------------------------------------
def rerank(question, candidates, top_n=4):
    scored = []

    for doc in candidates:
        prompt = f"""On a scale of 0 to 10, how well does this passage answer the question?
        Return ONLY a number, nothing else.
        
        Question: {question}
        Passage: {doc}"""

        response = ollama.chat(
            model="qwen3:8b",
            messages=[{"role": "user", "content": prompt}]
        )

        try:
            score = float(response["message"]["content"].strip())
        except Exception:
            score = 0.0

        scored.append((doc, score))   # ✅ tuple صحيح

    scored.sort(key=lambda x: x[1], reverse=True)   # ✅ بره الـ loop

    ollama.chat(model="qwen3:8b", keep_alive=0)

    return [doc for doc, score in scored[:top_n]]


# -------------------------------------------------
# ask: الدالة الرئيسية — تجمع كل شي وترجع الإجابة
# -------------------------------------------------
def ask(collection, bm25, chunks, question):
    # توليد أسئلة متعددة + إضافة السؤال الأصلي
    multi_query = generate_multi_query(question)
    all_queries = [question] + multi_query

    # إضافة الإجابة الافتراضية (HyDE) للبحث
    hy_doc = generate_answer(question)
    all_queries.append(hy_doc)

    all_results = []

    # البحث بكل سؤال
    for query in all_queries:
        result = hybrid_search(query, bm25, chunks, collection)
        all_results.extend(result)

    # إزالة التكرار مع الحفاظ على الترتيب
    unique_results = list(dict.fromkeys(all_results))

    # إعادة الترتيب بالـ reranker
    reranked_result = rerank(question, unique_results, top_n=4)

    # بناء الـ context وإرساله للـ LLM
    context = "\n\n".join(reranked_result)

    response = ollama.chat(
        model="qwen3:8b",
        messages=[
            {
                "role": "user",
                "content": (
                    f"Based on the following context, please answer the question strictly in English.\n\n"
                    f"Context:\n{context}\n\n"
                    f"Question: {question}"
                )
            }
        ]
    )

    ollama.chat(model="qwen3:8b", keep_alive=0)

    return response["message"]["content"]


# =========================================================
# Setup & Entry Points
# =========================================================
def setup(file_name):
    text = fr_schunks(file_name)
    chunks = chunksfile(text)
    collection, bm25 = bulid_index(chunks)
    return collection, bm25, chunks


def ask_question(collection, bm25, chunks, question):
    return ask(collection, bm25, chunks, question)


# =========================================================
if __name__ == "__main__":
    collection, bm25, chunks = setup("medications_database (111).md")
    answer = ask_question(collection, bm25, chunks, "What is Metformin used for?")
    print(answer)