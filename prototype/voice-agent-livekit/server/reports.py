"""
Reporting — DPR §20/§8.4, Batch 7 of the 2026-09-24 gap-closure plan.

Reads what evaluator/evaluate_session.py already persists (evaluations,
dimension_scores, code_submissions) — this module NEVER computes a score
itself, only formats what's already there, keeping the DPR §7.2 invariant
("the evaluator must never participate in the live interview loop", and
symmetrically: nothing outside the evaluator computes evaluation-time
judgments) intact. Deliberately does NOT import evaluator/evaluate_session.py
(a separate deployable, PLAN.md §3/§4's modular-monolith boundary) — the one
piece of overlapping logic (a provisional summary from deterministic signals
alone) is small enough to keep independent rather than cross-import between
the two processes.

Candidate report: composite, per-dimension level/descriptor/evidence, coding
score, next_actions, and a per-stage "ceiling" figure DERIVED here from the
transcript's own difficulty_level column (max per stage) — the same
approximation evaluate_session.py's compute_deterministic_signals already
uses; there is no separate persisted "ceiling_reached" value anywhere (that
lives only in the live agent process's InterviewState, which per DPR §7.2
never talks to Postgres about ceilings directly — only difficulty_level per
turn survives into the durable record). Documented here rather than
silently invented.

Provisional report (DPR §9.3: "the session is never lost"): if no current
COMPLETE evaluation exists yet (still pending, or the evaluator's LLM call
failed after retries), returns a summary built ONLY from deterministic
signals already in Postgres (turn count, coding test-pass ratio) with
`"provisional": true` — a candidate/reviewer gets SOMETHING immediately
rather than a bare error, closing the gap Batch 8's plan item named.

Staff report adds the full transcript + resolved code text (object storage
lookup when a submission's object_key is set, Batch 3) + next_actions, plus
(end-to-end buildout phase) a real integrity_timeline: gaze episodes +
attention-check summary + flagged event counts, now that proctoring events
are session-scoped (shared/db.py's `proctoring_events` table, replacing the
single global in-memory list this used to have no session_id at all to key
off of — see docs/handoffs/proctoring.md for the gap this closes).
"""
import io
import logging

import db
import object_storage
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse

import auth
from attention_aggregation import summarize_attention_checks
from gaze_aggregation import derive_gaze_episodes, flag_gaze_during_active_typing

logger = logging.getLogger("reports")
router = APIRouter(prefix="/api/reports", tags=["reports"])

SCORED_STAGES = ("stack_fundamentals", "deep_dive", "scenario", "code_walkthrough")


def _derive_stage_ceilings(transcript: list[dict]) -> dict[str, int]:
    """Pure. See module docstring for what this approximates."""
    ceilings: dict[str, int] = {}
    for turn in transcript:
        stage = turn.get("stage_name")
        if stage not in SCORED_STAGES:
            continue
        level = turn.get("difficulty_level")
        if level is not None:
            ceilings[stage] = max(ceilings.get(stage, 0), level)
    return ceilings


async def _resolve_code_text(submission: dict) -> str | None:
    """A submission row has EITHER `code` (inline, legacy/fallback) XOR
    `object_key` (Batch 3, the normal case) — see db.get_code_submissions's
    docstring. Falls back to None (not an exception) if the object-storage
    fetch fails, so a report never 500s just because a blob is unreachable."""
    if submission.get("code"):
        return submission["code"]
    if submission.get("object_key"):
        try:
            blob = await object_storage.get_object(submission["object_key"])
            return blob.decode("utf-8") if blob is not None else None
        except Exception:
            logger.warning("Failed to resolve code text for object_key=%s", submission["object_key"], exc_info=True)
            return None
    return None


