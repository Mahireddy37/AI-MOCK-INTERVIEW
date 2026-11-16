"""Deterministic matching/gap-analysis engine.

Matching decisions are the trust-critical part of the pipeline (they gate what the generator is
allowed to claim), so this is plain string/token logic rather than another LLM call — it is
reproducible and auditable. A small synonym table absorbs the most common "same skill, different
spelling" cases (Node vs Node.js, JS vs JavaScript, etc.).
"""

import re

from resume_api.schemas.jd import JDAnalysis
from resume_api.schemas.match import MatchAnalysis, MatchCategory, MatchItem, RequirementLevel
from resume_api.schemas.resume import ResumeAnalysis

SYNONYMS: dict[str, set[str]] = {
    "javascript": {"js", "javascript", "es6", "ecmascript"},
    "typescript": {"ts", "typescript"},
    "node.js": {"node", "nodejs", "node.js"},
    "python": {"py", "python"},
    "kubernetes": {"k8s", "kubernetes"},
    "postgresql": {"postgres", "postgresql", "psql"},
    "amazon web services": {"aws", "amazon web services"},
    "google cloud platform": {"gcp", "google cloud platform", "google cloud"},
    "continuous integration": {"ci", "ci/cd", "continuous integration"},
    "machine learning": {"ml", "machine learning"},
    "artificial intelligence": {"ai", "artificial intelligence"},
    "restful api": {"rest", "restful", "rest api", "restful api"},
    "user interface": {"ui", "user interface"},
    "user experience": {"ux", "user experience"},
    "objective-c": {"objc", "objective-c", "objective c"},
    "c#": {"c#", "csharp", "c sharp"},
    "c++": {"c++", "cpp"},
    ".net": {".net", "dotnet", "dot net"},
}

_WORD_RE = re.compile(r"[a-z0-9+.#]+")


def _normalize(term: str) -> str:
    return term.strip().lower()


def _tokens(text: str) -> set[str]:
    return set(_WORD_RE.findall(text.lower()))


def _canonical_forms(term: str) -> set[str]:
    """Expand a term to itself plus any synonym-group members it belongs to."""
    norm = _normalize(term)
    forms = {norm}
    for canonical, group in SYNONYMS.items():
        if norm in group or norm == canonical:
            forms |= group
            forms.add(canonical)
    return forms


def _resume_corpus(resume: ResumeAnalysis) -> str:
    parts: list[str] = [resume.summary or ""]
    parts += resume.skills
    parts += resume.technical_skills
    parts += resume.certifications
    parts += resume.awards
    for exp in resume.experience:
        parts += [exp.title or "", exp.company or ""]
        parts += exp.bullets
    for proj in resume.projects:
        parts += [proj.name or "", proj.description or ""]
        parts += proj.technologies
        parts += proj.bullets
    for edu in resume.education:
        parts += [edu.degree or "", edu.institution or ""]
        parts += edu.details
    for lines in resume.other_sections.values():
        parts += lines
    return " \n ".join(p for p in parts if p)


def _classify(requirement: str, corpus_text: str, corpus_tokens: set[str]) -> tuple[MatchCategory, str | None]:
    forms = _canonical_forms(requirement)
    req_tokens = _tokens(requirement)

    # Exact/substring match on any canonical form -> matched.
    lowered_corpus = corpus_text.lower()
    for form in forms:
        if form and form in lowered_corpus:
            return MatchCategory.MATCHED, f"Found '{form}' in resume content"

    # Partial: meaningful token overlap (e.g. multi-word requirement partially present).
    if req_tokens:
        overlap = req_tokens & corpus_tokens
        # ignore very generic single-letter/stopword-like tokens
        overlap = {t for t in overlap if len(t) > 2}
        if overlap and len(overlap) >= max(1, len(req_tokens) // 2):
            return MatchCategory.PARTIALLY_MATCHED, f"Related terms found: {', '.join(sorted(overlap))}"
        if overlap:
            return MatchCategory.PARTIALLY_MATCHED, f"Weak overlap: {', '.join(sorted(overlap))}"

    return MatchCategory.MISSING, None


def build_match_analysis(resume: ResumeAnalysis, jd: JDAnalysis) -> MatchAnalysis:
    corpus_text = _resume_corpus(resume)
    corpus_tokens = _tokens(corpus_text)

    requirement_groups: list[tuple[list[str], RequirementLevel]] = [
        (jd.required_skills, RequirementLevel.REQUIRED),
        (jd.technical_requirements, RequirementLevel.REQUIRED),
        (jd.preferred_skills, RequirementLevel.PREFERRED),
        (jd.tools_technologies, RequirementLevel.PREFERRED),
        (jd.certifications, RequirementLevel.REQUIRED),
        (jd.domain_knowledge, RequirementLevel.CONTEXTUAL),
        (jd.soft_skills, RequirementLevel.CONTEXTUAL),
    ]

    matched: list[MatchItem] = []
    partial: list[MatchItem] = []
    missing: list[MatchItem] = []
    unsupported: list[MatchItem] = []

    seen: set[str] = set()
    for requirements, level in requirement_groups:
        for req in requirements:
            key = _normalize(req)
            if not key or key in seen:
                continue
            seen.add(key)

            category, evidence = _classify(req, corpus_text, corpus_tokens)
            item = MatchItem(requirement=req, level=level, category=category, evidence=evidence)

            if category == MatchCategory.MATCHED:
                matched.append(item)
            elif category == MatchCategory.PARTIALLY_MATCHED:
                partial.append(item)
            else:
                missing.append(item)
                unsupported.append(
                    MatchItem(
                        requirement=req,
                        level=level,
                        category=MatchCategory.UNSUPPORTED,
                        note=(
                            "Not present in the provided resume. Adding this would require "
                            "inventing information, so it must not be claimed in the tailored resume."
                        ),
                    )
                )

    required_items = [i for i in (matched + partial + missing) if i.level == RequirementLevel.REQUIRED]
    preferred_items = [i for i in (matched + partial + missing) if i.level == RequirementLevel.PREFERRED]

    def coverage(items: list[MatchItem]) -> float:
        if not items:
            return 100.0
        score = sum(1.0 if i.category == MatchCategory.MATCHED else 0.5 if i.category == MatchCategory.PARTIALLY_MATCHED else 0.0 for i in items)
        return round(100.0 * score / len(items), 1)

    all_items = matched + partial + missing
    overall = coverage(all_items)

    return MatchAnalysis(
        matched=matched,
        partially_matched=partial,
        missing=missing,
        unsupported=unsupported,
        overall_match_score=overall,
        required_coverage_pct=coverage(required_items),
        preferred_coverage_pct=coverage(preferred_items),
    )
