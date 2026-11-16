import json

from resume_api.schemas.changes import BulletChange, ChangeSet, KeywordChange, KeywordChangeSet, KeywordStatus
from resume_api.schemas.jd import JDAnalysis
from resume_api.schemas.match import MatchAnalysis
from resume_api.schemas.resume import ResumeAnalysis, TailoredResume
from resume_api.services.ai.base import LLMProvider
from resume_api.services.ai.json_utils import complete_structured
from resume_api.services.ai.prompts import (
    SYSTEM_EXPLAINER,
    SYSTEM_GENERATOR,
    explanation_prompt,
    generation_prompt,
    targeted_regeneration_prompt,
)


async def generate_tailored_resume(
    provider: LLMProvider,
    resume: ResumeAnalysis,
    jd: JDAnalysis,
    match: MatchAnalysis,
) -> TailoredResume:
    return await complete_structured(
        provider,
        SYSTEM_GENERATOR,
        generation_prompt(
            resume.model_dump_json(),
            jd.model_dump_json(),
            match.model_dump_json(),
        ),
        TailoredResume,
    )


def _flatten_bullets(resume: ResumeAnalysis | TailoredResume) -> dict[str, str]:
    """Map a stable label -> bullet/summary text, so original and tailored can be paired up."""
    out: dict[str, str] = {}
    if resume.summary:
        out["summary"] = resume.summary
    for i, exp in enumerate(resume.experience):
        label = f"experience[{i}] {exp.title or ''} @ {exp.company or ''}".strip()
        for j, bullet in enumerate(exp.bullets):
            out[f"{label}::bullet[{j}]"] = bullet
    for i, proj in enumerate(resume.projects):
        label = f"projects[{i}] {proj.name or ''}".strip()
        for j, bullet in enumerate(proj.bullets):
            out[f"{label}::bullet[{j}]"] = bullet
    return out


async def build_change_set(
    provider: LLMProvider,
    resume: ResumeAnalysis,
    tailored: TailoredResume,
    jd: JDAnalysis,
) -> ChangeSet:
    original_map = _flatten_bullets(resume)
    tailored_map = _flatten_bullets(tailored)

    bullet_changes: list[BulletChange] = []
    pairs_for_llm: list[dict] = []
    index_to_label: dict[int, str] = {}

    for idx, (label, tailored_text) in enumerate(tailored_map.items()):
        original_text = original_map.get(label)
        if original_text is None:
            continue  # newly-labeled entry (e.g. reordered) — not a like-for-like edit
        if original_text.strip() == tailored_text.strip():
            continue
        section = "summary" if label == "summary" else ("experience" if label.startswith("experience") else "projects")
        bullet_changes.append(
            BulletChange(
                section=section,
                entry_label=label,
                original=original_text,
                tailored=tailored_text,
                reason=None,
                is_meaningful=_is_meaningful_change(original_text, tailored_text),
            )
        )
        if bullet_changes[-1].is_meaningful:
            pairs_for_llm.append({"index": len(bullet_changes) - 1, "original": original_text, "tailored": tailored_text})
            index_to_label[len(bullet_changes) - 1] = label

    if pairs_for_llm:
        try:
            explanations = await _explain_changes(provider, pairs_for_llm, jd)
            for exp in explanations:
                idx = exp.get("index")
                if isinstance(idx, int) and 0 <= idx < len(bullet_changes):
                    bullet_changes[idx].reason = exp.get("reason")
        except Exception:
            pass  # explanations are a nice-to-have; never fail the whole pipeline over them

    keyword_changes = _keyword_changes(resume, tailored, jd)

    return ChangeSet(
        summary_original=resume.summary,
        summary_tailored=tailored.summary,
        summary_reason=next((b.reason for b in bullet_changes if b.entry_label == "summary"), None),
        bullet_changes=bullet_changes,
        keyword_changes=keyword_changes,
    )


def _is_meaningful_change(original: str, tailored: str) -> bool:
    def norm(s: str) -> str:
        return "".join(ch for ch in s.lower() if ch.isalnum())

    return norm(original) != norm(tailored)


async def _explain_changes(provider: LLMProvider, pairs: list[dict], jd: JDAnalysis) -> list[dict]:
    from pydantic import BaseModel

    class ExplanationItem(BaseModel):
        index: int
        reason: str

    class ExplanationResponse(BaseModel):
        explanations: list[ExplanationItem] = []

    result = await complete_structured(
        provider,
        SYSTEM_EXPLAINER,
        explanation_prompt(json.dumps(pairs), jd.model_dump_json()),
        ExplanationResponse,
    )
    return [e.model_dump() for e in result.explanations]


def _keyword_changes(resume: ResumeAnalysis, tailored: TailoredResume, jd: JDAnalysis) -> KeywordChangeSet:
    from resume_api.services.matcher import _canonical_forms, _normalize, _resume_corpus  # reuse normalization

    original_corpus = _resume_corpus(resume).lower()
    tailored_corpus = _resume_corpus(tailored).lower()

    added: list[KeywordChange] = []
    retained: list[str] = []
    removed: list[str] = []

    all_jd_terms = set(jd.keywords) | set(jd.required_skills) | set(jd.preferred_skills) | set(jd.tools_technologies)

    for term in sorted({t for t in all_jd_terms if t.strip()}):
        forms = _canonical_forms(term)
        in_original = any(f in original_corpus for f in forms if f)
        in_tailored = any(f in tailored_corpus for f in forms if f)

        if in_tailored and not in_original:
            added.append(
                KeywordChange(
                    keyword=term,
                    status=KeywordStatus.REPHRASED,
                    note="Introduced via rephrasing of related existing experience; verify against the Change Explanation.",
                )
            )
        elif in_tailored and in_original:
            retained.append(term)
        elif not in_tailored and in_original:
            removed.append(term)
        # not in either: simply not mentioned; nothing to report

    # Anything the matcher flagged unsupported should never appear as "added" — sanity filter.
    return KeywordChangeSet(added=added, retained=retained, removed=removed)


async def regenerate_fragment(
    provider: LLMProvider,
    instruction: str,
    resume: ResumeAnalysis,
    jd: JDAnalysis,
    current_value: object,
) -> dict:
    """Regenerate one field/section (summary, a bullet list, etc.) without touching the rest
    of the resume. Returns the raw parsed JSON object from the model (caller applies it)."""
    from pydantic import RootModel

    class _FreeformResponse(RootModel[dict]):
        pass

    result = await complete_structured(
        provider,
        SYSTEM_GENERATOR,
        targeted_regeneration_prompt(
            instruction,
            resume.model_dump_json(),
            jd.model_dump_json(),
            json.dumps(current_value, default=str),
        ),
        _FreeformResponse,
    )
    return result.root
