"""
Attempt guardrails — DPR §9.5, Batch 8 of the 2026-09-24 gap-closure plan.

Two independent gates on starting a new full interview, both read off the
candidate's own session history (db.get_candidate_sessions, a Batch 1
addition never consumed until now):
  1. Cooldown: no new attempt within COOLDOWN_HOURS of their last COMPLETED
     session's completed_at.
  2. Report-viewed: their most recent completed session's report must have
     been opened (interview_sessions.report_opened_at, set by
     server/reports.py) before they can start another attempt — DPR's
     framing is "review before you retry," not "retry is free."

Pure — no I/O, no datetime.now() call inside (the caller passes `now`
explicitly, purely so this is deterministic/directly testable without
mocking a clock). The wiring (server/main.py's /api/attempt-eligibility)
fetches the session rows and passes `now=datetime.now(timezone.utc)`.
"""
from dataclasses import dataclass
from datetime import datetime, timedelta

COOLDOWN_HOURS = 12


@dataclass
class EligibilityResult:
    eligible: bool
    reason: str | None  # None when eligible; "cooldown" | "report_not_opened" otherwise
    detail: str | None = None


def check_attempt_eligibility(previous_sessions: list[dict], now: datetime) -> EligibilityResult:
    """`previous_sessions` is db.get_candidate_sessions's return shape,
    already ordered started_at DESC — the first COMPLETED one found is the
    "most recent completed session" both gates key off. A candidate with no
    completed sessions yet (first attempt, or every prior attempt was
    abandoned mid-interview) is always eligible."""
    most_recent_completed = next(
        (s for s in previous_sessions if s.get("status") == "completed" and s.get("completed_at") is not None),
        None,
    )
    if most_recent_completed is None:
        return EligibilityResult(eligible=True, reason=None)

    completed_at = most_recent_completed["completed_at"]
    elapsed = now - completed_at
    if elapsed < timedelta(hours=COOLDOWN_HOURS):
        remaining = timedelta(hours=COOLDOWN_HOURS) - elapsed
        return EligibilityResult(
            eligible=False, reason="cooldown",
            detail=f"Next attempt available in {remaining.total_seconds() / 3600:.1f}h",
        )

    if most_recent_completed.get("report_opened_at") is None:
        return EligibilityResult(
            eligible=False, reason="report_not_opened",
            detail="Open your previous interview's report before starting another attempt.",
        )

    return EligibilityResult(eligible=True, reason=None)
