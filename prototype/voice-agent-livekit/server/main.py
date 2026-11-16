"""
Token minting + resume upload/extraction for the prototype frontend.

Resume flow (see PLAN.md §10 for the production version):
  upload .pdf/.docx -> try vision-model extraction first for PDFs (shared/
  resume_vision.py, end-to-end buildout phase) -> falls back to raw text
  extraction (pypdf / python-docx) on any failure -> LLM extraction call
  (OpenRouter) for the text path -> structured {name, declared_stack,
  projects, skills} -> held in memory -> fetched by the voice agent
  (agent/agent.py) at session start.

Closed this phase, PLAN.md §10/§14: production renders resume pages to
IMAGES and sends them to a vision-capable model specifically because Indian
fresher resumes are often multi-column Canva-style layouts that text
extraction mangles. `.pdf` uploads now try exactly that (shared/
resume_vision.py's extract_via_vision) before ever falling back to text
extraction — see that module's own docstring for the full detail (why PDF
only, page-cap, verification status). `.docx` uploads still go straight to
python-docx text extraction — rasterizing DOCX reliably needs a conversion
step this phase doesn't add, a deliberate scope line, not an oversight.

Also simplified: single global in-memory resume slot (one candidate at a time),
no candidate-confirmation step before interviewing (PLAN.md §14 makes that
mandatory), no persistence — restarting this process forgets the resume.

Proctoring events (see PLAN.md §13 for the production version): the frontend's
proctoring.js runs face/gaze/focus/paste detection entirely client-side and
POSTs only discrete events here, batched. Closed this phase: events now
persist to shared/db.py's session-scoped `proctoring_events` table (was: a
single global in-memory list with no session_id at all — the architectural
gap docs/handoffs/proctoring.md flagged as blocking the staff report's
integrity timeline and the cohort triage queue's integrity rows, both now
real). Gaze-episode/attention-check aggregation (gaze_aggregation.py/
attention_aggregation.py) still runs on demand over that session's event
list, same pure-function shape as before, just DB-backed instead of
in-memory. Still deliberately NO code path anywhere that combines events
into a score or verdict (DPR §4/§17.1 — a hard non-goal, not an oversight).

Coding execution (DPR §16.1, PLAN.md §12): this endpoint is deliberately
STATELESS — no session_id concept, matching the existing single-session
prototype pattern. It runs the candidate's code against one hardcoded problem
(coding_problems.py) via self-hosted Judge0 (judge0_client.py) and returns
deterministic results. It does NOT persist anything — the browser is
responsible for forwarding the final code + result to the voice agent over
the LiveKit data channel (see agent/agent.py), which DOES know the session_id
and DOES persist to Postgres. This keeps session identity in exactly one
place (the agent process) rather than threading it through a third component.

Run (after the agent and LiveKit server are up):
    pip install -r requirements.txt
    uvicorn main:app --reload --port 8000
"""
import csv
import io
import json
import logging
import os
import sys
import uuid
from datetime import date, datetime, timezone
from pathlib import Path

from docx import Document
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, Header, HTTPException, UploadFile
from fastapi.staticfiles import StaticFiles
from livekit import api
from pydantic import BaseModel
from pypdf import PdfReader

from attention_aggregation import summarize_attention_checks
from coding_problems import CODING_PROBLEMS, build_test_harness, parse_test_result
from gaze_aggregation import derive_gaze_episodes, flag_gaze_during_active_typing
from judge0_client import execute as judge0_execute

# load_dotenv() MUST run before importing db/auth (below) — both read
# DATABASE_URL/ADMIN_DATABASE_URL/AUTH_SECRET etc. as MODULE-LEVEL constants
# at import time, so importing them first silently locks in the hardcoded
# fallback defaults for the whole process's lifetime, .env or not. Found by
# actually running this server for real against the live Postgres this
# session already has up — main.py connected to the WRONG database (a
# completely unrelated project's Postgres on the default port 5432) with a
# password mismatch, not to the one server/.env names. This exact ordering
# bug also existed in agent/agent.py before this fix.
load_dotenv(Path(__file__).resolve().parent / ".env")  # explicit path — don't depend on CWD at launch time

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "shared"))
from llm_client import complete  # noqa: E402
import auth  # noqa: E402
import audit  # noqa: E402
import db  # noqa: E402
import object_storage  # noqa: E402
from attempt_guardrails import check_attempt_eligibility  # noqa: E402
from minors_gate import check_camera_monitoring_eligibility  # noqa: E402
from observability import log_event  # noqa: E402
import reports  # noqa: E402
import cohort_analytics  # noqa: E402
from resume_vision import extract_via_vision  # noqa: E402
from coding_problem_generator import generate_coding_problem, get_problem as get_coding_problem_merged  # noqa: E402

logger = logging.getLogger("resume-server")

LIVEKIT_URL = os.environ.get("LIVEKIT_URL", "ws://localhost:7880")
LIVEKIT_API_KEY = os.environ.get("LIVEKIT_API_KEY", "devkey")
LIVEKIT_API_SECRET = os.environ.get("LIVEKIT_API_SECRET", "secret")

ROOM_NAME = "interview-demo"
MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10MB

app = FastAPI(title="Interview Voice Agent - Prototype")

