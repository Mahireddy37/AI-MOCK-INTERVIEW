from fastapi import APIRouter, Depends, HTTPException

from resume_api.api.deps import get_session_or_404
from resume_api.models.session import TailoringSession
from resume_api.schemas.changes import ChangeSet
from resume_api.services.diff_service import build_bullet_diffs, group_by_section

router = APIRouter(prefix="/api/sessions", tags=["comparison"])


@router.get("/{session_id}/diff")
async def get_diff(session: TailoringSession = Depends(get_session_or_404)) -> dict:
    if not session.change_set:
        raise HTTPException(status_code=422, detail="Generate a tailored resume before viewing the diff")

    change_set = ChangeSet.model_validate(session.change_set)
    bullet_diffs = build_bullet_diffs(change_set)
    sections = group_by_section(bullet_diffs)

    return {
        "bullet_diffs": [d.model_dump() for d in bullet_diffs],
        "sections": [s.model_dump() for s in sections],
        "keyword_changes": change_set.keyword_changes.model_dump(),
    }


@router.get("/{session_id}/ats")
async def get_ats(session: TailoringSession = Depends(get_session_or_404)) -> dict:
    return {
        "original": session.ats_validation_original,
        "generated": session.ats_validation_generated,
    }
