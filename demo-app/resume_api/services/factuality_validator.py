"""Deterministic factuality/hallucination guard.

Runs after generation and compares every claim-bearing string in the tailored resume against a
token index built from the source resume. Anything with no traceable support is flagged (and, for
the highest-risk fields — employer, degree, certification, job title — auto-removed rather than
merely flagged, since those are the fields where a fabrication is most damaging).
"""

import re

from resume_api.schemas.factuality import ClaimType, FactualityReport, FlaggedClaim
from resume_api.schemas.resume import ResumeAnalysis, TailoredResume
from resume_api.services.matcher import SYNONYMS

_WORD_RE = re.compile(r"[a-z0-9+.#]+")
_STOPWORDS = {
    "the", "a", "an", "and", "or", "of", "to", "in", "on", "for", "with", "at", "by", "from",
    "as", "is", "are", "was", "were", "be", "been", "this", "that", "using", "used", "via",
}

AUTO_REMOVE_TYPES = {
    ClaimType.EMPLOYER,
    ClaimType.DEGREE,
    ClaimType.CERTIFICATION,
    ClaimType.JOB_TITLE,
}


def _build_token_synonym_map() -> dict[str, str]:
    """Single-word variants (node/node.js, js/javascript, k8s/kubernetes, ...) normalized to one
    representative token, so a permitted terminology rewrite never reads as an unsupported claim."""
    mapping: dict[str, str] = {}
    for canonical, group in SYNONYMS.items():
        if " " in canonical:
            continue
        for variant in group | {canonical}:
            if " " not in variant:
                mapping[variant] = canonical
    return mapping


_TOKEN_SYNONYMS = _build_token_synonym_map()

# Longest-suffix-first, checked against a minimum stem length so short words are left alone.
# This is a crude heuristic stemmer (not a real linguistic one) — its only job is to stop plain
# inflections ("contributed" vs "contributing", "organization" vs "organizational") from reading
# as unsupported just because the exact surface form changed during rewriting.
_SUFFIXES = ["izational", "ization", "ically", "ingly", "ing", "edly", "ed", "ies", "ied", "ally", "al", "es", "s"]


def _stem(token: str) -> str:
    for suffix in _SUFFIXES:
        if token.endswith(suffix) and len(token) - len(suffix) >= 3:
            return token[: -len(suffix)]
    return token


def _tokenize(text: str) -> set[str]:
    # rstrip trailing '.' — the char class keeps '.' so dotted terms like "node.js"/".net" survive
    # intact, but that also glues a sentence-ending period onto its last word ("growth." vs
    # "growth"); stripping only the trailing dot fixes that without breaking real dotted terms.
    raw = (
        t.rstrip(".")
        for t in _WORD_RE.findall((text or "").lower())
        if t not in _STOPWORDS and len(t) > 1
    )
    return {_stem(_TOKEN_SYNONYMS.get(t, t)) for t in raw if t}


def _source_index(resume: ResumeAnalysis) -> set[str]:
    tokens: set[str] = set()
    tokens |= _tokenize(resume.summary or "")
    for s in resume.skills + resume.technical_skills + resume.certifications + resume.awards:
        tokens |= _tokenize(s)
    for exp in resume.experience:
        tokens |= _tokenize(exp.title or "") | _tokenize(exp.company or "")
        for b in exp.bullets:
            tokens |= _tokenize(b)
    for proj in resume.projects:
        tokens |= _tokenize(proj.name or "") | _tokenize(proj.description or "")
        tokens |= set().union(*[_tokenize(t) for t in proj.technologies]) if proj.technologies else set()
        for b in proj.bullets:
            tokens |= _tokenize(b)
    for edu in resume.education:
        tokens |= _tokenize(edu.degree or "") | _tokenize(edu.institution or "")
        for d in edu.details:
            tokens |= _tokenize(d)
    for lines in resume.other_sections.values():
        for line in lines:
            tokens |= _tokenize(line)
    return tokens


