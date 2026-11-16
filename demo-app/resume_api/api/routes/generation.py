from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from resume_api.api.deps import get_llm_provider, get_session_or_404
from resume_api.db.session import get_db
from resume_api.models.session import TailoringSession
from resume_api.schemas.jd import JDAnalysis
from resume_api.schemas.match import MatchAnalysis
from resume_api.schemas.resume import ResumeAnalysis, TailoredResume
from resume_api.schemas.session_api import EditResumeRequest, RegenerateRequest, SessionDetail
from resume_api.services.ai.base import LLMError, LLMProvider
from resume_api.services.ats_validator import validate_ats
from resume_api.services.factuality_validator import validate_factuality
from resume_api.services.generator import build_change_set, generate_tailored_resume, regenerate_fragment

router = APIRouter(prefix="/api/sessions", tags=["generation"])


def _require_analysis(session: TailoringSession) -> tuple[ResumeAnalysis, JDAnalysis, MatchAnalysis]:
    if not session.resume_analysis or not session.jd_analysis or not session.match_analysis:
        raise HTTPException(status_code=422, detail="Run analysis before generating a tailored resume")
    return (
        ResumeAnalysis.model_validate(session.resume_analysis),
        JDAnalysis.model_validate(session.jd_analysis),
        MatchAnalysis.model_validate(session.match_analysis),
    )


@router.post("/{session_id}/generate", response_model=SessionDetail)
async def generate(
    session: TailoringSession = Depends(get_session_or_404),
    provider: LLMProvider = Depends(get_llm_provider),
    db: AsyncSession = Depends(get_db),
) -> TailoringSession:
    resume, jd, match = _require_analysis(session)

    try:
        tailored = await generate_tailored_resume(provider, resume, jd, match)
        tailored, factuality_report = validate_factuality(resume, tailored)
        change_set = await build_change_set(provider, resume, tailored, jd)
    except LLMError as exc:
        raise HTTPException(status_code=502, detail=f"AI generation failed: {exc}") from exc

    ats_original = validate_ats(resume, session.resume_raw_text, jd)
    ats_generated = validate_ats(tailored, None, jd)

    session.generated_resume = tailored.model_dump(mode="json")
    session.edited_resume = tailored.model_dump(mode="json")
    session.change_set = change_set.model_dump(mode="json")
    session.factuality_report = factuality_report.model_dump(mode="json")
    session.ats_validation_original = ats_original.model_dump(mode="json")
    session.ats_validation_generated = ats_generated.model_dump(mode="json")
    session.status = "generated"

    await db.commit()
    await db.refresh(session)
    return session


@router.put("/{session_id}/edited-resume", response_model=SessionDetail)
async def update_edited_resume(
    payload: EditResumeRequest,
    session: TailoringSession = Depends(get_session_or_404),
    db: AsyncSession = Depends(get_db),
) -> TailoringSession:
    if not session.generated_resume:
        raise HTTPException(status_code=422, detail="No generated resume to edit yet")

    session.edited_resume = payload.edited_resume.model_dump(mode="json")
    jd = JDAnalysis.model_validate(session.jd_analysis) if session.jd_analysis else None
    session.ats_validation_generated = validate_ats(payload.edited_resume, None, jd).model_dump(mode="json")
    session.status = "edited"

    await db.commit()
    await db.refresh(session)
    return session


@router.post("/{session_id}/reset-edits", response_model=SessionDetail)
async def reset_edits(
    session: TailoringSession = Depends(get_session_or_404),
    db: AsyncSession = Depends(get_db),
) -> TailoringSession:
    if not session.generated_resume:
        raise HTTPException(status_code=422, detail="No generated resume to reset to")
    session.edited_resume = session.generated_resume
    await db.commit()
    await db.refresh(session)
    return session


@router.post("/{session_id}/regenerate", response_model=SessionDetail)
async def regenerate(
    payload: RegenerateRequest,
    session: TailoringSession = Depends(get_session_or_404),
    provider: LLMProvider = Depends(get_llm_provider),
    db: AsyncSession = Depends(get_db),
) -> TailoringSession:
    resume, jd, _match = _require_analysis(session)
    if not session.edited_resume:
        raise HTTPException(status_code=422, detail="Generate a tailored resume first")

    current = TailoredResume.model_validate(session.edited_resume)

    instruction, current_value = _resolve_regeneration_target(payload, current)

    try:
        result = await regenerate_fragment(provider, instruction, resume, jd, current_value)
    except LLMError as exc:
        raise HTTPException(status_code=502, detail=f"AI regeneration failed: {exc}") from exc

    updated = _apply_regeneration_result(payload, current, result)
    updated, factuality_report = validate_factuality(resume, updated)

    session.edited_resume = updated.model_dump(mode="json")
    session.factuality_report = factuality_report.model_dump(mode="json")
    session.ats_validation_generated = validate_ats(updated, None, jd).model_dump(mode="json")

    await db.commit()
    await db.refresh(session)
    return session


def _resolve_regeneration_target(payload: RegenerateRequest, current: TailoredResume):
    if payload.target == "summary":
        return (
            (payload.instruction or "Rewrite the professional summary to better align with the JD."),
            {"summary": current.summary},
        )
    if payload.target == "skills":
        return (
            (payload.instruction or "Reprioritize and tighten the skills list for this JD."),
            {"skills": current.skills, "technical_skills": current.technical_skills},
        )
    if payload.target == "bullet" and payload.entry_index is not None and payload.bullet_index is not None:
        if payload.entry_index >= len(current.experience):
            raise HTTPException(status_code=422, detail="Invalid entry_index for bullet regeneration")
        exp = current.experience[payload.entry_index]
        if payload.bullet_index >= len(exp.bullets):
            raise HTTPException(status_code=422, detail="Invalid bullet_index for bullet regeneration")
        return (
            (payload.instruction or "Improve this single bullet using Action + Work + Technology + Result."),
            {"bullet": exp.bullets[payload.bullet_index]},
        )
    if payload.target == "experience":
        return (
            (payload.instruction or "Improve keyword alignment across the experience section."),
            {"experience": [e.model_dump() for e in current.experience]},
        )
    if payload.target.startswith("section:"):
        section_name = payload.target.split(":", 1)[1]
        value = getattr(current, section_name, None)
        return (
            (payload.instruction or f"Rewrite the {section_name} section for better JD alignment."),
            {section_name: value if not hasattr(value, "model_dump") else value},
        )
    raise HTTPException(status_code=422, detail=f"Unknown regeneration target '{payload.target}'")


def _apply_regeneration_result(payload: RegenerateRequest, current: TailoredResume, result: dict) -> TailoredResume:
    data = current.model_dump()

    if payload.target == "summary" and "summary" in result:
        data["summary"] = result["summary"]
    elif payload.target == "skills":
        if "skills" in result:
            data["skills"] = result["skills"]
        if "technical_skills" in result:
            data["technical_skills"] = result["technical_skills"]
    elif payload.target == "bullet" and "bullet" in result:
        data["experience"][payload.entry_index]["bullets"][payload.bullet_index] = result["bullet"]
    elif payload.target == "experience" and "experience" in result:
        data["experience"] = result["experience"]
    elif payload.target.startswith("section:"):
        section_name = payload.target.split(":", 1)[1]
        if section_name in result:
            data[section_name] = result[section_name]

    return TailoredResume.model_validate(data)
