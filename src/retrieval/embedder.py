import ollama
import chromadb
from rank_bm25 import BM25Okapi
from config import EMBEDDING_MODEL, COLLECTION_NAME


def bulid_index(chunks):
    client = chromadb.Client()

    try:
        client.delete_collection(COLLECTION_NAME)
    except:
        pass

    collection = client.create_collection(COLLECTION_NAME)

    for i, ch in enumerate(chunks):
        response = ollama.embeddings(
            model=EMBEDDING_MODEL,
            prompt=ch
        )

        collection.add(
            ids=[f"chunk_{i}"],
            embeddings=[response["embedding"]],
            documents=[ch]
        )

    tokenized = [chunk.lower().split() for chunk in chunks]
    bm25 = BM25Okapi(tokenized)

    ollama.embeddings(model=EMBEDDING_MODEL, keep_alive=0)

    return collection, bm25