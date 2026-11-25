"""Professional PDF (reportlab) + Word (python-docx) export of an interview report."""
from __future__ import annotations

import io
from datetime import datetime

GREEN = "#16915b"
DARK = "#10362a"
MUTED = "#5b6360"


def _score_band(score: int) -> str:
    return "Strong" if score >= 75 else "Competent" if score >= 55 else "Developing" if score >= 35 else "Needs work"


def build_pdf(report: dict, candidate: str, mode: str) -> bytes:
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.units import mm
    from reportlab.lib import colors
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.platypus import (SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, HRFlowable)

    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, topMargin=18 * mm, bottomMargin=16 * mm,
                            leftMargin=16 * mm, rightMargin=16 * mm, title="Interview Report")
    ss = getSampleStyleSheet()
    h1 = ParagraphStyle("h1", parent=ss["Heading1"], fontSize=20, textColor=colors.HexColor(DARK), spaceAfter=2)
    sub = ParagraphStyle("sub", parent=ss["Normal"], fontSize=9.5, textColor=colors.HexColor(MUTED))
    h2 = ParagraphStyle("h2", parent=ss["Heading2"], fontSize=13, textColor=colors.HexColor(GREEN), spaceBefore=10, spaceAfter=4)
    body = ParagraphStyle("body", parent=ss["Normal"], fontSize=10.5, leading=15, textColor=colors.HexColor("#22"))
    li = ParagraphStyle("li", parent=body, leftIndent=10, bulletIndent=0, spaceAfter=2)
    story = []

    score = int(report.get("score", 0) or 0)
    story.append(Paragraph("Interview Report", h1))
    story.append(Paragraph(f"{candidate or 'Candidate'} &nbsp;·&nbsp; {mode.capitalize()} &nbsp;·&nbsp; "
                           f"{datetime.now().strftime('%d %b %Y, %I:%M %p')}", sub))
    story.append(Spacer(1, 8))
    story.append(HRFlowable(width="100%", thickness=1, color=colors.HexColor("#e5e7e7")))
    story.append(Spacer(1, 8))

    # score band
    band = Table([[Paragraph(f"<b>Overall score</b>", body),
                   Paragraph(f"<font size=22 color='{GREEN}'><b>{score}</b></font>/100 &nbsp; "
                             f"<font color='{MUTED}'>({_score_band(score)})</font>", body)]],
                 colWidths=[70 * mm, 100 * mm])
    band.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                              ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#e7f5ec")),
                              ("BOX", (0, 0), (-1, -1), 0.5, colors.HexColor("#cfe9db")),
                              ("LEFTPADDING", (0, 0), (-1, -1), 12), ("TOPPADDING", (0, 0), (-1, -1), 10),
                              ("BOTTOMPADDING", (0, 0), (-1, -1), 10)]))
    story.append(band)

    story.append(Paragraph("Summary", h2))
    story.append(Paragraph(report.get("summary", "—"), body))
    if report.get("verdict"):
        story.append(Spacer(1, 4))
        story.append(Paragraph(f"<b>Recommendation:</b> {report['verdict']}", body))

    def bullets(title, items):
        story.append(Paragraph(title, h2))
        if items:
            for it in items:
                story.append(Paragraph(f"• {it}", li))
        else:
            story.append(Paragraph("—", body))

    bullets("Strengths", report.get("strengths", []))
    bullets("Areas to improve", report.get("improvements", []))

    integ = report.get("integrity", {}) or {}
    story.append(Paragraph("Integrity observations", h2))
    if integ.get("clean", True):
        story.append(Paragraph("No suspicious activity detected.", body))
    else:
        for f in integ.get("flags", []):
            story.append(Paragraph(f"• {f}", li))
    story.append(Paragraph("<font size=8 color='#9aa09d'>Observations for human review only — not a cheating verdict.</font>", body))

    cr = report.get("coding_result")
    if cr:
        story.append(Paragraph("Coding result", h2))
        story.append(Paragraph(f"{cr.get('title','Problem')}: {cr.get('status','')} — "
                               f"{cr.get('passed',0)}/{cr.get('total',0)} tests passed.", body))

    tr = report.get("transcript", []) or []
    if tr:
        from reportlab.graphics.shapes import Drawing, Rect, String
        story.append(Paragraph("Per-question scores", h2))
        row_h, label_w, bar_w = 15, 22, 120 * mm
        dr = Drawing(170 * mm, len(tr) * row_h + 4)
        for i, t in enumerate(tr):
            sc = t.get("score")
            val = max(0, min(100, int(sc))) if isinstance(sc, (int, float)) else 0
            y = (len(tr) - 1 - i) * row_h + 3
            dr.add(String(0, y + 2, f"Q{i + 1}", fontSize=8.5, fillColor=colors.HexColor(MUTED)))
            dr.add(Rect(label_w, y, bar_w, 9, fillColor=colors.HexColor("#eef1f0"), strokeColor=None))
            if val:
                dr.add(Rect(label_w, y, bar_w * val / 100, 9, fillColor=colors.HexColor(GREEN), strokeColor=None))
            dr.add(String(label_w + bar_w + 6, y + 1, f"{val}/100" if isinstance(sc, (int, float)) else "-",
                          fontSize=8.5, fillColor=colors.HexColor(DARK)))
        story.append(dr)

    story.append(Paragraph("Questions &amp; answers", h2))
    rows = [["#", "Question", "Answer", "Score"]]
    for i, t in enumerate(report.get("transcript", []), 1):
        rows.append([str(i),
                     Paragraph(("[Coding] " if t.get("type") == "coding" else "") + str(t.get("question", "")), body),
                     Paragraph(str(t.get("answer", "") or "(no answer)"), body),
                     str(t.get("score", 0) if t.get("score") is not None else "-")])
    qa = Table(rows, colWidths=[8 * mm, 80 * mm, 70 * mm, 14 * mm], repeatRows=1)
    qa.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor(DARK)),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTSIZE", (0, 0), (-1, -1), 9), ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#e5e7e7")),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f6faf7")]),
        ("TOPPADDING", (0, 0), (-1, -1), 5), ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 6), ("RIGHTPADDING", (0, 0), (-1, -1), 6)]))
    story.append(qa)

    doc.build(story)
    return buf.getvalue()


