"""Export the final (possibly user-edited) tailored resume to ATS-friendly PDF/DOCX.

Both exports use a single-column layout, standard section headings, consistent bullet
formatting, and no tables/images/text boxes — the same principles the ATS validator checks for.
"""

import io
import os
from xml.sax.saxutils import escape

import reportlab
from docx import Document
from docx.shared import Pt
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer

from resume_api.schemas.resume import TailoredResume

# ---------------------------------------------------------------------------
# Unicode-safe PDF fonts.
#
# reportlab's built-in Helvetica is a Type 1 font limited to Latin-1, so any
# Unicode character the resume text contains (smart quotes, en/em dashes, the
# envelope/phone symbols models love to add to contact lines, etc.) renders as
# a ".notdef" box -- the "black dots" in the exported PDF. We instead embed the
# Bitstream Vera Sans TrueType family that ships *with* reportlab (so there is
# no external font dependency and it stays portable), and sanitize anything
# even that font cannot draw. The result is a clean PDF with no missing-glyph
# boxes.
# ---------------------------------------------------------------------------

_FONT = "ResumeSans"
_FONT_BOLD = "ResumeSans-Bold"
_FONT_ITALIC = "ResumeSans-Italic"
_FONT_BOLD_ITALIC = "ResumeSans-BoldItalic"

_FONTS_DIR = os.path.join(os.path.dirname(reportlab.__file__), "fonts")
_FONT_FILES = {
    _FONT: "Vera.ttf",
    _FONT_BOLD: "VeraBd.ttf",
    _FONT_ITALIC: "VeraIt.ttf",
    _FONT_BOLD_ITALIC: "VeraBI.ttf",
}

_fonts_ready = False
_supported_codepoints: frozenset[int] = frozenset()

# Characters the embedded font lacks but that commonly appear in model output,
# mapped to safe ASCII (or an empty string to drop them). Anything not listed
# and not in the font's cmap is dropped so it can never render as a black box.
_CHAR_REPLACEMENTS = {
    "✉": "",       # ✉ envelope
    "☎": "",       # ☎ telephone
    "✆": "",       # ✆ telephone location
    "\U0001f4e7": "",   # 📧 e-mail
    "\U0001f4f1": "",   # 📱 mobile phone
    "\U0001f4de": "",   # 📞 telephone receiver
    "\U0001f30d": "",   # 🌍 globe
    "•": "•",  # • bullet (kept; Vera has it)
    "●": "•", "▪": "•", "⁃": "•", "∙": "•",
    "‐": "-", "‑": "-", "‒": "-",  # hyphen / non-breaking hyphen / figure dash
    "→": "->", "←": "<-", "⇒": "=>",
    "✓": "-", "✔": "-", "☑": "-",  # ✓ ✔ ☑ check marks
    " ": " ", " ": " ", " ": " ", " ": " ",  # odd spaces
    "​": "", "‌": "", "‍": "", "﻿": "",       # zero-width
    "️": "", "︎": "",                                   # variation selectors
}


def _ensure_fonts() -> None:
    global _fonts_ready, _supported_codepoints
    if _fonts_ready:
        return
    for name, filename in _FONT_FILES.items():
        path = os.path.join(_FONTS_DIR, filename)
        if name not in pdfmetrics.getRegisteredFontNames():
            pdfmetrics.registerFont(TTFont(name, path))
    pdfmetrics.registerFontFamily(
        _FONT, normal=_FONT, bold=_FONT_BOLD, italic=_FONT_ITALIC, boldItalic=_FONT_BOLD_ITALIC
    )
    regular = TTFont(_FONT, os.path.join(_FONTS_DIR, _FONT_FILES[_FONT]))
    _supported_codepoints = frozenset(regular.face.charToGlyph.keys())
    _fonts_ready = True


def _clean(text: str) -> str:
    """Drop or down-map any character the embedded font cannot render, so the
    PDF never shows a missing-glyph box."""
    if not text:
        return ""
    out: list[str] = []
    for ch in text:
        if ch in _CHAR_REPLACEMENTS:
            out.append(_CHAR_REPLACEMENTS[ch])
        elif ch in "\n\t" or ord(ch) in _supported_codepoints:
            out.append(ch)
        # otherwise: unsupported glyph -> dropped
    return "".join(out).strip()


