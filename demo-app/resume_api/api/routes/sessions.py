from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from resume_api.api.deps import get_current_user_id, get_session_or_404
from resume_api.core.config import Settings, get_settings
from resume_api.core.security import (
    generate_stored_filename,
    sanitize_filename,
    validate_extension,
)
from resume_api.db.session import get_db
from resume_api.models.session import TailoringSession
from resume_api.schemas.session_api import JDTextInput, SessionDetail, SessionSummary
from resume_api.services.document_parser import DocumentParseError, extract_text

router = APIRouter(prefix="/api/sessions", tags=["sessions"])

DEMO_DIR = Path(__file__).resolve().parent.parent.parent / "data"


@router.post("", response_model=SessionSummary)
async def create_session(
    db: AsyncSession = Depends(get_db), user_id: int = Depends(get_current_user_id)
) -> TailoringSession:
    session = TailoringSession(user_id=user_id)
    db.add(session)
    await db.commit()
    await db.refresh(session)
    return session


@router.post("/demo", response_model=SessionSummary)
async def create_demo_session(
    db: AsyncSession = Depends(get_db), user_id: int = Depends(get_current_user_id)
) -> TailoringSession:
    resume_text = (DEMO_DIR / "demo_resume.txt").read_text(encoding="utf-8")
    jd_text = (DEMO_DIR / "demo_jd.txt").read_text(encoding="utf-8")

    session = TailoringSession(
        user_id=user_id,
        title="Demo: Backend Engineer @ Cascade Systems (sample)",
        status="draft",
        resume_filename="demo_resume.txt (sample data)",
        resume_raw_text=resume_text,
        resume_extraction_meta={"quality": "good", "warnings": [], "source": "demo"},
        jd_source="pasted",
        jd_raw_text=jd_text,
    )
    db.add(session)
    await db.commit()
    await db.refresh(session)
    return session


@router.get("", response_model=list[SessionSummary])
async def list_sessions(
    db: AsyncSession = Depends(get_db), user_id: int = Depends(get_current_user_id)
) -> list[TailoringSession]:
    result = await db.execute(
        select(TailoringSession).where(TailoringSession.user_id == user_id).order_by(TailoringSession.updated_at.desc())
    )
    sessions = result.scalars().all()
    # SessionSummary needs jd_job_title; pull it out of stored jd_analysis if present.
    for s in sessions:
        s.jd_job_title = (s.jd_analysis or {}).get("job_title") if s.jd_analysis else None  # type: ignore[attr-defined]
    return sessions


@router.get("/{session_id}", response_model=SessionDetail)
async def get_session(session: TailoringSession = Depends(get_session_or_404)) -> TailoringSession:
    return session


@router.delete("/{session_id}", status_code=204)
async def delete_session(
    session_id: str, db: AsyncSession = Depends(get_db), user_id: int = Depends(get_current_user_id)
) -> None:
    await db.execute(
        delete(TailoringSession).where(TailoringSession.id == session_id, TailoringSession.user_id == user_id)
    )
    await db.commit()


@router.post("/{session_id}/resume", response_model=SessionDetail)
async def upload_resume(
    session: TailoringSession = Depends(get_session_or_404),
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> TailoringSession:
    data = await file.read()
    if len(data) > settings.max_upload_size_bytes:
        raise HTTPException(status_code=413, detail=f"File exceeds {settings.max_upload_size_mb}MB limit")

    safe_name = sanitize_filename(file.filename or "resume")
    try:
        ext = validate_extension(safe_name)
        result = extract_text(ext, data)
    except (ValueError, DocumentParseError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    settings.ensure_dirs()
    stored_name = generate_stored_filename(safe_name)
    (Path(settings.upload_dir) / stored_name).write_bytes(data)

    session.resume_filename = safe_name
    session.resume_raw_text = result.text
    session.resume_extraction_meta = {
        "quality": result.quality,
        "warnings": result.warnings,
        "page_or_paragraph_count": result.page_or_paragraph_count,
        "stored_as": stored_name,
    }
    # Uploading a new resume invalidates any downstream analysis/generation for this session.
    session.resume_analysis = None
    session.match_analysis = None
    session.generated_resume = None
    session.edited_resume = None

    await db.commit()
    await db.refresh(session)
    return session


@router.post("/{session_id}/jd/text", response_model=SessionDetail)
async def set_jd_text(
    payload: JDTextInput,
    session: TailoringSession = Depends(get_session_or_404),
    db: AsyncSession = Depends(get_db),
) -> TailoringSession:
    if not payload.text.strip():
        raise HTTPException(status_code=422, detail="Job description text is empty")

    session.jd_source = "pasted"
    session.jd_filename = None
    session.jd_raw_text = payload.text
    session.jd_analysis = None
    session.match_analysis = None
    session.generated_resume = None
    session.edited_resume = None

    await db.commit()
    await db.refresh(session)
    return session


@router.post("/{session_id}/jd/upload", response_model=SessionDetail)
async def upload_jd(
    session: TailoringSession = Depends(get_session_or_404),
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> TailoringSession:
    data = await file.read()
    if len(data) > settings.max_upload_size_bytes:
        raise HTTPException(status_code=413, detail=f"File exceeds {settings.max_upload_size_mb}MB limit")

    safe_name = sanitize_filename(file.filename or "job_description")
    try:
        ext = validate_extension(safe_name)
        result = extract_text(ext, data)
    except (ValueError, DocumentParseError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    session.jd_source = "uploaded"
    session.jd_filename = safe_name
    session.jd_raw_text = result.text
    session.jd_analysis = None
    session.match_analysis = None
    session.generated_resume = None
    session.edited_resume = None

    await db.commit()
    await db.refresh(session)
    return session
