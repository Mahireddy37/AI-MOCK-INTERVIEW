"""Deterministic 'ATS Compatibility Analysis' — heuristic structural/parseability/keyword checks.
This is explicitly NOT a claim about how any specific vendor ATS would score the resume.
"""

import re
from collections import Counter

from resume_api.schemas.ats import ATSValidation, FormattingIssue, KeywordCoverage, StructureCheck
from resume_api.schemas.jd import JDAnalysis
from resume_api.schemas.resume import ResumeAnalysis
from resume_api.services.matcher import _canonical_forms, _resume_corpus

EMAIL_RE = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")
PHONE_RE = re.compile(r"(\+?\d[\d\-.\s()]{7,}\d)")
_WORD_RE = re.compile(r"[a-z0-9+.#]+")


def _word_list(text: str) -> list[str]:
    """Like matcher._tokens but preserves duplicates — needed to spot repetition."""
    return _WORD_RE.findall((text or "").lower())


def _structure_checks(resume: ResumeAnalysis) -> list[StructureCheck]:
    checks: list[StructureCheck] = []

    has_name = bool(resume.contact.name)
    checks.append(StructureCheck(name="Name present", passed=has_name, detail=resume.contact.name or "No name detected"))

    has_contact = bool(resume.contact.email or resume.contact.phone)
    checks.append(
        StructureCheck(
            name="Contact information present",
            passed=has_contact,
            detail="Email/phone found" if has_contact else "No email or phone number detected",
        )
    )

    has_experience = len(resume.experience) > 0
    checks.append(
        StructureCheck(
            name="Experience section",
            passed=has_experience,
            detail=f"{len(resume.experience)} entries" if has_experience else "No work experience section detected",
        )
    )

    has_education = len(resume.education) > 0
    checks.append(
        StructureCheck(
            name="Education section",
            passed=has_education,
            detail=f"{len(resume.education)} entries" if has_education else "No education section detected",
        )
    )

    has_skills = len(resume.skills) + len(resume.technical_skills) > 0
    checks.append(
        StructureCheck(
            name="Skills section",
            passed=has_skills,
            detail="Skills listed" if has_skills else "No dedicated skills section detected",
        )
    )

    return checks


def _parseability_checks(raw_text: str | None, resume: ResumeAnalysis) -> list[StructureCheck]:
    checks: list[StructureCheck] = []

    text_extracted = bool((raw_text or "").strip())
    checks.append(
        StructureCheck(
            name="Text extractable",
            passed=text_extracted,
            detail="Document text was extracted successfully" if text_extracted else "No extractable text found",
        )
    )

    word_count = len((raw_text or "").split())
    reasonable_length = 100 <= word_count <= 1200
    checks.append(
        StructureCheck(
            name="Reasonable document length",
            passed=reasonable_length,
            detail=f"{word_count} words extracted",
        )
    )

    email_found = bool(EMAIL_RE.search(raw_text or "")) or bool(resume.contact.email)
    checks.append(
        StructureCheck(
            name="Contact info machine-readable",
            passed=email_found,
            detail="Email address is present as plain text" if email_found else "No plain-text email address found",
        )
    )

    return checks


def _keyword_coverage(resume: ResumeAnalysis, jd: JDAnalysis | None) -> KeywordCoverage:
    if jd is None:
        return KeywordCoverage()

    corpus = _resume_corpus(resume).lower()
    all_terms = sorted({t for t in (jd.keywords + jd.required_skills + jd.preferred_skills + jd.tools_technologies) if t.strip()})
    required_terms = sorted({t for t in (jd.required_skills + jd.technical_requirements) if t.strip()})

    def present(term: str) -> bool:
        return any(f in corpus for f in _canonical_forms(term) if f)

    matched = [t for t in all_terms if present(t)]
    matched_required = [t for t in required_terms if present(t)]
    missing_required = [t for t in required_terms if t not in matched_required]

    relevant_skills = sorted({t for t in (jd.required_skills + jd.preferred_skills) if t.strip()})
    matched_skills = [t for t in relevant_skills if present(t)]

    def pct(numer: int, denom: int) -> float:
        return round(100.0 * numer / denom, 1) if denom else 100.0

    return KeywordCoverage(
        jd_keyword_coverage_pct=pct(len(matched), len(all_terms)),
        required_keyword_coverage_pct=pct(len(matched_required), len(required_terms)),
        relevant_skill_coverage_pct=pct(len(matched_skills), len(relevant_skills)),
        matched_keywords=matched,
        missing_required_keywords=missing_required,
    )


def _formatting_issues(raw_text: str | None, has_tables: bool, has_images: bool) -> list[FormattingIssue]:
    issues: list[FormattingIssue] = []
    text = raw_text or ""

    if has_tables:
        issues.append(
            FormattingIssue(
                issue="Tables detected",
                severity="warning",
                detail="Primary content in tables can be misread or reordered by some ATS parsers.",
            )
        )
    if has_images:
        issues.append(
            FormattingIssue(
                issue="Images detected",
                severity="warning",
                detail="Text embedded in images is invisible to most ATS parsers.",
            )
        )

    # Suspicious keyword repetition: any single meaningful word appearing excessively often.
    words = [w for w in _word_list(text) if len(w) > 3]
    if words:
        counts = Counter(words)
        total = len(words)
        for word, count in counts.most_common(5):
            if count >= 8 and (count / total) > 0.04:
                issues.append(
                    FormattingIssue(
                        issue="Possible keyword stuffing",
                        severity="warning",
                        detail=f"'{word}' appears {count} times, which may look like keyword stuffing to an ATS.",
                    )
                )

    word_count = len(text.split())
    if word_count > 1200:
        issues.append(
            FormattingIssue(
                issue="Resume may be too long",
                severity="warning",
                detail=f"{word_count} words extracted; consider tightening to 1-2 pages.",
            )
        )

    return issues


def validate_ats(
    resume: ResumeAnalysis,
    raw_text: str | None,
    jd: JDAnalysis | None = None,
    has_tables: bool = False,
    has_images: bool = False,
) -> ATSValidation:
    structure = _structure_checks(resume)
    parseability = _parseability_checks(raw_text, resume)
    coverage = _keyword_coverage(resume, jd)
    formatting = _formatting_issues(raw_text, has_tables, has_images)

    structural_pass_rate = sum(1 for c in structure + parseability if c.passed) / max(1, len(structure) + len(parseability))
    keyword_component = coverage.jd_keyword_coverage_pct if jd is not None else 100.0
    formatting_penalty = min(30, 10 * len([f for f in formatting if f.severity == "error"]) + 5 * len(formatting))

    overall = max(0.0, min(100.0, (structural_pass_rate * 100 * 0.5) + (keyword_component * 0.5) - formatting_penalty * 0.2))

    return ATSValidation(
        structure_checks=structure,
        parseability_checks=parseability,
        keyword_coverage=coverage,
        formatting_issues=formatting,
        overall_compatibility_score=round(overall, 1),
    )
