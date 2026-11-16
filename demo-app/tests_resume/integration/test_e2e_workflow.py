import io

from docx import Document


def _resume_docx_bytes() -> bytes:
    doc = Document()
    doc.add_paragraph("Jordan Rivera")
    doc.add_paragraph("jordan.rivera.demo@example.com | (555) 123-4567 | Austin, TX")
    doc.add_paragraph("PROFESSIONAL SUMMARY")
    doc.add_paragraph("Backend-focused software engineer with 5 years of experience.")
    doc.add_paragraph("EXPERIENCE")
    doc.add_paragraph("Software Engineer, Northwind Logistics")
    doc.add_paragraph("Built backend services using Node to manage shipment tracking.")
    buffer = io.BytesIO()
    doc.save(buffer)
    return buffer.getvalue()


async def test_full_tailoring_workflow(app_and_client):
    _, client = app_and_client

    # 1. Create session
    resp = await client.post("/api/sessions")
    assert resp.status_code == 200
    session = resp.json()
    session_id = session["id"]

    # 2. Upload resume
    files = {"file": ("resume.docx", _resume_docx_bytes(), "application/vnd.openxmlformats-officedocument.wordprocessingml.document")}
    resp = await client.post(f"/api/sessions/{session_id}/resume", files=files)
    assert resp.status_code == 200
    detail = resp.json()
    assert "Jordan Rivera" in detail["resume_raw_text"]
    assert detail["resume_extraction_meta"]["quality"] in {"fair", "good", "poor"}

    # 3. Provide JD text
    resp = await client.post(f"/api/sessions/{session_id}/jd/text", json={"text": "Senior Backend Engineer needing Node.js and PostgreSQL."})
    assert resp.status_code == 200
    assert "Node.js" in resp.json()["jd_raw_text"]

    # 4. Run analysis
    resp = await client.post(f"/api/sessions/{session_id}/analyze")
    assert resp.status_code == 200
    analyzed = resp.json()
    assert analyzed["resume_analysis"]["contact"]["name"] == "Jordan Rivera"
    assert analyzed["jd_analysis"]["job_title"] == "Senior Backend Engineer"
    assert analyzed["match_analysis"]["matched"] or analyzed["match_analysis"]["partially_matched"]

    # 5. Generate tailored resume
    resp = await client.post(f"/api/sessions/{session_id}/generate")
    assert resp.status_code == 200
    generated = resp.json()
    assert generated["generated_resume"]["summary"]
    assert generated["factuality_report"]["checked_items"] > 0
    assert generated["ats_validation_generated"]["overall_compatibility_score"] >= 0

    # 6. Get diff view
    resp = await client.get(f"/api/sessions/{session_id}/diff")
    assert resp.status_code == 200
    diff = resp.json()
    assert "sections" in diff
    assert "keyword_changes" in diff

    # 7. Get ATS analysis
    resp = await client.get(f"/api/sessions/{session_id}/ats")
    assert resp.status_code == 200
    ats = resp.json()
    assert ats["original"] is not None
    assert ats["generated"] is not None

    # 8. Edit resume
    edited = generated["edited_resume"]
    edited["summary"] = "Edited summary for testing."
    resp = await client.put(f"/api/sessions/{session_id}/edited-resume", json={"edited_resume": edited})
    assert resp.status_code == 200
    assert resp.json()["edited_resume"]["summary"] == "Edited summary for testing."

    # 9. Targeted regeneration of summary
    resp = await client.post(f"/api/sessions/{session_id}/regenerate", json={"target": "summary"})
    assert resp.status_code == 200
    assert resp.json()["edited_resume"]["summary"]

    # 10. Export PDF and DOCX
    resp = await client.get(f"/api/sessions/{session_id}/export/pdf")
    assert resp.status_code == 200
    assert resp.headers["content-type"] == "application/pdf"
    assert len(resp.content) > 500

    resp = await client.get(f"/api/sessions/{session_id}/export/docx")
    assert resp.status_code == 200
    assert len(resp.content) > 500

    # 11. Dashboard: list + reopen session
    resp = await client.get("/api/sessions")
    assert resp.status_code == 200
    assert any(s["id"] == session_id for s in resp.json())

    resp = await client.get(f"/api/sessions/{session_id}")
    assert resp.status_code == 200
    assert resp.json()["id"] == session_id

    # 12. Delete session
    resp = await client.delete(f"/api/sessions/{session_id}")
    assert resp.status_code == 204


async def test_demo_session_creates_prefilled_data(app_and_client):
    _, client = app_and_client
    resp = await client.post("/api/sessions/demo")
    assert resp.status_code == 200
    session_id = resp.json()["id"]

    resp = await client.get(f"/api/sessions/{session_id}")
    detail = resp.json()
    assert detail["resume_raw_text"]
    assert detail["jd_raw_text"]


async def test_analysis_requires_resume_and_jd(app_and_client):
    _, client = app_and_client
    resp = await client.post("/api/sessions")
    session_id = resp.json()["id"]

    resp = await client.post(f"/api/sessions/{session_id}/analyze")
    assert resp.status_code == 422


async def test_invalid_file_type_rejected(app_and_client):
    _, client = app_and_client
    resp = await client.post("/api/sessions")
    session_id = resp.json()["id"]

    files = {"file": ("resume.txt", b"plain text resume", "text/plain")}
    resp = await client.post(f"/api/sessions/{session_id}/resume", files=files)
    assert resp.status_code == 422
