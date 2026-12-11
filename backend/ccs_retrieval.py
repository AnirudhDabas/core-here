"""Two-stage retrieval over a closed collection of CCS excerpts."""
from functools import lru_cache
from hashlib import sha256
import json
from math import hypot
from pathlib import Path
from urllib.parse import urlparse

from backend.schemas import EvidenceResponse, Passage
from extraction.config import get_client

SOURCES = {
    "stemi": ("2019 CCS/CAIC STEMI focused update", "https://caic-acci.org/wp-content/uploads/2020/03/2019-STEMI-Guidelines.pdf"),
    "classification": ("CCS classification of acute MI", "https://ccs.ca/ccs-classification-of-acute-myocardial-infarction/"),
    "apt": ("2023 CCS/CAIC antiplatelet focused update", "https://onlinecjc.ca/article/S0828-282X(23)01841-X/fulltext"),
    "prevention": ("CCS secondary prevention pathway", "https://ccs.ca/guidelines/ccs-secondary-prevention-pathway/"),
}
EMBED = "embed-v4.0"


@lru_cache(maxsize=1)
def catalog():
    rows = json.loads(Path(__file__).with_name("ccs_passages.json").read_text(encoding="utf-8"))
    passages = []
    for row in rows:
        title, url = SOURCES[row["source"]]
        page = row["page"]
        key = sha256((url + row["text"]).encode()).hexdigest()[:16]
        passages.append(dict(id="ccs-" + key, title=f"{title} · {row['section']}", text=row["text"],
                             url=url + (f"#page={page}" if page else ""), publisher=urlparse(url).hostname))
    return passages


def document(p):
    return p["title"] + "\n" + p["text"]


def embed(client, texts, input_type):
    response = client.embed(model=EMBED, texts=texts, input_type=input_type,
                            embedding_types=["float"], output_dimension=512)
    vectors = response.embeddings.float_
    if len(vectors) != len(texts):
        raise ValueError("Incomplete embedding response")
    normalized = []
    for vector in vectors:
        length = hypot(*vector)
        if not length:
            raise ValueError("Empty embedding vector")
        normalized.append([value / length for value in vector])
    return normalized


@lru_cache(maxsize=1)
def document_index():
    return embed(get_client(), [document(p) for p in catalog()], "search_document")


def case_query(question, findings, probability):
    risk = "unavailable" if probability is None else f"{probability:.2%}"
    return f"{question}\nPatient findings: {findings or 'unavailable'}.\nModel probability of MI at presentation: {risk}."


def fact_terms(facts):
    return "; ".join(f"{f.field}: {f.status} {f.value} {f.unit or ''}".strip() for f in facts)


def is_stemi_reperfusion(passage):
    return (passage.url.split("#")[0] == SOURCES["stemi"][1]
            and any(term in passage.text.casefold() for term in ("reperfusion", "fibrinolysis", "primary pci")))


def retrieve(query, top_n=5):
    from backend.evidence import rerank_model
    client = get_client()
    vectors = document_index()
    needle, = embed(client, [query], "search_query")
    scores = [sum(a*b for a,b in zip(needle, vector, strict=True)) for vector in vectors]
    order = sorted(range(len(scores)), key=scores.__getitem__, reverse=True)[:max(12, top_n*2)]
    pool = [catalog()[i] for i in order]
    ranked = client.rerank(model=rerank_model(), query=query, documents=[document(p) for p in pool],
                           top_n=min(top_n,len(pool)))
    return EvidenceResponse(query=query, passages=[
        Passage(**pool[r.index], relevance=r.relevance_score) for r in ranked.results
    ])
