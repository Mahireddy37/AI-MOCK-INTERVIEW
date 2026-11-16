from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response

from resume_api.api.deps import get_session_or_404
from resume_api.models.session import TailoringSession
from resume_api.schemas.resume import TailoredResume
from resume_api.services.export_service import export_to_docx, export_to_pdf

router = APIRouter(prefix="/api/sessions", tags=["export"])


def _resume_to_export(session: TailoringSession) -> TailoredResume:
    data = session.edited_resume or session.generated_resume
    if not data:
        raise HTTPException(status_code=422, detail="Generate a tailored resume before exporting")
    return TailoredResume.model_validate(data)


@router.get("/{session_id}/export/pdf")
async def export_pdf(session: TailoringSession = Depends(get_session_or_404)) -> Response:
    resume = _resume_to_export(session)
    pdf_bytes = export_to_pdf(resume)
    filename = f"{(resume.contact.name or 'resume').replace(' ', '_')}_tailored.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/{session_id}/export/docx")
async def export_docx(session: TailoringSession = Depends(get_session_or_404)) -> Response:
    resume = _resume_to_export(session)
    docx_bytes = export_to_docx(resume)
    filename = f"{(resume.contact.name or 'resume').replace(' ', '_')}_tailored.docx"
    return Response(
        content=docx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
