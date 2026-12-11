"""Verified excerpts from the public ACC pathway listed in docs/step2.md."""

import re

ARTICLE_URL = "https://pmc.ncbi.nlm.nih.gov/articles/PMC10691881/"
ARTICLE = "2022 ACC Expert Consensus Decision Pathway"
TOPIC = re.compile(r"\b(?:troponin|kidney disease|ckd|renal dysfunction|myocardial injury)\b", re.I)

# Verbatim excerpts checked against NCBI BioC document 10691881, sections 5.4.4 and 5.7.
# These are reference passages, not local clinical advice or a cached answer.
EXCERPTS = (
    ("Patients with chronic kidney disease",
     "Evaluating patients with kidney dysfunction who present with chest pain is a particular challenge "
     "because elevations in hs-cTn above the 99th percentile URL are very common. Data in this group "
     "are limited, as most studies have specifically excluded patients with end-stage kidney disease."),
    ("Classification of myocardial injury",
     "Increased implementation of hs-cTn assays will lead to more frequent detection of elevated cTn "
     "concentrations among patients presenting with possible ACS, with many elevations unrelated to MI. "
     "Appreciating this, the latest iteration of the Universal Definition of MI introduced the term "
     "myocardial injury to reflect the detection of any cTn concentration above the 99th percentile URL."),
)


def linked_guideline_pages(question: str) -> list[dict]:
    if not TOPIC.search(question):
        return []
    return [{"text": text, "title": f"{ARTICLE} · {heading}", "url": ARTICLE_URL}
            for heading, text in EXCERPTS]