def _safe(text: str) -> str:
    """Sanitize for the embedded font, then XML-escape for reportlab markup."""
    return escape(_clean(text))

SECTION_TITLES = {
    "summary": "Professional Summary",
    "skills": "Skills",
    "experience": "Experience",
    "projects": "Projects",
    "education": "Education",
    "certifications": "Certifications",
    "awards": "Awards",
}


def _contact_line(resume: TailoredResume) -> str:
    c = resume.contact
    parts = [p for p in [c.email, c.phone, c.location, c.linkedin, c.github, c.portfolio] if p]
    return " | ".join(parts)


def _date_range(start: str | None, end: str | None, is_current: bool) -> str:
    end_label = "Present" if is_current else (end or "")
    if start and end_label:
        return f"{start} - {end_label}"
    return start or end_label or ""


def export_to_pdf(resume: TailoredResume) -> bytes:
    _ensure_fonts()

    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=LETTER,
        leftMargin=0.75 * inch,
        rightMargin=0.75 * inch,
        topMargin=0.6 * inch,
        bottomMargin=0.6 * inch,
        title=_clean(resume.contact.name or "") or "Resume",
    )

    styles = getSampleStyleSheet()
    name_style = ParagraphStyle("NameStyle", parent=styles["Heading1"], fontSize=18, spaceAfter=2, fontName=_FONT_BOLD)
    contact_style = ParagraphStyle("ContactStyle", parent=styles["Normal"], fontSize=9.5, spaceAfter=10, textColor="#333333", fontName=_FONT)
    heading_style = ParagraphStyle(
        "SectionHeading", parent=styles["Heading2"], fontSize=12, spaceBefore=10, spaceAfter=4,
        fontName=_FONT_BOLD, textColor="#111111",
    )
    subheading_style = ParagraphStyle("SubHeading", parent=styles["Normal"], fontSize=10.5, fontName=_FONT_BOLD, spaceAfter=0)
    meta_style = ParagraphStyle("Meta", parent=styles["Normal"], fontSize=9.5, textColor="#444444", spaceAfter=3, fontName=_FONT)
    body_style = ParagraphStyle("Body", parent=styles["Normal"], fontSize=10, leading=13, spaceAfter=2, fontName=_FONT)
    bullet_style = ParagraphStyle("Bullet", parent=body_style, leftIndent=12, bulletIndent=0, fontName=_FONT)

    def _bullet(text: str, style: ParagraphStyle = bullet_style) -> Paragraph:
        return Paragraph(f"• {_safe(text)}", style)

    story = []
    if resume.contact.name:
        story.append(Paragraph(_safe(resume.contact.name), name_style))
    contact_line = _contact_line(resume)
    if _clean(contact_line):
        story.append(Paragraph(_safe(contact_line), contact_style))

    for section in resume.section_order:
        title = SECTION_TITLES.get(section, section.title())

        if section == "summary" and resume.summary:
            story.append(Paragraph(_safe(title), heading_style))
            story.append(Paragraph(_safe(resume.summary), body_style))

        elif section == "skills" and (resume.skills or resume.technical_skills):
            story.append(Paragraph(_safe(title), heading_style))
            all_skills = resume.technical_skills + [s for s in resume.skills if s not in resume.technical_skills]
            story.append(Paragraph(" • ".join(_safe(s) for s in all_skills), body_style))

        elif section == "experience" and resume.experience:
            story.append(Paragraph(_safe(title), heading_style))
            for exp in resume.experience:
                header = " - ".join(p for p in [exp.title, exp.company] if p)
                if header:
                    story.append(Paragraph(_safe(header), subheading_style))
                meta = " | ".join(p for p in [exp.location, _date_range(exp.start_date, exp.end_date, exp.is_current)] if p)
                if meta:
                    story.append(Paragraph(_safe(meta), meta_style))
                for bullet in exp.bullets:
                    story.append(_bullet(bullet))
                story.append(Spacer(1, 6))

        elif section == "projects" and resume.projects:
            story.append(Paragraph(_safe(title), heading_style))
            for proj in resume.projects:
                if proj.name:
                    story.append(Paragraph(_safe(proj.name), subheading_style))
                if proj.technologies:
                    story.append(Paragraph(_safe(", ".join(proj.technologies)), meta_style))
                if proj.description:
                    story.append(Paragraph(_safe(proj.description), body_style))
                for bullet in proj.bullets:
                    story.append(_bullet(bullet))
                story.append(Spacer(1, 6))

        elif section == "education" and resume.education:
            story.append(Paragraph(_safe(title), heading_style))
            for edu in resume.education:
                header = " - ".join(p for p in [edu.degree, edu.institution] if p)
                if header:
                    story.append(Paragraph(_safe(header), subheading_style))
                meta = " | ".join(p for p in [edu.location, _date_range(edu.start_date, edu.end_date, False)] if p)
                if meta:
                    story.append(Paragraph(_safe(meta), meta_style))
                for d in edu.details:
                    story.append(_bullet(d))

        elif section == "certifications" and resume.certifications:
            story.append(Paragraph(_safe(title), heading_style))
            for c in resume.certifications:
                story.append(_bullet(c))

        elif section == "awards" and resume.awards:
            story.append(Paragraph(_safe(title), heading_style))
            for a in resume.awards:
                story.append(_bullet(a))

    for section_name, lines in resume.other_sections.items():
        story.append(Paragraph(_safe(section_name.title()), heading_style))
        for line in lines:
            story.append(Paragraph(_safe(line), body_style))

    doc.build(story)
    return buffer.getvalue()