# In-memory fast path for agent.py's simple GET /api/resume/context (see
# agent.py's fetch_resume_context — deliberately NOT threaded through
# session_id, same "session identity lives in exactly one place" principle
# this file's own module docstring already documents). Batch 3 (object
# storage, DPR §10/§22.1) added REAL persistence alongside this — the
# resumes/resume_extractions tables + object_storage.py below — so this
# in-memory slot is now a cache of "what the agent should read right now,"
# not the only copy; a process restart forgets it, but the durable
# resumes/resume_extractions rows and the object-storage blob survive.
_resume_context: dict = {}
_current_resume_id: str | None = None
_current_extraction_id: str | None = None
# End-to-end buildout phase: the content_hash of the currently-held resume —
# exposed via GET /api/resume/context so the agent (shared/question_generator.py)
# and the browser (server/static/monaco-coding.js, via index.html) can key
# LLM-generated question sets / coding problems off the same cache row
# server/main.py's own resumes table already caches extraction by.
_current_resume_hash: str | None = None

# DPR §6.1: "This step is mandatory." A real gap the 2026-09-23 audit found —
# extraction was previously auto-accepted with no confirmation step at all.
# Single-slot, matching _resume_context's own existing simplification.
_resume_confirmed: bool = False

CONSENT_VERSION = "2026-09-24.1"
# DPR §26.2 itemized disclosure — plain draft copy, NOT reviewed by legal.
# Flagged the same way the auth.py/schema.sql modules flag their own
# not-production-ready pieces, rather than silently shipping placeholder
# legal language as if it were final.
CONSENT_ITEMS = {
    "voice_recording": "Your voice is recorded for the duration of the interview.",
    "camera_monitoring": "Your camera may be used for attention/integrity monitoring (gaze, face presence) — see the proctoring section below for what this does and does not do.",
    "staff_visibility": "Your institution's staff (faculty reviewers, placement officers) can see your transcript, code, and report.",
    "retention": "Transcripts and evaluations are retained per your institution's policy (default 24 months); audio for a shorter period (default 30 days).",
    "attention_challenges": "You may occasionally see a small on-screen target during the interview — clicking it measures attention, never scored as right/wrong, disclosed here per DPR §18.",
}


@app.on_event("startup")
async def _on_startup() -> None:
    """Idempotent — safe even if agent.py's entrypoint() already ran this
    against the same database. Needed here too because this process can
    start independently (e.g. to accept a roster upload before any interview
    has ever run)."""
    try:
        await db.init_schema()
    except Exception:
        logger.warning("db.init_schema() failed at startup — DB-backed endpoints (roster/auth) will fail", exc_info=True)


# ---------------------------------------------------------------------------
# Tenancy: auth + roster (DPR §5/§8) — added this phase.
# ---------------------------------------------------------------------------

async def get_principal(authorization: str | None = Header(None)) -> auth.Principal:
    """Resolves the caller's Principal from `Authorization: Bearer <token>` —
    DPR §22.2: "Organization is resolved from the authenticated principal,
    never from the path." Raises 401 if missing/invalid; endpoints that
    should also work anonymously (today: /api/token, for backward
    compatibility with the un-authenticated candidate flow already in
    index.html) use get_principal_optional instead."""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Missing or malformed Authorization header")
    principal = auth.verify_session_token(authorization.removeprefix("Bearer "))
    if principal is None:
        raise HTTPException(401, "Invalid or expired session token")
    return principal


async def get_principal_optional(authorization: str | None = Header(None)) -> auth.Principal | None:
    if not authorization or not authorization.startswith("Bearer "):
        return None
    return auth.verify_session_token(authorization.removeprefix("Bearer "))


def require_role(principal: auth.Principal, *allowed_roles: str) -> None:
    if principal.role not in allowed_roles:
        raise HTTPException(403, f"Role {principal.role!r} cannot perform this action (requires one of {allowed_roles})")


class MagicLinkRequest(BaseModel):
    organization_id: str
    email: str


class MagicLinkVerify(BaseModel):
    token: str


class GoogleCallbackRequest(BaseModel):
    organization_id: str
    id_token: str


async def _issue_session_for_email(organization_id: str, email: str) -> dict:
    """Shared by both auth paths once an email is confirmed to belong to the
    IdP/link — DPR §8.3: "Self-signup into an organization is not
    permitted," so a user MUST already exist via roster import."""
    async with db.org_scope(organization_id) as conn:
        user = await db.get_user_by_email(organization_id, email, conn)
        if user is None:
            raise HTTPException(403, "This email is not on the institution's roster — contact your placement office")
        role = await auth.resolve_role(organization_id, str(user["id"]), conn)
        if role is None:
            raise HTTPException(403, "This user has no role in this organization")
    principal = auth.Principal(user_id=str(user["id"]), organization_id=organization_id, role=role, email=email)
    return {"session_token": auth.issue_session_token(principal), "role": role, "user_id": principal.user_id}


@app.post("/api/auth/magic-link/request")
async def request_magic_link(req: MagicLinkRequest):
    """Dev-mode simplification, documented rather than hidden: this returns
    the raw token directly in the response instead of emailing it (no email
    sending infrastructure exists in this prototype) — a real deployment
    sends this token as a link and returns only a generic "check your
    email" response."""
    token = await auth.create_magic_link_token(req.organization_id, req.email)
    return {"token": token, "note": "DEV MODE: token returned directly, not emailed — see docstring"}


