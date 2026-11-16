"""
Vision-model resume extraction — DPR §10/§14's originally-specified pipeline
(render resume pages to images, send to a vision-capable model), added this
phase on top of server/main.py's existing pypdf/python-docx TEXT extraction,
which stays as both the default entry point and the fallback.

Why this exists: DPR §10/§14 renders pages to images specifically because
Indian fresher resumes are often multi-column/Canva-style layouts that plain
text extraction mangles (columns get read in the wrong order, tables lose
their structure). server/main.py's own module docstring has documented this
exact gap since the prototype's first resume-upload phase. This module
closes it for PDFs — additively, not as a replacement: server/main.py tries
this FIRST for `.pdf` uploads, and only falls back to its existing
pypdf-based text extraction if this returns None (no vision-capable model
configured, a rendering failure, a malformed LLM response, or any other
error) — never raises into the upload endpoint.

Scope, deliberately narrow: PDFs only. Rasterizing a `.docx` reliably needs
converting it to PDF first (e.g. via LibreOffice headless) — a real,
separate piece of infrastructure this phase doesn't add. `.docx` uploads
keep using server/main.py's existing python-docx text extraction unchanged.
This is a documented scope line, not an oversight.

Rendering uses PyMuPDF (`pymupdf`, the modern import name — `import fitz`
still works but is deprecated as of the installed 1.28.2, confirmed via
this module's own scratch test before writing this, not assumed), which
needs no external system dependency (unlike, say, poppler-utils/pdftoppm) —
a real practical win for a prototype that shouldn't need OS-level packages
installed. Capped at MAX_VISION_PAGES pages (first N only) to bound
per-upload latency/cost on a long resume — the overwhelmingly common case
is a 1-2 page resume, and every page after the first few is unlikely to
carry NEW structured fields worth the extra vision-model tokens.

The JSON output contract below is intentionally identical to server/main.py's
own EXTRACTION_PROMPT — so the candidate-confirmation UI and everything
downstream (InterviewState.resume, question generation, etc.) need zero
changes regardless of which extraction path produced the data. The two
prompts are NOT shared code (this is shared/, server/main.py's prompt stays
in server/ — shared/ must not depend on server/, this repo's existing
layering) — kept in sync by hand, the same "manually kept in sync,
documented" tradeoff HANDOVER.md already accepts for the coding-difficulty
escalation mirror between agent.py and coding_problems.py.

Verified without a real vision-capable API key (none available in this
sandbox): PDF-to-PNG rendering itself was run end-to-end against a real
in-memory PDF (scratch test, deleted after passing) — page count, a real
`Page.get_pixmap()` call, and a real decodable PNG byte stream. The
LLM request path reuses llm_client.complete(role="resume_extraction",
images=[...]) unchanged from Batch 1 — not exercised against a live vision
model here, same "structurally correct, not confirmed live" caveat as the
rest of this prototype's provider integrations.
"""
import json
import logging

logger = logging.getLogger("resume_vision")

MAX_VISION_PAGES = 5
RENDER_DPI = 150  # legible for a vision model without an oversized PNG

VISION_EXTRACTION_PROMPT = """You are extracting structured data from a resume for an interview-prep tool. \
The resume's pages are attached below as images — read them directly, including any multi-column \
layout, tables, or graphical formatting a plain text extraction would mangle. Respond with ONLY a \
JSON object (no markdown fences, no commentary) matching exactly this shape:

{
  "candidate_name": "string or null",
  "declared_stack": "one short phrase, e.g. 'MERN' or 'Python/Django'",
  "projects": [
    {"name": "string", "role": "string or null", "technologies": ["string", ...], "description": "1-2 sentence summary"}
  ],
  "skills": ["string", ...]
}
"""


def render_pdf_pages_to_images(pdf_bytes: bytes, max_pages: int = MAX_VISION_PAGES) -> list[bytes]:
    """Pure-ish (no network I/O) — one PNG per page, first `max_pages` only.
    Raises on a genuinely unreadable/corrupt PDF; the caller
    (extract_via_vision) catches this and returns None rather than letting
    it propagate."""
    import pymupdf

    images: list[bytes] = []
    doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    try:
        for page in doc[:max_pages]:
            pixmap = page.get_pixmap(dpi=RENDER_DPI)
            images.append(pixmap.tobytes("png"))
    finally:
        doc.close()
    return images


def _strip_code_fence(raw: str) -> str:
    """Same fence-stripping behavior as server/main.py's own helper of the
    same shape — duplicated rather than imported for the same shared/-must-
    not-depend-on-server/ layering reason as the prompt above."""
    raw = raw.strip()
    if not raw.startswith("```"):
        return raw
    raw = raw.strip("`")
    if "\n" in raw:
        first_line, rest = raw.split("\n", 1)
        if first_line.strip().lower() in ("json", ""):
            return rest.strip()
    return raw


def validate_extraction_response(data: object) -> list[str]:
    """Pure — mirrors evaluate_session.py's validate_evaluation_response
    style (return a list of error strings, empty = valid) rather than
    raising, so extract_via_vision can log exactly what was wrong before
    falling back. Deliberately loose on `projects`/`skills` shape (a vision
    model omitting an optional sub-field there is a quality issue, not a
    contract violation) — only checks what downstream code actually
    indexes into without a .get() guard."""
    errors: list[str] = []
    if not isinstance(data, dict):
        return ["response is not a JSON object"]
    if "projects" in data and not isinstance(data["projects"], list):
        errors.append("'projects' must be a list")
    if "skills" in data and not isinstance(data["skills"], list):
        errors.append("'skills' must be a list")
    if "declared_stack" in data and data["declared_stack"] is not None and not isinstance(data["declared_stack"], str):
        errors.append("'declared_stack' must be a string or null")
    return errors


async def extract_via_vision(pdf_bytes: bytes, *, organization_id: str | None = None) -> dict | None:
    """Returns the same {candidate_name, declared_stack, projects, skills}
    shape server/main.py's text-based call_llm_extract() already returns, or
    None on ANY failure (missing vision-capable model, rendering error,
    malformed JSON, a validation error) — the caller falls back to text
    extraction in that case, never raises."""
    import llm_client

    try:
        images = render_pdf_pages_to_images(pdf_bytes)
    except Exception:
        logger.warning("PDF-to-image rendering failed — falling back to text extraction", exc_info=True)
        return None

    if not images:
        return None

    try:
        # timeout=90s — a deliberate compromise, not complete()'s 15s
        # default: this call sits on the critical path of an HTTP request a
        # candidate is actively waiting on, so it does NOT wait for the full
        # ~196s this module's own docstring measured for a real local Ollama
        # vision call — 90s bounds the worst case to something a browser
        # request can still plausibly survive, while still giving a real
        # cloud vision model (fast) or a lucky local one a genuine chance to
        # finish. A timeout here falls back to text extraction exactly the
        # same as any other failure — never a hang the candidate is stuck
        # watching.
        result = await llm_client.complete(
            "resume_extraction", VISION_EXTRACTION_PROMPT, images=images,
            max_tokens=800, temperature=0.2, timeout=90.0, organization_id=organization_id,
        )
    except Exception:
        logger.warning("Vision-model resume extraction call failed — falling back to text extraction", exc_info=True)
        return None

    try:
        data = json.loads(_strip_code_fence(result.text))
    except json.JSONDecodeError:
        logger.warning("Vision-model extraction returned non-JSON output — falling back to text extraction")
        return None

    errors = validate_extraction_response(data)
    if errors:
        logger.warning("Vision-model extraction failed validation (%s) — falling back to text extraction", "; ".join(errors))
        return None

    return data
