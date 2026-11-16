import io

from docx import Document as DocxDocument
from pypdf import PdfReader

from resume_api.schemas.resume import ContactInfo, ExperienceEntry, TailoredResume
from resume_api.services.export_service import export_to_docx, export_to_pdf


def _sample_resume() -> TailoredResume:
    return TailoredResume(
        contact=ContactInfo(name="Jane Doe", email="jane@example.com", phone="555-0100"),
        summary="Senior backend engineer specializing in REST APIs.",
        skills=["Python", "PostgreSQL"],
        experience=[
            ExperienceEntry(
                title="Software Engineer",
                company="Acme Corp",
                start_date="2020",
                end_date="Present",
                is_current=True,
                bullets=["Built REST APIs serving 1M requests/day."],
            )
        ],
        certifications=["AWS Certified Cloud Practitioner"],
    )


def test_pdf_export_is_parseable_and_preserves_key_info():
    pdf_bytes = export_to_pdf(_sample_resume())
    reader = PdfReader(io.BytesIO(pdf_bytes))
    text = "\n".join(page.extract_text() or "" for page in reader.pages)

    assert "Jane Doe" in text
    assert "jane@example.com" in text
    assert "Acme Corp" in text
    assert "1M requests/day" in text
    assert "AWS Certified Cloud Practitioner" in text


def test_docx_export_is_parseable_and_preserves_key_info():
    docx_bytes = export_to_docx(_sample_resume())
    doc = DocxDocument(io.BytesIO(docx_bytes))
    text = "\n".join(p.text for p in doc.paragraphs)

    assert "Jane Doe" in text
    assert "Acme Corp" in text
    assert "REST APIs serving 1M requests/day" in text
    assert "AWS Certified Cloud Practitioner" in text


def test_export_handles_minimal_resume_without_error():
    minimal = TailoredResume(contact=ContactInfo(name="No Sections Yet"))
    assert export_to_pdf(minimal)
    assert export_to_docx(minimal)
