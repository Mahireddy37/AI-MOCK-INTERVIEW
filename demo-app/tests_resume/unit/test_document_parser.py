import io

import pytest
from docx import Document
from reportlab.lib.pagesizes import LETTER
from reportlab.pdfgen import canvas

from resume_api.services.document_parser import DocumentParseError, _clean_extracted_text, extract_text


def _make_pdf_bytes(text: str) -> bytes:
    buffer = io.BytesIO()
    c = canvas.Canvas(buffer, pagesize=LETTER)
    for i, line in enumerate(text.splitlines()):
        c.drawString(72, 720 - i * 14, line)
    c.showPage()
    c.save()
    return buffer.getvalue()


def _make_docx_bytes(paragraphs: list[str]) -> bytes:
    doc = Document()
    for p in paragraphs:
        doc.add_paragraph(p)
    buffer = io.BytesIO()
    doc.save(buffer)
    return buffer.getvalue()


def test_extract_valid_pdf():
    pdf_bytes = _make_pdf_bytes("Jane Doe\nSoftware Engineer\nPython, SQL, Docker")
    result = extract_text(".pdf", pdf_bytes)
    assert "Jane Doe" in result.text
    assert result.quality in {"fair", "poor", "good"}
    assert result.page_or_paragraph_count == 1


def test_extract_valid_docx():
    docx_bytes = _make_docx_bytes(["Jane Doe", "Software Engineer", "Python, SQL, Docker"])
    result = extract_text(".docx", docx_bytes)
    assert "Jane Doe" in result.text
    assert result.quality == "poor"  # short content triggers a quality warning path


def test_extract_docx_with_enough_words_is_good_quality():
    long_para = " ".join(["word"] * 150)
    docx_bytes = _make_docx_bytes(["Jane Doe", long_para])
    result = extract_text(".docx", docx_bytes)
    assert result.quality == "good"


def test_invalid_extension_raises():
    with pytest.raises(DocumentParseError):
        extract_text(".txt", b"hello")  # not a registered parser


def test_corrupted_docx_raises_parse_error():
    with pytest.raises(DocumentParseError):
        extract_text(".docx", b"this is not a real docx file")


def test_corrupted_pdf_raises_parse_error():
    with pytest.raises(DocumentParseError):
        extract_text(".pdf", b"%PDF-1.4 not actually valid pdf content !!!")


def test_empty_file_raises():
    with pytest.raises(DocumentParseError):
        extract_text(".pdf", b"")


def test_empty_docx_reports_warning():
    docx_bytes = _make_docx_bytes([])
    result = extract_text(".docx", docx_bytes)
    assert result.quality == "empty"
    assert result.warnings


def test_fake_bold_doubled_letters_are_collapsed():
    # Real artifact from a "fake bold via double-drawn glyphs" PDF template.
    garbled = "VVeennkkaatt VViikkrraamm MMaammmmiiddii\n EEdduuccaattiioonn\nB..Tech in Computer Science"
    cleaned = _clean_extracted_text(garbled)
    assert "Venkat Vikram Mammidi" in cleaned
    assert "Education" in cleaned
    assert "B.Tech" in cleaned


def test_undoubling_does_not_touch_normal_text():
    normal = "Curious and enthusiastic full stack developer with a strong interest in DevOps."
    assert _clean_extracted_text(normal) == normal


def test_undoubling_does_not_touch_numbers_or_email():
    text = "venkatvikram.mammidi@gmail.com | +91 9052342233, born 2022"
    cleaned = _clean_extracted_text(text)
    assert "venkatvikram.mammidi@gmail.com" in cleaned
    assert "+91 9052342233" in cleaned
    assert "2022" in cleaned


def test_undoubling_collapses_doubled_punctuation():
    assert _clean_extracted_text("Frontend::") == "Frontend:"
    assert _clean_extracted_text("((Unpaid))") == "(Unpaid)"
    assert _clean_extracted_text("Tools && OS") == "Tools & OS"


def test_control_characters_are_stripped():
    assert _clean_extracted_text("\x00\x00 Career Objective") == " Career Objective"