@app.post("/api/auth/magic-link/verify")
async def verify_magic_link(req: MagicLinkVerify):
    result = await auth.verify_magic_link_token(req.token)
    if result is None:
        raise HTTPException(401, "Invalid, expired, or already-used magic link token")
    return await _issue_session_for_email(str(result["organization_id"]), result["email"])


@app.post("/api/auth/google/callback")
async def google_oidc_callback(req: GoogleCallbackRequest):
    """DPR §8.3 primary auth path. See shared/auth.py's module docstring:
    real verification logic, tested against a mocked JWKS/discovery
    document — no real Google Workspace tenant is available to test the
    live IdP round-trip in this sandbox."""
    claims = await auth.verify_google_id_token(req.id_token)
    if claims is None or not claims.get("email"):
        raise HTTPException(401, "Invalid Google id_token")
    return await _issue_session_for_email(req.organization_id, claims["email"])


class ConsentRequest(BaseModel):
    accepted_items: list[str]  # must cover every key in CONSENT_ITEMS


@app.get("/api/consent/items")
def get_consent_items():
    """Itemized disclosure text the candidate sees before accepting — DPR
    §26.2. See CONSENT_ITEMS' own comment: draft copy, not legal-reviewed."""
    return {"version": CONSENT_VERSION, "items": CONSENT_ITEMS}


@app.post("/api/consent")
async def accept_consent(req: ConsentRequest, principal: auth.Principal | None = Depends(get_principal_optional)):
    """DPR §26.2: "Consent is captured before the first session and stored
    with a version reference." Returns an opaque token the frontend must
    hold onto and send back with /api/token — session start is a hard gate
    on this existing (closes the gap the 2026-09-23 audit found: no consent
    flow existed at all before this phase)."""
    missing = set(CONSENT_ITEMS) - set(req.accepted_items)
    if missing:
        raise HTTPException(422, f"All items must be accepted — missing: {sorted(missing)}")

    token = uuid.uuid4().hex
    org_id = principal.organization_id if principal else None
    cand_id = principal.user_id if principal else None
    async with db.session_scope(org_id) as conn:
        await db.create_consent(token, org_id, cand_id, CONSENT_VERSION, {"accepted_items": req.accepted_items}, conn)
    return {"token": token, "version": CONSENT_VERSION}


@app.get("/api/consent/status")
async def consent_status(token: str, principal: auth.Principal | None = Depends(get_principal_optional)):
    org_id = principal.organization_id if principal else None
    async with db.session_scope(org_id) as conn:
        consent = await db.get_consent(token, conn)
    return {"valid": consent is not None, "version": consent["version"] if consent else None}


@app.post("/api/roster")
async def upload_roster(
    file: UploadFile = File(...),
    principal: auth.Principal = Depends(get_principal),
):
    """DPR §8.3: idempotent upsert on (organization_id, roll_number), with
    per-row error reporting (roster_imports.row_errors) — the same file
    uploaded twice creates no duplicates (see the live isolation test this
    phase added). CSV columns: roll_number, full_name, email, date_of_birth
    (YYYY-MM-DD, REQUIRED — see below).

    date_of_birth being mandatory (Batch 9, DPR §26.3) is a fix, not the
    original behavior: this endpoint used to accept a row with no
    date_of_birth at all (schema.sql's users table comment already claimed
    it was "required at roster import for candidates," but nothing here
    enforced that) — which would have silently defeated
    shared/minors_gate.py's whole camera-monitoring gate for that candidate,
    since a missing DOB is treated as "not eligible for monitoring" rather
    than "assume adult," not as "skip the check." Found while wiring the
    minors gate, fixed here rather than left as a documented gap."""
    require_role(principal, "org_admin", "placement_officer")
    async with db.org_scope(principal.organization_id) as conn:
        raw = (await file.read()).decode("utf-8-sig")
        reader = csv.DictReader(io.StringIO(raw))
        total = 0
        succeeded = 0
        row_errors: list[dict] = []
        for i, row in enumerate(reader, start=1):
            total += 1
            roll_number = (row.get("roll_number") or "").strip()
            if not roll_number:
                row_errors.append({"row": i, "error": "missing roll_number"})
                continue
            dob = (row.get("date_of_birth") or "").strip()
            if not dob:
                row_errors.append({"row": i, "roll_number": roll_number, "error": "missing date_of_birth (required, DPR §26.3)"})
                continue
            try:
                dob_parsed = datetime.strptime(dob, "%Y-%m-%d").date()
                await db.upsert_roster_row(
                    principal.organization_id, roll_number,
                    (row.get("full_name") or "").strip() or None,
                    (row.get("email") or "").strip() or None,
                    dob_parsed, conn,
                )
                succeeded += 1
            except Exception as e:
                row_errors.append({"row": i, "roll_number": roll_number, "error": str(e)})

        import_id = await db.create_roster_import(
            principal.organization_id, file.filename, total, succeeded, row_errors, principal.user_id, conn
        )
    await audit.log_action(
        actor_user_id=principal.user_id, actor_role=principal.role, action="roster_upload",
        organization_id=principal.organization_id, reason=None, scope=f"import:{import_id}",
    )
    return {"import_id": import_id, "total_rows": total, "succeeded_rows": succeeded, "row_errors": row_errors}