def _is_supported(text: str, source_tokens: set[str], min_overlap_ratio: float = 0.6) -> bool:
    tokens = _tokenize(text)
    if not tokens:
        return True
    overlap = tokens & source_tokens
    return (len(overlap) / len(tokens)) >= min_overlap_ratio


def _extract_metrics(text: str) -> set[str]:
    return {m.group(0).strip() for m in re.finditer(r"\b\d[\d,.]*\s*%?\b", text or "")}


def validate_factuality(source: ResumeAnalysis, tailored: TailoredResume) -> tuple[TailoredResume, FactualityReport]:
    source_tokens = _source_index(source)
    source_metrics = set()
    for exp in source.experience:
        for b in exp.bullets:
            source_metrics |= _extract_metrics(b)
    for proj in source.projects:
        for b in proj.bullets:
            source_metrics |= _extract_metrics(b)

    flagged: list[FlaggedClaim] = []
    checked = 0

    def check_and_maybe_strip(value: str, claim_type: ClaimType, location: str) -> str:
        nonlocal checked
        checked += 1
        if not value:
            return value
        if not _is_supported(value, source_tokens):
            auto_remove = claim_type in AUTO_REMOVE_TYPES
            flagged.append(
                FlaggedClaim(
                    claim_type=claim_type,
                    text=value,
                    location=location,
                    reason="No sufficient token overlap with source resume content.",
                    auto_removed=auto_remove,
                )
            )
            if auto_remove:
                return ""
        # Metric-specific check: any numeric claim not seen anywhere in source is suspicious.
        if claim_type == ClaimType.METRIC:
            metrics_here = _extract_metrics(value)
            unseen = metrics_here - source_metrics
            if unseen:
                flagged.append(
                    FlaggedClaim(
                        claim_type=ClaimType.METRIC,
                        text=value,
                        location=location,
                        reason=f"Numeric claim(s) {sorted(unseen)} do not appear anywhere in the source resume.",
                        auto_removed=False,
                    )
                )
        return value

    # Certifications / awards / skills — whole-item checks (auto-remove certs, flag-only skills).
    for cert in tailored.certifications:
        check_and_maybe_strip(cert, ClaimType.CERTIFICATION, "certifications")
    removed_certs = {f.text for f in flagged if f.claim_type == ClaimType.CERTIFICATION and f.auto_removed}
    tailored.certifications = [c for c in tailored.certifications if c not in removed_certs]

    tailored.awards = [a for a in tailored.awards if check_and_maybe_strip(a, ClaimType.AWARD, "awards")]

    for i, exp in enumerate(tailored.experience):
        exp.title = check_and_maybe_strip(exp.title or "", ClaimType.JOB_TITLE, f"experience[{i}].title") or None
        exp.company = check_and_maybe_strip(exp.company or "", ClaimType.EMPLOYER, f"experience[{i}].company") or None
        for j, bullet in enumerate(list(exp.bullets)):
            check_and_maybe_strip(bullet, ClaimType.RESPONSIBILITY, f"experience[{i}].bullets[{j}]")
            if _extract_metrics(bullet):
                check_and_maybe_strip(bullet, ClaimType.METRIC, f"experience[{i}].bullets[{j}]")

    for i, edu in enumerate(tailored.education):
        edu.degree = check_and_maybe_strip(edu.degree or "", ClaimType.DEGREE, f"education[{i}].degree") or None
        edu.institution = check_and_maybe_strip(edu.institution or "", ClaimType.EMPLOYER, f"education[{i}].institution") or None

    for i, proj in enumerate(tailored.projects):
        check_and_maybe_strip(proj.name or "", ClaimType.PROJECT, f"projects[{i}].name")
        for t in proj.technologies:
            check_and_maybe_strip(t, ClaimType.TECHNOLOGY, f"projects[{i}].technologies")

    for skill in tailored.skills + tailored.technical_skills:
        check_and_maybe_strip(skill, ClaimType.SKILL, "skills")

    report = FactualityReport(flagged_claims=flagged, is_clean=len(flagged) == 0, checked_items=checked)
    return tailored, report
