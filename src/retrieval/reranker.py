import ollama
from config import CHAT_MODEL, RERANK_TOP_N


def rerank(question, candidates, top_n=RERANK_TOP_N):
    scored = []

    for i in candidates:
        prompt = f"""On a scale of 0 to 10, how well does this passage answer the question?
        Return ONLY a number, nothing else.
        
        Question: {question}
        Passage: {i}"""

        response = ollama.chat(
            model=CHAT_MODEL,
            messages=[{
                "role": "user",
                "content": prompt
            }]
        )

        try:
            score = float(response["message"]["content"].strip())
        except:
            score = 0

        scored.append((i, score))  # ✅ بق 1 مصلح — tuple صحيح

    scored.sort(key=lambda x: x[1], reverse=True)  # ✅ بق 2 مصلح — بره الـ loop

    ollama.chat(model=CHAT_MODEL, keep_alive=0)

    return [doc for doc, score in scored[:top_n]]