@app.delete("/api/candidate/data")
async def delete_candidate_data(principal: auth.Principal = Depends(get_principal)):
    """DPR §26.4: "candidate-initiated deletion endpoint for self-service
    practice data." Scoped to the CALLING principal's own data only — there
    is no organization_id/candidate_id in the request body, deliberately,
    matching DPR §22.2's "organization resolved from the principal, never
    the path/body" (a candidate could otherwise pass someone else's id).
    Object-storage blobs are deleted BEFORE the Postgres rows that reference
    them — see shared/retention.py's module docstring for why that ordering
    is the one that can only leak an orphan, never a dangling reference."""
    require_role(principal, "candidate")
    async with db.org_scope(principal.organization_id) as conn:
        resumes = await db.get_resumes_for_candidate(principal.organization_id, principal.user_id, conn)
        code_keys = await db.get_code_submission_keys_for_candidate(principal.organization_id, principal.user_id, conn)

        blobs_deleted, blobs_failed = 0, 0
        for key in [r["object_key"] for r in resumes] + code_keys:
            try:
                await object_storage.delete_object(key)
                blobs_deleted += 1
            except Exception:
                blobs_failed += 1
                logger.warning("Failed to delete object-storage blob %s for candidate deletion", key, exc_info=True)

        result = await db.delete_candidate_practice_data(principal.organization_id, principal.user_id, conn)

    await audit.log_action(
        actor_user_id=principal.user_id, actor_role=principal.role, action="candidate_data_deletion",
        organization_id=principal.organization_id, reason="candidate self-service deletion request", scope=None,
    )
    log_event("candidate_data_deleted", organization_id=principal.organization_id, candidate_id=principal.user_id, **result, blobs_deleted=blobs_deleted, blobs_failed=blobs_failed)
    return {**result, "blobs_deleted": blobs_deleted, "blobs_failed": blobs_failed}


@app.get("/api/attempt-eligibility")
async def get_attempt_eligibility(principal: auth.Principal = Depends(get_principal)):
    """Batch 8 (DPR §9.5 attempt guardrails). Authenticated-only — there is
    no candidate identity to check a cooldown/report-viewed history against
    in today's anonymous fallback flow, so this endpoint simply isn't
    reachable there (get_principal, not get_principal_optional)."""
    async with db.org_scope(principal.organization_id) as conn:
        sessions = await db.get_candidate_sessions(principal.organization_id, principal.user_id, conn)
    result = check_attempt_eligibility(sessions, datetime.now(timezone.utc))
    return {"eligible": result.eligible, "reason": result.reason, "detail": result.detail}


@app.get("/api/candidate/sessions")
async def get_candidate_sessions_endpoint(principal: auth.Principal = Depends(get_principal)):
    """End-to-end buildout phase — the student dashboard's "past attempts"
    list. Reuses db.get_candidate_sessions unchanged (already built for
    attempt-eligibility above) — no new query logic, just a thin route
    exposing it. Authenticated-only, same reasoning as
    /api/attempt-eligibility just above: there is no candidate identity to
    list sessions FOR in the anonymous fallback flow."""
    async with db.org_scope(principal.organization_id) as conn:
        sessions = await db.get_candidate_sessions(principal.organization_id, principal.user_id, conn)
    return {
        "sessions": [
            {
                "session_id": str(s["id"]),
                "status": s["status"],
                "interview_mode": s["interview_mode"],
                "started_at": s["started_at"].isoformat() if s["started_at"] else None,
                "completed_at": s["completed_at"].isoformat() if s["completed_at"] else None,
            }
            for s in sessions
        ]
    }


@app.get("/api/ping")
def ping():
    """End-to-end buildout phase — no-auth, no-DB liveness probe for the
    device pre-flight check screen's round-trip latency measurement
    (server/static/device-check.js). Deliberately trivial."""
    return {"ok": True, "ts": datetime.now(timezone.utc).isoformat()}


def extract_pdf_text(data: bytes) -> str:
    reader = PdfReader(io.BytesIO(data))
    return "\n".join(page.extract_text() or "" for page in reader.pages)


def extract_docx_text(data: bytes) -> str:
    doc = Document(io.BytesIO(data))
    parts = [p.text for p in doc.paragraphs if p.text.strip()]
    for table in doc.tables:
        for row in table.rows:
            cell_text = " | ".join(cell.text for cell in row.cells)
            if cell_text.strip():
                parts.append(cell_text)
    return "\n".join(parts)


EXTRACTION_PROMPT = """You are extracting structured data from a resume for an interview-prep tool. \
Given the raw resume text below, respond with ONLY a JSON object (no markdown fences, no commentary) \
matching exactly this shape:

{{
  "candidate_name": "string or null",
  "declared_stack": "one short phrase, e.g. 'MERN' or 'Python/Django'",
  "projects": [
    {{"name": "string", "role": "string or null", "technologies": ["string", ...], "description": "1-2 sentence summary"}}
  ],
  "skills": ["string", ...]
}}

Resume text:
---
{resume_text}
---
"""


def _strip_code_fence(raw: str) -> str:
    raw = raw.strip()
    if not raw.startswith("```"):
        return raw
    raw = raw.strip("`")
    if "\n" in raw:
        first_line, rest = raw.split("\n", 1)
        if first_line.strip().lower() in ("json", ""):
            return rest.strip()
    return raw


