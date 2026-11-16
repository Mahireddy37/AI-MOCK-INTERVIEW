from fastapi import APIRouter, Depends

from resume_api.api.deps import get_settings_dep
from resume_api.core.config import Settings

router = APIRouter(prefix="/api", tags=["meta"])


@router.get("/config")
async def get_public_config(settings: Settings = Depends(get_settings_dep)) -> dict:
    """Non-secret config the frontend needs. Never expose API keys here."""
    return {
        "ai_provider": settings.ai_provider,
        "max_upload_size_mb": settings.max_upload_size_mb,
        "supported_formats": [".pdf", ".docx"],
    }


@router.get("/health")
async def health() -> dict:
    return {"status": "ok"}
