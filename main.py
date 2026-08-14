from src.ingestion.loader import fr_schunks
from src.ingestion.chunker import chunksfile
from src.retrieval.embedder import bulid_index
from src.generation.answer import ask


def setup(file_name):
    text = fr_schunks(file_name)
    chunkes = chunksfile(text)
    collection, bm25 = bulid_index(chunkes)
    return collection, bm25, chunkes


def ask_question(collection, bm25, chunks, question):
    return ask(collection, bm25, chunks, question)


if __name__ == "__main__":
    collection, bm25, chunks = setup("data/medications_database.md")
    answer = ask_question(collection, bm25, chunks, "What is Metformin used for?")
    print(answer)