async def build_candidate_report(session_id: str, conn) -> dict:
    session = await db.get_session(session_id, conn=conn)
    if session is None:
        raise HTTPException(404, f"No such session: {session_id}")

    evaluation = await db.get_current_evaluation(session_id, conn=conn)
    submissions = await db.get_code_submissions(session_id, conn=conn)
    coding_summary = _summarize_coding(submissions)

    if evaluation is None or evaluation["status"] != "complete":
        transcript = await db.get_session_transcript(session_id, conn=conn)
        return {
            "session_id": session_id,
            "provisional": True,
            "status": evaluation["status"] if evaluation else "pending",
            "declared_stack": session.get("declared_stack"),
            "interview_mode": session.get("interview_mode"),
            "turn_count": len(transcript),
            "coding": coding_summary,
            "note": "Full scored report is not ready yet — this is a provisional summary from what's "
                    "already recorded (DPR §9.3: the session itself is never lost).",
        }

    dimension_scores = await db.get_dimension_scores(evaluation["id"], conn=conn)
    transcript = await db.get_session_transcript(session_id, conn=conn)
    next_actions = evaluation["next_actions"]
    if isinstance(next_actions, str):
        import json
        next_actions = json.loads(next_actions)

    return {
        "session_id": session_id,
        "provisional": False,
        "declared_stack": session.get("declared_stack"),
        "interview_mode": session.get("interview_mode"),
        "core_composite": float(evaluation["core_composite"]) if evaluation["core_composite"] is not None else None,
        "core_composite_100": float(evaluation["core_composite_100"]) if evaluation["core_composite_100"] is not None else None,
        "coding_score": float(evaluation["coding_score"]) if evaluation["coding_score"] is not None else None,
        "dimensions": [
            {
                "dimension": d["dimension"], "level": d["level"], "descriptor": d["descriptor"],
                "confidence": float(d["confidence"]) if d["confidence"] is not None else None,
                "evidence_spans": _parse_jsonb(d["evidence_spans"]),
            }
            for d in dimension_scores
        ],
        "stage_ceilings": _derive_stage_ceilings(transcript),
        "coding": coding_summary,
        "next_actions": next_actions,
    }


async def _build_integrity_timeline(session_id: str, conn) -> dict:
    """Best-effort — a proctoring-persistence failure must never break the
    staff report itself, same "nothing here ever raises into something more
    important" convention as _resolve_code_text above."""
    try:
        events = await db.get_proctoring_events(session_id, conn=conn)
    except Exception:
        logger.warning("Failed to load proctoring events for integrity timeline (session_id=%s)", session_id, exc_info=True)
        return {"available": False}

    gaze = derive_gaze_episodes(events)
    gaze_episodes = flag_gaze_during_active_typing(gaze["episodes"], events)
    attention = summarize_attention_checks(events)
    paste_events = [e for e in events if e.get("event_type") in ("paste_event", "code_paste_event")]
    return {
        "available": True,
        "gaze_episodes": gaze_episodes,
        "gaze_aggregate": gaze["aggregate"],
        "attention_checks": attention,
        "paste_event_count": len(paste_events),
        "total_events": len(events),
    }


async def build_staff_report(session_id: str, conn) -> dict:
    candidate_report = await build_candidate_report(session_id, conn)
    transcript = await db.get_session_transcript(session_id, conn=conn)
    submissions = await db.get_code_submissions(session_id, conn=conn)
    resolved_submissions = []
    for s in submissions:
        code_text = await _resolve_code_text(s)
        resolved_submissions.append({**{k: v for k, v in s.items() if k not in ("code", "object_key")}, "code": code_text})

    return {
        **candidate_report,
        "transcript": transcript,
        "code_submissions": resolved_submissions,
        "integrity_timeline": await _build_integrity_timeline(session_id, conn),
    }


async def build_trend(organization_id: str, candidate_id: str, conn) -> dict:
    sessions = await db.get_completed_sessions_for_candidate(organization_id, candidate_id, conn)
    if not sessions:
        return {"first": None, "latest": None, "best": None, "attempt_count": 0}

    def _fmt(row: dict) -> dict:
        return {
            "session_id": str(row["session_id"]),
            "completed_at": row["completed_at"],
            "core_composite": float(row["core_composite"]) if row["core_composite"] is not None else None,
            "core_composite_100": float(row["core_composite_100"]) if row["core_composite_100"] is not None else None,
            "coding_score": float(row["coding_score"]) if row["coding_score"] is not None else None,
        }

    first = sessions[0]
    latest = sessions[-1]
    best = max(sessions, key=lambda r: r["core_composite"] if r["core_composite"] is not None else -1)
    return {"first": _fmt(first), "latest": _fmt(latest), "best": _fmt(best), "attempt_count": len(sessions)}