def build_docx(report: dict, candidate: str, mode: str) -> bytes:
    from docx import Document
    from docx.shared import Pt, RGBColor, Inches
    from docx.enum.text import WD_ALIGN_PARAGRAPH

    d = Document()
    styles = d.styles["Normal"]
    styles.font.name = "Calibri"
    styles.font.size = Pt(10.5)

    title = d.add_heading("Interview Report", level=0)
    for r in title.runs:
        r.font.color.rgb = RGBColor(0x10, 0x36, 0x2A)
    meta = d.add_paragraph()
    mr = meta.add_run(f"{candidate or 'Candidate'} · {mode.capitalize()} · {datetime.now().strftime('%d %b %Y, %I:%M %p')}")
    mr.font.color.rgb = RGBColor(0x5B, 0x63, 0x60); mr.font.size = Pt(9.5)

    score = int(report.get("score", 0) or 0)
    p = d.add_paragraph()
    run = p.add_run(f"Overall score: {score}/100  ({_score_band(score)})")
    run.bold = True; run.font.size = Pt(14); run.font.color.rgb = RGBColor(0x16, 0x91, 0x5B)

    def section(title):
        h = d.add_heading(title, level=1)
        for r in h.runs:
            r.font.color.rgb = RGBColor(0x16, 0x91, 0x5B); r.font.size = Pt(13)

    section("Summary")
    d.add_paragraph(report.get("summary", "—"))
    if report.get("verdict"):
        vp = d.add_paragraph(); vp.add_run("Recommendation: ").bold = True; vp.add_run(report["verdict"])

    section("Strengths")
    for it in report.get("strengths", []) or ["—"]:
        d.add_paragraph(it, style="List Bullet")
    section("Areas to improve")
    for it in report.get("improvements", []) or ["—"]:
        d.add_paragraph(it, style="List Bullet")

    section("Integrity observations")
    integ = report.get("integrity", {}) or {}
    if integ.get("clean", True):
        d.add_paragraph("No suspicious activity detected.")
    else:
        for f in integ.get("flags", []):
            d.add_paragraph(f, style="List Bullet")
    note = d.add_paragraph(); nr = note.add_run("Observations for human review only — not a cheating verdict.")
    nr.font.size = Pt(8); nr.font.color.rgb = RGBColor(0x9A, 0xA0, 0x9D)

    cr = report.get("coding_result")
    if cr:
        section("Coding result")
        d.add_paragraph(f"{cr.get('title','Problem')}: {cr.get('status','')} — {cr.get('passed',0)}/{cr.get('total',0)} tests passed.")

    tr = report.get("transcript", []) or []
    if tr:
        section("Per-question scores")
        for i, t in enumerate(tr, 1):
            sc = t.get("score")
            val = max(0, min(100, int(sc))) if isinstance(sc, (int, float)) else 0
            d.add_paragraph(f"Q{i}  {'█' * round(val / 5)}{'░' * (20 - round(val / 5))}  "
                            f"{str(val) + '/100' if isinstance(sc, (int, float)) else '-'}")

    section("Questions & answers")
    table = d.add_table(rows=1, cols=4); table.style = "Light Grid Accent 1"
    hdr = table.rows[0].cells
    hdr[0].text, hdr[1].text, hdr[2].text, hdr[3].text = "#", "Question", "Answer", "Score"
    for i, t in enumerate(tr, 1):
        c = table.add_row().cells
        c[0].text = str(i)
        c[1].text = ("[Coding] " if t.get("type") == "coding" else "") + str(t.get("question", ""))
        c[2].text = str(t.get("answer", "") or "(no answer)")
        c[3].text = str(t.get("score", 0) if t.get("score") is not None else "-")

    buf = io.BytesIO(); d.save(buf); return buf.getvalue()
