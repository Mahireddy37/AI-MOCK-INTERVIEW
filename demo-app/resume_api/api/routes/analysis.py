from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from resume_api.api.deps import get_llm_provider, get_session_or_404
from resume_api.db.session import get_db
from resume_api.models.session import TailoringSession
from resume_api.schemas.jd import JDAnalysis
from resume_api.schemas.resume import ResumeAnalysis
from resume_api.schemas.session_api import SessionDetail
from resume_api.services.ai.base import LLMError, LLMProvider
from resume_api.services.jd_analyzer import analyze_jd
from resume_api.services.matcher import build_match_analysis
from resume_api.services.resume_analyzer import analyze_resume

router = APIRouter(prefix="/api/sessions", tags=["analysis"])


@router.post("/{session_id}/analyze", response_model=SessionDetail)
async def run_analysis(
    session: TailoringSession = Depends(get_session_or_404),
    provider: LLMProvider = Depends(get_llm_provider),
    db: AsyncSession = Depends(get_db),
) -> TailoringSession:
    if not session.resume_raw_text or not session.resume_raw_text.strip():
        raise HTTPException(status_code=422, detail="Upload a resume before running analysis")
    if not session.jd_raw_text or not session.jd_raw_text.strip():
        raise HTTPException(status_code=422, detail="Provide a job description before running analysis")

    try:
        resume_analysis: ResumeAnalysis = await analyze_resume(provider, session.resume_raw_text)
        jd_analysis: JDAnalysis = await analyze_jd(provider, session.jd_raw_text)
    except LLMError as exc:
        raise HTTPException(status_code=502, detail=f"AI analysis failed: {exc}") from exc

    match_analysis = build_match_analysis(resume_analysis, jd_analysis)

    session.resume_analysis = resume_analysis.model_dump(mode="json")
    session.jd_analysis = jd_analysis.model_dump(mode="json")
    session.match_analysis = match_analysis.model_dump(mode="json")
    session.status = "analyzed"

    await db.commit()
    await db.refresh(session)
    return session
