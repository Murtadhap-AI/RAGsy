import ollama
from config import CHAT_MODEL


def generate_multi_query(question):
    prompt = f"""Generate 3 different versions of this question for document retrieval.
    Return ONLY the 3 questions, one per line, nothing else.
    Question: {question}"""

    response = ollama.chat(
        model=CHAT_MODEL,
        messages=[{"role": "user", "content": prompt}]
    )

    lines = response["message"]["content"].strip().split("\n")
    queries = [line.strip() for line in lines if line.strip()]

    ollama.chat(model=CHAT_MODEL, keep_alive=0)

    return queries[:3]


def generate_answer(question):
    prompt = f"""Write a short medical document passage (2-3 sentences) that would answer this question.
        Write as if from a medical reference book. Return ONLY the passage, nothing else.
        Question: {question}"""

    response = ollama.chat(
        model=CHAT_MODEL,
        messages=[{"role": "user", "content": prompt}]
    )

    ollama.chat(model=CHAT_MODEL, keep_alive=0)

    return response["message"]["content"].strip()