async def call_llm_extract(resume_text: str) -> dict:
    """Model call goes through ../shared/llm_client.py — switching
    LLM_PROVIDER (openrouter/bedrock) needs zero changes here, same as the
    voice agent's Director/Interviewer calls."""
    prompt = EXTRACTION_PROMPT.format(resume_text=resume_text[:12000])

    try:
        # timeout=120s, not complete()'s 15s default — a real bug found live
        # while testing this phase's Ollama wiring: "resume_extraction"
        # defaults to gemma4:latest (see shared/llm_client.py's
        # _OLLAMA_DEFAULTS, chosen for its vision capability, used by BOTH
        # the vision path in resume_vision.py AND this text-fallback path),
        # and a real measured gemma4 call took ~196s on this machine — the
        # 15s default was timing out on EVERY call, every time, not an edge
        # case.
        result = await complete("resume_extraction", prompt, max_tokens=800, temperature=0.2, timeout=120.0)
    except Exception as e:
        raise HTTPException(502, f"Resume extraction LLM call failed: {e}")

    try:
        return json.loads(_strip_code_fence(result.text))
    except json.JSONDecodeError:
        logger.warning("Extraction model returned non-JSON output, falling back to raw text context")
        return {
            "candidate_name": None,
            "declared_stack": None,
            "projects": [],
            "skills": [],
            "raw_text_fallback": resume_text[:4000],
        }


@app.post("/api/resume")
async def upload_resume(file: UploadFile = File(...), principal: auth.Principal | None = Depends(get_principal_optional)):
    global _resume_context, _resume_confirmed, _current_resume_id, _current_extraction_id, _current_resume_hash
    _resume_confirmed = False  # a new upload always needs re-confirmation

    filename = (file.filename or "").lower()
    data = await file.read()

    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, "File too large (10MB max for this prototype).")

    is_pdf = filename.endswith(".pdf") or data[:4] == b"%PDF"
    is_docx = filename.endswith(".docx") or data[:2] == b"PK"

    if not is_pdf and not is_docx:
        raise HTTPException(400, "Only .pdf and .docx resumes are supported.")

    org_id = principal.organization_id if principal else None
    cand_id = principal.user_id if principal else None
    file_hash = object_storage.content_hash(data)
    _current_resume_hash = file_hash

    # End-to-end buildout phase (DPR §10/§14): PDFs try the vision-model
    # path FIRST (shared/resume_vision.py) — a multi-column/Canva-style
    # layout that mangles plain text extraction can still be read correctly
    # by a vision model, and a scanned/image-only PDF that has NO extractable
    # text at all (previously always a 422 below) can now succeed here
    # instead. `.docx` skips straight to text extraction, unchanged — see
    # resume_vision.py's docstring for why DOCX rasterization is out of
    # scope this phase. vision_extraction is None on ANY failure (no
    # vision-capable model configured, a rendering error, malformed JSON) —
    # never raises, always falls through to the existing text path below.
    vision_extraction: dict | None = None
    if is_pdf:
        vision_extraction = await extract_via_vision(data, organization_id=org_id)

    text = ""
    if vision_extraction is None:
        if is_pdf:
            text = extract_pdf_text(data)
        else:
            text = extract_docx_text(data)

        if not text.strip():
            raise HTTPException(
                422,
                "Could not extract any content from that file. Neither the vision-model "
                "extraction nor plain text extraction could read it (see shared/resume_vision.py "
                "and this file's own docstring).",
            )

    # Batch 3 (object storage, DPR §6.1/§10/§22.1): persist the raw file +
    # extraction, and skip the (paid) extraction LLM call entirely on a
    # byte-identical re-upload by the same org/candidate. Best-effort — a
    # persistence failure logs a warning and falls through to the extraction
    # call, same as this file's other new-this-phase DB writes (consent,
    # roster); it must never turn a working upload into a 500.
    extraction = None
    try:
        async with db.session_scope(org_id) as conn:
            cached = await db.get_resume_by_hash(org_id, cand_id, file_hash, conn)
            if cached is not None:
                cached_extraction = await db.get_latest_resume_extraction(str(cached["id"]), conn)
                if cached_extraction is not None:
                    _current_resume_id = str(cached["id"])
                    _current_extraction_id = str(cached_extraction["id"])
                    extraction = json.loads(cached_extraction["extraction"]) if isinstance(cached_extraction["extraction"], str) else cached_extraction["extraction"]
                    logger.info("Resume upload matched cached content_hash=%s — skipping extraction LLM call", file_hash[:12])
    except Exception:
        logger.warning("Resume cache lookup failed — proceeding as if uncached", exc_info=True)

    if extraction is None:
        extraction = vision_extraction if vision_extraction is not None else await call_llm_extract(text)
        try:
            key = object_storage.object_key(org_id, "resumes", f"{file_hash}_{filename or 'resume'}")
            await object_storage.put_object(key, data, content_type="application/pdf" if is_pdf else
                                             "application/vnd.openxmlformats-officedocument.wordprocessingml.document")
            async with db.session_scope(org_id) as conn:
                resume_id = await db.create_resume(org_id, cand_id, filename, file_hash, key, conn)
                extraction_id = await db.create_resume_extraction(resume_id, org_id, extraction, conn)
            _current_resume_id = resume_id
            _current_extraction_id = extraction_id
        except Exception:
            logger.warning("Resume persistence (object storage / DB) failed — continuing with in-memory context only", exc_info=True)
            _current_resume_id = None
            _current_extraction_id = None

    _resume_context = extraction
    logger.info("Resume uploaded: %s -> %d projects extracted", filename, len(extraction.get("projects", [])))
    # End-to-end buildout phase: content_hash included directly in the
    # upload response (not just GET /api/resume/context) so index.html can
    # pass it straight to monaco-coding.js's setResumeHash() without a
    # second round-trip.
    return {**extraction, "resume_content_hash": file_hash}


