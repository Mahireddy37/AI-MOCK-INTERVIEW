"""
Cohort analytics — DPR §8.4, Batch 7 of the 2026-09-24 gap-closure plan.

Reads a cohort's members (cohort_memberships, Batch 1) and each member's
MOST RECENT completed+evaluated session (db.get_latest_evaluations_for_candidates)
— "most recent attempt," never a first or stale one, per that function's
own docstring. A candidate with no evaluated session yet is reported
separately as "not yet attempted," never folded into the distribution as a
zero — a missing score and an earned zero mean very different things to a
placement officer looking at this.

Readiness bands (0-40 / 40-70 / 70-100 on core_composite_100) are a PRODUCT
decision this module had to make SOMETHING to ship a distribution at all —
DPR doesn't specify exact cutoffs anywhere read so far. Flagged the same way
CONSENT_ITEMS in server/main.py flags its own draft-not-reviewed copy:
these thresholds need a real product/placement-office sign-off before they
drive any actual decision, not a silent invented default.

Triage queue: four criteria now, all backed by real persisted data —
zero-passing-tests and implausibly-fast full-pass solutions (see
db.get_final_code_submissions_for_candidates's docstring), plus (end-to-end
buildout phase) large-paste-events and flagged-integrity-episodes, now that
proctoring events are session-scoped (db.get_proctoring_events_for_candidates,
shared/db.py's `proctoring_events` table — was: no session_id anywhere,
server/main.py's own long-standing documented gap, closed this phase).
"""
import io

import db
from gaze_aggregation import derive_gaze_episodes
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse

import auth

router = APIRouter(prefix="/api/cohorts", tags=["cohort-analytics"])

READINESS_BANDS = [
    (0, 40, "not_ready"),
    (40, 70, "developing"),
    (70, 100.0001, "ready"),  # upper-inclusive of 100
]

IMPLAUSIBLY_FAST_SECONDS = 45  # a full-pass submission this fast after stage start is a triage signal, not proof of anything


def _band_for(score: float) -> str:
    for low, high, label in READINESS_BANDS:
        if low <= score < high:
            return label
    return "not_ready"


def compute_readiness_distribution(evaluations: list[dict]) -> dict:
    """Pure. `evaluations` is db.get_latest_evaluations_for_candidates's
    return shape. Candidates with core_composite_100 still None (an
    evaluation exists but predates this column, or the core_composite
    dimensions genuinely couldn't be scored) are excluded from the banded
    distribution and counted separately, same "missing != zero" principle."""
    counts = {"not_ready": 0, "developing": 0, "ready": 0}
    unscored = 0
    for e in evaluations:
        score = e.get("core_composite_100")
        if score is None:
            unscored += 1
            continue
        counts[_band_for(float(score))] += 1
    return {"bands": counts, "unscored_count": unscored, "evaluated_count": len(evaluations)}


def compute_dimension_heatmap(dimension_scores: list[dict]) -> dict:
    """Pure. Average `level` per dimension across a cohort's latest
    evaluations — db.get_dimension_scores_for_candidates's return shape."""
    sums: dict[str, float] = {}
    counts: dict[str, int] = {}
    for row in dimension_scores:
        dim = row["dimension"]
        sums[dim] = sums.get(dim, 0) + row["level"]
        counts[dim] = counts.get(dim, 0) + 1
    return {dim: round(sums[dim] / counts[dim], 2) for dim in sums}


LARGE_PASTE_CHAR_THRESHOLD = 200  # a pasted chunk this size is a triage signal, not proof of anything


def compute_triage_queue(final_code_submissions: list[dict], proctoring_events: list[dict] | None = None) -> dict:
    """Pure. `proctoring_events` (end-to-end buildout phase): rows from
    db.get_proctoring_events_for_candidates, already ordered per (candidate,
    session) — grouped by session_id here before deriving gaze episodes,
    since an episode is a per-SESSION concept, then rolled up to the
    candidate level for the triage list (one flagged episode anywhere is
    enough to surface the candidate)."""
    zero_passing: list[str] = []
    implausibly_fast: list[str] = []
    for row in final_code_submissions:
        candidate_id = str(row["candidate_id"])
        tests_total = row.get("tests_total") or 0
        tests_passed = row.get("tests_passed") or 0
        if tests_total > 0 and tests_passed == 0 and candidate_id not in zero_passing:
            zero_passing.append(candidate_id)
        if (
            tests_total > 0 and tests_passed == tests_total
            and row.get("started_at") and row.get("submitted_at")
            and (row["submitted_at"] - row["started_at"]).total_seconds() <= IMPLAUSIBLY_FAST_SECONDS
            and candidate_id not in implausibly_fast
        ):
            implausibly_fast.append(candidate_id)

    large_paste: list[str] = []
    flagged_integrity: list[str] = []
    sessions: dict[str, dict] = {}  # session_id -> {"candidate_id": ..., "events": [...]}
    for evt in proctoring_events or []:
        candidate_id = evt["candidate_id"]
        session_id = evt["session_id"]
        if evt.get("event_type") in ("paste_event", "code_paste_event"):
            char_count = (evt.get("payload") or {}).get("char_count") or 0
            if char_count >= LARGE_PASTE_CHAR_THRESHOLD and candidate_id not in large_paste:
                large_paste.append(candidate_id)
        sessions.setdefault(session_id, {"candidate_id": candidate_id, "events": []})["events"].append(evt)

    for session in sessions.values():
        episodes = derive_gaze_episodes(session["events"])["episodes"]
        if any(e["flagged"] for e in episodes) and session["candidate_id"] not in flagged_integrity:
            flagged_integrity.append(session["candidate_id"])

    return {
        "zero_passing_tests": zero_passing,
        "implausibly_fast_solutions": implausibly_fast,
        "large_paste_events": large_paste,
        "flagged_integrity_episodes": flagged_integrity,
    }


