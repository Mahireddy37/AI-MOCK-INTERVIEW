"""
Resume-seeded STT vocabulary boosting — DPR §11.3.

DPR calls this "the highest-value item in the voice design," specifically
because it's only possible when the interview is resume-driven: inject the
candidate's own declared stack/skills/project technologies as Deepgram
keyword-boost terms, layered over a small static CS-fundamentals list every
session needs regardless of stack ("Redis becomes readies, Kubernetes
becomes cubernetties, NumPy becomes numb pie" — DPR's own example).

Deepgram's `keywords` boosting param (`STT(keywords=[(term, intensity), ...])`)
only works with Nova-1/Nova-2/Enhanced models, NOT Nova-3 (which uses a
different `keyterm` prompting mechanism instead) — this was verified against
the installed livekit-plugins-deepgram package's own validation function
(_validate_keyterm raises ValueError if model.startswith("nova-3") and
keywords is given), not assumed from memory. agent.py's STT config uses
model="nova-2", so `keywords` is the correct, compatible param.

No accuracy claim is made here — DPR §11.3's failure example is exactly what
this targets, but whether boosting these SPECIFIC terms actually fixes it for
real audio needs the WER test DPR §28 describes ("STT term test... with and
without resume seeding"), which needs a real audio pipeline this prototype's
sandbox doesn't have. What's verified is narrower and stated as such: the
term-extraction logic itself, tested directly with synthetic resume dicts.
"""
import re

# DPR §11.3: "a static layer of CS fundamentals vocabulary... covering
# complexity notation and common terms that every session needs." Not
# exhaustive — a real bank would be curated by content experts (PLAN.md §11
# treats question-bank authoring as a standing cost line; this list is a
# placeholder of the same spirit, not a stand-in for that process).
STATIC_CS_TERMS = [
    "Big O", "algorithm", "recursion", "polymorphism", "inheritance",
    "microservices", "API", "REST", "GraphQL", "SQL", "NoSQL",
    "Kubernetes", "Docker", "asynchronous", "concurrency", "latency",
    "throughput", "idempotent", "middleware", "webhook", "cache",
]

RESUME_TERM_INTENSITY = 2.0  # this candidate's own claimed terms — highest priority
STATIC_TERM_INTENSITY = 1.0  # generic CS vocabulary — present but lower priority

_SPLIT_RE = re.compile(r"[/,+&]+|\s+and\s+", re.IGNORECASE)


def _split_stack_phrase(phrase: str) -> list[str]:
    """'Python/Django' -> ['Python', 'Django']. A bare acronym like 'MERN'
    has no separator and passes through as one term unchanged."""
    return [p.strip() for p in _SPLIT_RE.split(phrase) if p.strip()]


def build_stt_keywords(resume: dict) -> list[tuple[str, float]]:
    """Returns Deepgram's keywords=[(term, intensity), ...] shape directly —
    see deepgram.STT(keywords=build_stt_keywords(resume)) in agent.py.

    Note: dedup between resume terms and the static list is an EXACT string
    match (e.g. "Kubernetes" == "Kubernetes"), not case-insensitive fuzzy
    matching — "kubernetes" (lowercase) would still double up. Acceptable for
    a prototype; a real implementation should normalize case/whitespace
    before matching."""
    terms: set[str] = set()

    if resume.get("declared_stack"):
        terms.update(_split_stack_phrase(resume["declared_stack"]))

    for skill in resume.get("skills") or []:
        if skill:
            terms.add(skill.strip())

    for project in resume.get("projects") or []:
        for tech in project.get("technologies") or []:
            if tech:
                terms.add(tech.strip())

    # Resume terms take priority: build the dict from them first, then only
    # ADD a static term if the candidate didn't already claim it themselves —
    # otherwise a term in both lists (e.g. "Kubernetes") would appear twice,
    # once at each intensity, which is both wrong and wasteful.
    keywords: dict[str, float] = {term: RESUME_TERM_INTENSITY for term in sorted(terms) if term}
    for term in STATIC_CS_TERMS:
        keywords.setdefault(term, STATIC_TERM_INTENSITY)

    return list(keywords.items())


def build_stt_keyword_terms(resume: dict) -> list[str]:
    """Same term set/priority as build_stt_keywords() above, but as a plain
    list of terms with no intensity — Sarvam's `keyterms` request field
    (shared/voice_client.py) takes a plain string list, not Deepgram's
    (term, intensity) tuple shape. Reuses build_stt_keywords() rather than
    re-deriving the dedup/priority logic a second time."""
    return [term for term, _ in build_stt_keywords(resume)]