class ResumeConfirmation(BaseModel):
    # The candidate's (possibly edited) version of the extracted fields —
    # DPR §6.1: extraction errors otherwise propagate into every downstream
    # question, so the candidate corrects them here before this is accepted.
    candidate_name: str | None = None
    declared_stack: str | None = None
    projects: list[dict] = []
    skills: list[str] = []


@app.post("/api/resume/confirm")
async def confirm_resume(confirmation: ResumeConfirmation, principal: auth.Principal | None = Depends(get_principal_optional)):
    """DPR §6.1: "This step is mandatory... protects every downstream
    question." Closes the gap the 2026-09-23 audit found — extraction used
    to be auto-accepted with no confirmation step at all. /api/token below
    refuses to mint a join token for an uploaded-but-unconfirmed resume."""
    global _resume_context, _resume_confirmed
    _resume_context = {
        "candidate_name": confirmation.candidate_name,
        "declared_stack": confirmation.declared_stack,
        "projects": confirmation.projects,
        "skills": confirmation.skills,
    }
    _resume_confirmed = True

    if _current_extraction_id is not None:
        org_id = principal.organization_id if principal else None
        try:
            async with db.session_scope(org_id) as conn:
                await db.confirm_resume_extraction(_current_extraction_id, _resume_context, conn)
        except Exception:
            logger.warning("Persisting resume confirmation failed — in-memory confirmation still applies", exc_info=True)

    return {"confirmed": True}


@app.get("/api/resume/context")
def get_resume_context():
    # End-to-end buildout phase: `resume_content_hash` added alongside the
    # existing extraction fields — None for the "Skip" (no resume uploaded)
    # path, in which case callers (shared/question_generator.py, coding
    # problem generation) fall back to their own no-resume-content behavior
    # rather than trying to cache against a hash that doesn't exist.
    return {**_resume_context, "resume_content_hash": _current_resume_hash}


class ProctoringEvent(BaseModel):
    event_type: str
    # datetime, NOT str — a real bug found by actually running this against
    # live Postgres (end-to-end buildout phase): asyncpg's TIMESTAMPTZ
    # binding rejects a raw ISO string outright ("expected a datetime.date
    # or datetime.datetime instance, got 'str'"), and main.py's own
    # try/except around every event insert (proctoring must never crash the
    # interview) was silently swallowing that DataError on EVERY single
    # event since Batch 3 — nothing was ever actually being persisted.
    # Pydantic parses the browser's `new Date().toISOString()` string into a
    # real datetime automatically when the field is typed as one; letting
    # Pydantic do this at the API boundary is more robust than a manual
    # datetime.fromisoformat() call downstream.
    client_timestamp: datetime
    payload: dict = {}


class ProctoringEventBatch(BaseModel):
    # End-to-end buildout phase: session_id is now REQUIRED at the batch
    # level (one flush always belongs to one session) — see
    # server/static/proctoring.js's setSessionId()/flushEvents() for how the
    # browser learns its session_id (agent.py publishes it over the data
    # channel right after db.create_session succeeds; events generated
    # before that — e.g. pre-join camera/gaze calibration — queue
    # client-side and flush once it's known, never silently dropped).
    session_id: str
    events: list[ProctoringEvent]


@app.post("/api/proctoring/events")
async def ingest_proctoring_events(batch: ProctoringEventBatch):
    """Session-scoped persistence (shared/db.py's proctoring_events table),
    replacing the old single global in-memory list this prototype started
    with — the architectural gap docs/handoffs/proctoring.md flagged as
    blocking the staff report's integrity timeline and the cohort triage
    queue's integrity-related rows (both previously hardcoded
    "not_available"/None). Pure ingest — no aggregation, no scoring, no
    verdict, same as always. A session_id that doesn't resolve to a real,
    persisted session (org lookup returns None because the row was never
    created, e.g. the agent's own DB persistence failed) logs a warning and
    drops that event rather than raising — proctoring must never be able to
    break anything else, including its own ingest endpoint."""
    accepted = 0
    for evt in batch.events:
        try:
            org_id = await db.get_session_organization_id(batch.session_id)
            async with db.session_scope(org_id) as conn:
                await db.insert_proctoring_event(
                    batch.session_id, evt.event_type, evt.payload,
                    client_timestamp=evt.client_timestamp, conn=conn,
                )
            accepted += 1
        except Exception:
            logger.warning("Failed to persist proctoring event (session_id=%s, event_type=%s)", batch.session_id, evt.event_type, exc_info=True)
    return {"accepted": accepted, "rejected": len(batch.events) - accepted}


@app.get("/api/proctoring/events")
async def get_proctoring_events_endpoint(session_id: str):
    """Read-only timeline — the closest thing this prototype has to the
    reviewer UI in PLAN.md §13. An observation log, not a verdict."""
    org_id = await db.get_session_organization_id(session_id)
    async with db.session_scope(org_id) as conn:
        events = await db.get_proctoring_events(session_id, conn=conn)
    return {"events": events}