def _summarize_coding(submissions: list[dict]) -> dict | None:
    finals = [s for s in submissions if s.get("is_final") and s.get("tests_total")]
    if not finals:
        return None
    best = max(finals, key=lambda s: s["tests_passed"] / s["tests_total"])
    return {"tests_passed": best["tests_passed"], "tests_total": best["tests_total"], "attempt_count": len(finals)}


def _parse_jsonb(value):
    if isinstance(value, str):
        import json
        return json.loads(value)
    return value


def build_candidate_report_xlsx(report: dict) -> bytes:
    """Batch 7 export (DPR §20 "per-candidate XLSX"). One sheet, plain
    key/value + a dimensions table — this prototype's report has no
    multi-sheet structure worth splitting yet (no trend history embedded
    here; that's its own endpoint)."""
    from openpyxl import Workbook

    wb = Workbook()
    ws = wb.active
    ws.title = "Candidate Report"
    ws.append(["Session ID", report["session_id"]])
    ws.append(["Declared stack", report.get("declared_stack")])
    if report.get("provisional"):
        ws.append(["Status", "PROVISIONAL — full evaluation not ready yet"])
    else:
        ws.append(["Core composite (1-5)", report.get("core_composite")])
        ws.append(["Core composite (/100)", report.get("core_composite_100")])
        ws.append(["Coding score (1-5)", report.get("coding_score")])
        ws.append([])
        ws.append(["Dimension", "Level", "Descriptor", "Confidence"])
        for d in report.get("dimensions", []):
            ws.append([d["dimension"], d["level"], d["descriptor"], d["confidence"]])
        ws.append([])
        ws.append(["Next actions"])
        for action in report.get("next_actions", []):
            ws.append([action])

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


# --- FastAPI routes ----------------------------------------------------------
# Imported/mounted by server/main.py via app.include_router(reports.router) —
# get_principal/require_role/db.org_scope are passed in from there rather
# than reimplemented here, to avoid two copies of the auth dependency chain.

def register_routes(get_principal, require_role):
    @router.get("/candidate/{session_id}")
    async def get_candidate_report(session_id: str, principal: auth.Principal = Depends(get_principal)):
        async with db.org_scope(principal.organization_id) as conn:
            session = await db.get_session(session_id, conn=conn)
            if session is None or str(session.get("organization_id")) != principal.organization_id:
                raise HTTPException(404, "No such session")
            is_owner = str(session.get("candidate_id")) == principal.user_id
            if not is_owner:
                require_role(principal, "faculty_reviewer", "placement_officer", "org_admin")
            report = await build_candidate_report(session_id, conn)
            if is_owner:
                await db.mark_report_opened(session_id, conn=conn)
        return report

    @router.get("/candidate/{session_id}/export.xlsx")
    async def export_candidate_report_xlsx(session_id: str, principal: auth.Principal = Depends(get_principal)):
        async with db.org_scope(principal.organization_id) as conn:
            session = await db.get_session(session_id, conn=conn)
            if session is None or str(session.get("organization_id")) != principal.organization_id:
                raise HTTPException(404, "No such session")
            is_owner = str(session.get("candidate_id")) == principal.user_id
            if not is_owner:
                require_role(principal, "faculty_reviewer", "placement_officer", "org_admin")
            report = await build_candidate_report(session_id, conn)
        xlsx_bytes = build_candidate_report_xlsx(report)
        return StreamingResponse(
            io.BytesIO(xlsx_bytes),
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": f'attachment; filename="report_{session_id}.xlsx"'},
        )

    @router.get("/staff/{session_id}")
    async def get_staff_report(session_id: str, principal: auth.Principal = Depends(get_principal)):
        require_role(principal, "faculty_reviewer", "placement_officer", "org_admin")
        async with db.org_scope(principal.organization_id) as conn:
            session = await db.get_session(session_id, conn=conn)
            if session is None or str(session.get("organization_id")) != principal.organization_id:
                raise HTTPException(404, "No such session")
            return await build_staff_report(session_id, conn)

    @router.get("/trend/{candidate_id}")
    async def get_trend(candidate_id: str, principal: auth.Principal = Depends(get_principal)):
        if principal.user_id != candidate_id:
            require_role(principal, "faculty_reviewer", "placement_officer", "org_admin")
        async with db.org_scope(principal.organization_id) as conn:
            return await build_trend(principal.organization_id, candidate_id, conn)

    return router
