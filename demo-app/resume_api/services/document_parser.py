"""Document text extraction for uploaded resumes/JDs. Add new formats by adding a parser here
and registering its extension in PARSERS — nothing else in the pipeline needs to change."""

import io
import re
from dataclasses import dataclass, field

import pdfplumber
from docx import Document as DocxDocument
from pypdf import PdfReader

_CONTROL_CHAR_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
_ALPHA_RUN_RE = re.compile(r"[A-Za-z]+")
# A conservative, unambiguous-artifact punctuation set — deliberately excludes '-' (legitimate
# double-hyphen dashes are common in resumes) and digits (a repeated-digit run, e.g. a year like
# "1122", is plausibly real data, not a rendering artifact).
_PUNCT_RUN_RE = re.compile(r"[.:()&]+")


def _is_doubled_run(run: str) -> bool:
    """True if every character in `run` is immediately repeated, e.g. 'VVeenn' for 'Ven'."""
    if len(run) < 2 or len(run) % 2 != 0:
        return False
    return all(run[i] == run[i + 1] for i in range(0, len(run), 2))


def _undouble_fake_bold(text: str) -> str:
    """Some PDF templates render 'bold' headings by drawing each glyph twice at a tiny offset
    instead of using a real bold font. pdfplumber then extracts every character twice, turning
    'Venkat' into 'VVeennkkaatt' (and 'B.Tech' into 'BB..TTeecchh'). Body text in the same document
    is usually unaffected, so this collapses only the individual runs — letters and a conservative
    set of punctuation, checked separately since a doubled heading's punctuation can be adjacent to
    normal, non-doubled words — that match the doubled pattern, leaving digits and everything else
    untouched.
    """

    def collapse(match: re.Match) -> str:
        run = match.group(0)
        return run[0::2] if _is_doubled_run(run) else run

    text = _ALPHA_RUN_RE.sub(collapse, text)
    return _PUNCT_RUN_RE.sub(collapse, text)


def _clean_extracted_text(text: str) -> str:
    text = _CONTROL_CHAR_RE.sub("", text)
    return _undouble_fake_bold(text)


@dataclass
class ExtractionResult:
    text: str
    page_or_paragraph_count: int
    warnings: list[str] = field(default_factory=list)

    @property
    def quality(self) -> str:
        """Rough heuristic used to warn the user before we generate from a poor extraction."""
        stripped = self.text.strip()
        if not stripped:
            return "empty"
        word_count = len(stripped.split())
        if word_count < 40:
            return "poor"
        if word_count < 100 or self.warnings:
            return "fair"
        return "good"


class DocumentParseError(Exception):
    pass


def _parse_pdf(data: bytes) -> ExtractionResult:
    warnings: list[str] = []
    text_parts: list[str] = []
    page_count = 0
    try:
        with pdfplumber.open(io.BytesIO(data)) as pdf:
            page_count = len(pdf.pages)
            for page in pdf.pages:
                page_text = page.extract_text() or ""
                text_parts.append(page_text)
    except Exception as exc:  # pdfplumber can choke on malformed PDFs
        raise DocumentParseError(f"Could not parse PDF: {exc}") from exc

    text = "\n".join(text_parts).strip()

    if not text:
        # Fall back to pypdf in case pdfplumber missed embedded text streams.
        try:
            reader = PdfReader(io.BytesIO(data))
            page_count = page_count or len(reader.pages)
            text = "\n".join((p.extract_text() or "") for p in reader.pages).strip()
        except Exception:
            pass

    text = _clean_extracted_text(text)

    if not text:
        warnings.append(
            "No selectable text could be extracted. The PDF may be a scanned image without OCR."
        )

    return ExtractionResult(text=text, page_or_paragraph_count=page_count, warnings=warnings)


def _parse_docx(data: bytes) -> ExtractionResult:
    try:
        doc = DocxDocument(io.BytesIO(data))
    except Exception as exc:
        raise DocumentParseError(f"Could not parse DOCX: {exc}") from exc

    warnings: list[str] = []
    paragraphs = [p.text for p in doc.paragraphs if p.text.strip()]

    # Tables commonly hold resume content too (e.g. skills tables) — include their text.
    table_lines: list[str] = []
    for table in doc.tables:
        for row in table.rows:
            cells = [c.text.strip() for c in row.cells if c.text.strip()]
            if cells:
                table_lines.append(" | ".join(cells))
    if table_lines:
        warnings.append(
            "Content was found inside tables; verify it was interpreted correctly below."
        )

    text = _CONTROL_CHAR_RE.sub("", "\n".join(paragraphs + table_lines).strip())
    if not text:
        warnings.append("No text content found in the document.")

    return ExtractionResult(
        text=text, page_or_paragraph_count=len(doc.paragraphs), warnings=warnings
    )


PARSERS = {
    ".pdf": _parse_pdf,
    ".docx": _parse_docx,
}


def extract_text(filename_ext: str, data: bytes) -> ExtractionResult:
    parser = PARSERS.get(filename_ext.lower())
    if parser is None:
        raise DocumentParseError(f"No parser registered for extension '{filename_ext}'")
    if not data:
        raise DocumentParseError("Uploaded file is empty")
    return parser(data)