@app.get("/api/proctoring/eligibility")
async def get_proctoring_eligibility(principal: auth.Principal | None = Depends(get_principal_optional)):
    """DPR §26.3 minors hard-gate: "blocks camera monitoring/gaze analysis
    for a candidate under 18 without a recorded parental-consent flag... the
    interview itself still proceeds." index.html calls this before enabling
    the "Start Monitoring" button — proctoring stays entirely optional/
    client-driven either way (see proctoring.js), this only controls whether
    that option is offered at all.

    Today's anonymous fallback (no principal, no roster/DOB on file) is
    allowed through unchanged — there is no candidate identity to gate on,
    and it isn't real production traffic (see this file's own module
    docstring for that standing caveat)."""
    if principal is None or principal.role != "candidate":
        return {"camera_monitoring_allowed": True, "reason": None}
    async with db.org_scope(principal.organization_id) as conn:
        user = await db.get_user(principal.organization_id, principal.user_id, conn)
    if user is None:
        return {"camera_monitoring_allowed": True, "reason": None}
    result = check_camera_monitoring_eligibility(
        user["date_of_birth"], user["parental_consent_recorded"], date.today()
    )
    return {"camera_monitoring_allowed": result.camera_monitoring_allowed, "reason": result.reason}


@app.get("/api/proctoring/gaze-episodes")
async def get_gaze_episodes(session_id: str):
    """DPR §17.7 aggregation, computed on demand over this session's
    persisted event log (production does this async into a `gaze_episodes`
    table, PLAN.md §5 — this stays on-demand, just now DB-backed and
    session-scoped instead of over one global in-memory list)."""
    org_id = await db.get_session_organization_id(session_id)
    async with db.session_scope(org_id) as conn:
        events = await db.get_proctoring_events(session_id, conn=conn)
    result = derive_gaze_episodes(events)
    # End-to-end buildout phase (DPR §17.2 gaze-vs-keystroke cross-reference)
    # — adds `flagged_during_typing` to each episode; a no-op (all False)
    # for non-coding sessions, which never emit keystroke_heartbeat events.
    result["episodes"] = flag_gaze_during_active_typing(result["episodes"], events)
    return result


@app.get("/api/proctoring/attention-checks")
async def get_attention_checks(session_id: str):
    """DPR §18 summary — count + latency stats only, never pass/fail."""
    org_id = await db.get_session_organization_id(session_id)
    async with db.session_scope(org_id) as conn:
        events = await db.get_proctoring_events(session_id, conn=conn)
    return summarize_attention_checks(events)


async def _resolve_coding_problem(difficulty: str, resume_hash: str | None, organization_id: str | None) -> dict:
    """End-to-end buildout phase — shared by GET /api/coding/problem and
    POST /api/coding/execute so both agree on exactly the same problem for a
    given (resume_hash, difficulty). Cache-checks first (cheap), generates
    lazily on a miss (bounded by coding_problem_generator's own 120s
    timeout), and always falls back to the static registry — never raises,
    matching every other "AI-generated content" fallback in this codebase."""
    generated = None
    if resume_hash:
        try:
            async with db.session_scope(organization_id) as conn:
                cached = await db.get_generated_coding_problem(resume_hash, difficulty, conn)
            if cached is not None:
                generated = cached["problem"]
                if isinstance(generated, str):
                    generated = json.loads(generated)
            else:
                resume = _resume_context if _resume_context else {}
                generated = await generate_coding_problem(resume, difficulty, resume_hash, organization_id=organization_id)
        except Exception:
            logger.warning("Coding problem resolution (resume_hash=%s difficulty=%s) failed — using static registry", resume_hash, difficulty, exc_info=True)
    return get_coding_problem_merged(difficulty, generated=generated)


@app.get("/api/coding/problem")
async def get_coding_problem(difficulty: str = "medium", resume_hash: str | None = None):
    """Statement + starter code only — test cases (inputs AND expected
    answers) stay server-side, never sent to the candidate's browser.

    `difficulty` (2026-09-24 requirements review): "medium" (default, the
    candidate's starting problem) or "hard" (the escalation problem, served
    only after agent.py's coding_stage tells the browser to switch — see
    monaco-coding.js's handleProblemChanged).

    `resume_hash` (end-to-end buildout phase): when given, serves an
    LLM-generated, resume-grounded problem instead of the static registry —
    see coding_problem_generator.py's module docstring for the self-
    verification this goes through before ever being cached/served."""
    problem = await _resolve_coding_problem(difficulty, resume_hash, None)
    return {
        "id": problem["id"],
        "title": problem["title"],
        "difficulty": problem["difficulty"],
        "statement": problem["statement"],
        "starter_code": problem["starter_code"],
        "test_count": len(problem["test_cases"]),
    }


class CodeExecuteRequest(BaseModel):
    language: str
    code: str
    problem_id: str = "two_sum"
    difficulty: str = "medium"
    resume_hash: str | None = None