def build_cohort_summary_pdf(cohort_id: str, analytics: dict) -> bytes:
    """Batch 7 export (DPR §20 "cohort summary PDF"). Plain paragraphs/
    tables via reportlab's Platypus layer — no charting library; the
    readiness distribution is rendered as a text-based bar (a string of
    block characters proportional to count) rather than a real chart image,
    good enough for a summary document without pulling in matplotlib."""
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import LETTER
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    styles = getSampleStyleSheet()
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=LETTER)
    story = [Paragraph(f"Cohort Summary — {cohort_id}", styles["Title"]), Spacer(1, 12)]

    dist = analytics["readiness_distribution"]
    story.append(Paragraph(f"Members evaluated: {dist['evaluated_count']} (unscored: {dist['unscored_count']})", styles["Normal"]))
    band_rows = [["Band", "Count", ""]]
    for band, count in dist["bands"].items():
        band_rows.append([band, str(count), "█" * count])
    band_table = Table(band_rows, colWidths=[120, 60, 200])
    band_table.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), 0.5, colors.grey), ("BACKGROUND", (0, 0), (-1, 0), colors.lightgrey)]))
    story.append(Spacer(1, 8))
    story.append(Paragraph("Readiness distribution (core_composite_100 band)", styles["Heading2"]))
    story.append(band_table)

    heatmap = analytics["dimension_heatmap"]
    heat_rows = [["Dimension", "Avg level (1-5)"]] + [[dim, str(level)] for dim, level in heatmap.items()]
    heat_table = Table(heat_rows, colWidths=[220, 160])
    heat_table.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), 0.5, colors.grey), ("BACKGROUND", (0, 0), (-1, 0), colors.lightgrey)]))
    story.append(Spacer(1, 16))
    story.append(Paragraph("Dimension heatmap (cohort average)", styles["Heading2"]))
    story.append(heat_table)

    triage = analytics["triage_queue"]
    story.append(Spacer(1, 16))
    story.append(Paragraph("Triage queue", styles["Heading2"]))
    story.append(Paragraph(f"Zero-passing-tests: {len(triage['zero_passing_tests'])} candidate(s)", styles["Normal"]))
    story.append(Paragraph(f"Implausibly-fast solutions: {len(triage['implausibly_fast_solutions'])} candidate(s)", styles["Normal"]))
    story.append(Paragraph(f"Large paste events: {len(triage['large_paste_events'])} candidate(s)", styles["Normal"]))
    story.append(Paragraph(f"Flagged integrity episodes: {len(triage['flagged_integrity_episodes'])} candidate(s)", styles["Normal"]))

    doc.build(story)
    return buf.getvalue()


# --- FastAPI routes ----------------------------------------------------------
# Same pattern as server/reports.py's register_routes — mounted by
# server/main.py via app.include_router(cohort_analytics.register_routes(...)).

def register_routes(get_principal, require_role):
    @router.get("/{cohort_id}/analytics")
    async def get_cohort_analytics(cohort_id: str, principal: auth.Principal = Depends(get_principal)):
        require_role(principal, "faculty_reviewer", "placement_officer", "org_admin")
        async with db.org_scope(principal.organization_id) as conn:
            member_ids = await db.get_cohort_member_ids(principal.organization_id, cohort_id, conn)
            if not member_ids:
                raise HTTPException(404, "No such cohort, or it has no members")
            evaluations = await db.get_latest_evaluations_for_candidates(principal.organization_id, member_ids, conn)
            dimension_scores = await db.get_dimension_scores_for_candidates(principal.organization_id, member_ids, conn)
            final_submissions = await db.get_final_code_submissions_for_candidates(principal.organization_id, member_ids, conn)
            proctoring_events = await db.get_proctoring_events_for_candidates(principal.organization_id, member_ids, conn)

        return {
            "cohort_id": cohort_id,
            "member_count": len(member_ids),
            "readiness_distribution": compute_readiness_distribution(evaluations),
            "dimension_heatmap": compute_dimension_heatmap(dimension_scores),
            "triage_queue": compute_triage_queue(final_submissions, proctoring_events),
        }

    @router.get("/{cohort_id}/analytics/export.pdf")
    async def export_cohort_summary_pdf(cohort_id: str, principal: auth.Principal = Depends(get_principal)):
        analytics = await get_cohort_analytics(cohort_id, principal)  # reuses the same handler + its own auth gate
        pdf_bytes = build_cohort_summary_pdf(cohort_id, analytics)
        return StreamingResponse(
            io.BytesIO(pdf_bytes), media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="cohort_{cohort_id}_summary.pdf"'},
        )

    return router
