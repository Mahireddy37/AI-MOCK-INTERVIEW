from fastapi import Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from resume_api.core.config import Settings, get_settings
from resume_api.db.session import get_db
from resume_api.models.session import TailoringSession
from resume_api.services.ai.base import LLMError, LLMProvider
from resume_api.services.ai.factory import get_provider


def get_settings_dep() -> Settings:
    return get_settings()


def get_llm_provider(settings: Settings = Depends(get_settings_dep)) -> LLMProvider:
    try:
        return get_provider(settings)
    except LLMError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


def get_current_user_id(request: Request) -> int:
    """The signed-in host user. The host application authenticates every request to this API
    (see demo-app/resume_mount.py) and records the user id in the ASGI scope."""
    user_id = request.scope.get("host_user_id")
    if user_id is None:
        raise HTTPException(status_code=401, detail="Not signed in")
    return user_id


async def get_session_or_404(
    session_id: str,
    db: AsyncSession = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
) -> TailoringSession:
    result = await db.execute(
        select(TailoringSession).where(TailoringSession.id == session_id, TailoringSession.user_id == user_id)
    )
    session = result.scalar_one_or_none()
    if session is None:
        raise HTTPException(status_code=404, detail=f"Session '{session_id}' not found")
    return session