@app.post("/api/coding/execute")
async def execute_code(req: CodeExecuteRequest):
    """DPR §16.1/§16.2: runs the candidate's code against the given
    problem's test cases via self-hosted Judge0, returns deterministic
    signals. Stateless — no session_id, no persistence here (see module
    docstring for where persistence actually happens)."""
    if req.language not in ("python", "javascript"):
        raise HTTPException(400, f"Unsupported language {req.language!r} — supported: python, javascript")
    problem = CODING_PROBLEMS.get(req.problem_id)
    if problem is None:
        # Not a static registry id — either a generated problem (re-resolve
        # the same way GET /api/coding/problem did, same cache row) or truly
        # unknown.
        problem = await _resolve_coding_problem(req.difficulty, req.resume_hash, None)
        if problem is None or problem.get("id") != req.problem_id:
            raise HTTPException(404, f"Unknown problem_id {req.problem_id!r}")

    source = build_test_harness(req.language, req.code, problem)

    try:
        judge0_result = await judge0_execute(req.language, source)
    except Exception as e:
        raise HTTPException(502, f"Judge0 execution failed: {e}")

    stdout = judge0_result.get("stdout")
    parsed = parse_test_result(stdout)
    tests_passed, tests_total = parsed if parsed else (0, len(problem["test_cases"]))

    return {
        "tests_passed": tests_passed,
        "tests_total": tests_total,
        "status": judge0_result.get("status", {}).get("description"),
        "stdout": stdout,
        "stderr": judge0_result.get("stderr"),
        "time_s": judge0_result.get("time"),
        "memory_kb": judge0_result.get("memory"),
    }


VALID_INTERVIEW_MODES = ("discussion", "coding", "drill", "assignment")


@app.get("/api/token")
async def get_token(
    consent_token: str, mode: str = "discussion",
    principal: auth.Principal | None = Depends(get_principal_optional),
):
    """DPR §8: when authenticated, organization_id/candidate_id are encoded
    into the LiveKit token's metadata, which LiveKit propagates to the
    candidate's Participant.metadata on join — agent.py's entrypoint() reads
    it back from there to tag the session with a real tenant instead of
    generating an anonymous one. Falls back to today's anonymous behavior
    when no Authorization header is given, for backward compatibility with
    the existing un-authenticated candidate flow in index.html.

    `mode` (end-to-end buildout phase, DPR §6.2/§3.2) — discussion/coding/
    drill/assignment, selected by the student dashboard's mode picker (or
    the Assignment button, which skips the picker entirely). Embedded into
    the participant metadata UNCONDITIONALLY, unlike organization_id/
    candidate_id — picking a mode doesn't require authentication, so
    today's anonymous flow can still use it. agent.py's entrypoint() falls
    back to its own INTERVIEW_MODE env var only when metadata carries no
    mode at all (an older caller, or a stray/malformed request).

    Hard-gated on consent (DPR §26.2: "session start is a hard gate") and,
    if a resume was uploaded, on it having been confirmed (DPR §6.1) — both
    gaps the 2026-09-23 audit found were previously unenforced entirely.
    """
    if mode not in VALID_INTERVIEW_MODES:
        raise HTTPException(400, f"Invalid mode={mode!r} — expected one of {VALID_INTERVIEW_MODES}")

    org_id = principal.organization_id if principal else None
    async with db.session_scope(org_id) as conn:
        consent = await db.get_consent(consent_token, conn)
    if consent is None:
        raise HTTPException(403, "Consent has not been recorded — call POST /api/consent first")

    if _resume_context and not _resume_confirmed:
        raise HTTPException(403, "Resume was uploaded but not confirmed — call POST /api/resume/confirm first")

    if principal is not None:
        async with db.org_scope(principal.organization_id) as conn:
            prior_sessions = await db.get_candidate_sessions(principal.organization_id, principal.user_id, conn)
        eligibility = check_attempt_eligibility(prior_sessions, datetime.now(timezone.utc))
        if not eligibility.eligible:
            log_event("attempt_blocked", organization_id=principal.organization_id, candidate_id=principal.user_id, reason=eligibility.reason)
            raise HTTPException(403, f"Not eligible for a new attempt yet ({eligibility.reason}): {eligibility.detail}")

    if principal is not None:
        identity = principal.user_id
        metadata = json.dumps({"organization_id": principal.organization_id, "candidate_id": principal.user_id, "mode": mode})
    else:
        identity = f"candidate-{uuid.uuid4().hex[:8]}"
        metadata = json.dumps({"mode": mode})

    token_builder = (
        api.AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET)
        .with_identity(identity)
        .with_name(identity)
        .with_grants(api.VideoGrants(room_join=True, room=ROOM_NAME, can_publish=True, can_subscribe=True))
        .with_metadata(metadata)
    )
    token = token_builder.to_jwt()

    return {"token": token, "url": LIVEKIT_URL, "room": ROOM_NAME, "identity": identity}


app.include_router(reports.register_routes(get_principal, require_role))
app.include_router(cohort_analytics.register_routes(get_principal, require_role))
# Absolute, not relative — a bare "static" resolves against the PROCESS's
# cwd, which depends entirely on how/from-where uvicorn was launched (a real
# footgun this phase's own dev-server testing hit: launched via a wrapper
# whose cwd wasn't this file's directory, "static" silently resolved to the
# wrong place and startup raised). Path(__file__).parent is always this
# file's own directory regardless of launch cwd.
app.mount("/", StaticFiles(directory=str(Path(__file__).resolve().parent / "static"), html=True), name="static")