def export_to_docx(resume: TailoredResume) -> bytes:
    doc = Document()

    style = doc.styles["Normal"]
    style.font.name = "Calibri"
    style.font.size = Pt(10.5)

    if resume.contact.name:
        heading = doc.add_paragraph()
        run = heading.add_run(resume.contact.name)
        run.bold = True
        run.font.size = Pt(18)

    contact_line = _contact_line(resume)
    if contact_line:
        p = doc.add_paragraph(contact_line)
        p.runs[0].font.size = Pt(9.5)

    def add_heading(text: str) -> None:
        h = doc.add_heading(text, level=2)
        for run in h.runs:
            run.font.size = Pt(12)

    def add_bullet(text: str) -> None:
        doc.add_paragraph(text, style="List Bullet")

    for section in resume.section_order:
        title = SECTION_TITLES.get(section, section.title())

        if section == "summary" and resume.summary:
            add_heading(title)
            doc.add_paragraph(resume.summary)

        elif section == "skills" and (resume.skills or resume.technical_skills):
            add_heading(title)
            all_skills = resume.technical_skills + [s for s in resume.skills if s not in resume.technical_skills]
            doc.add_paragraph(" | ".join(all_skills))

        elif section == "experience" and resume.experience:
            add_heading(title)
            for exp in resume.experience:
                header = " - ".join(p for p in [exp.title, exp.company] if p)
                if header:
                    p = doc.add_paragraph()
                    p.add_run(header).bold = True
                meta = " | ".join(p for p in [exp.location, _date_range(exp.start_date, exp.end_date, exp.is_current)] if p)
                if meta:
                    doc.add_paragraph(meta).runs[0].italic = True
                for bullet in exp.bullets:
                    add_bullet(bullet)

        elif section == "projects" and resume.projects:
            add_heading(title)
            for proj in resume.projects:
                if proj.name:
                    p = doc.add_paragraph()
                    p.add_run(proj.name).bold = True
                if proj.technologies:
                    doc.add_paragraph(", ".join(proj.technologies)).runs[0].italic = True
                if proj.description:
                    doc.add_paragraph(proj.description)
                for bullet in proj.bullets:
                    add_bullet(bullet)

        elif section == "education" and resume.education:
            add_heading(title)
            for edu in resume.education:
                header = " - ".join(p for p in [edu.degree, edu.institution] if p)
                if header:
                    p = doc.add_paragraph()
                    p.add_run(header).bold = True
                meta = " | ".join(p for p in [edu.location, _date_range(edu.start_date, edu.end_date, False)] if p)
                if meta:
                    doc.add_paragraph(meta).runs[0].italic = True
                for d in edu.details:
                    add_bullet(d)

        elif section == "certifications" and resume.certifications:
            add_heading(title)
            for c in resume.certifications:
                add_bullet(c)

        elif section == "awards" and resume.awards:
            add_heading(title)
            for a in resume.awards:
                add_bullet(a)

    for section_name, lines in resume.other_sections.items():
        add_heading(section_name.title())
        for line in lines:
            doc.add_paragraph(line)

    buffer = io.BytesIO()
    doc.save(buffer)
    return buffer.getvalue()
