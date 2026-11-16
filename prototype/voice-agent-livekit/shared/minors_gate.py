"""
Minors hard-gate — DPR §26.3, Batch 9 of the 2026-09-24 gap-closure plan.

"A hard gate at session start blocks camera monitoring/gaze analysis for a
candidate under 18 without a recorded parental-consent flag on their `users`
row — the interview itself still proceeds." Only the PROCTORING/monitoring
capability is gated here; nothing in this module touches whether the voice
interview itself can start (that stays gated by consent + resume-confirmation
only, see server/main.py's /api/token).

Pure — no I/O, no datetime.now()/date.today() call inside, same reasoning as
shared/attempt_guardrails.py: the caller supplies `today` explicitly so this
is deterministic and directly testable without mocking a clock.
"""
from dataclasses import dataclass
from datetime import date

AGE_OF_MAJORITY = 18


def compute_age(date_of_birth: date, today: date) -> int:
    years = today.year - date_of_birth.year
    had_birthday_this_year = (today.month, today.day) >= (date_of_birth.month, date_of_birth.day)
    return years if had_birthday_this_year else years - 1


@dataclass
class ProctoringEligibility:
    camera_monitoring_allowed: bool
    reason: str | None  # None when allowed; "minor_no_parental_consent" | "date_of_birth_unknown" otherwise


def check_camera_monitoring_eligibility(
    date_of_birth: date | None, parental_consent_recorded: bool, today: date,
) -> ProctoringEligibility:
    """DPR §26.3's exact rule: unknown DOB is treated as NOT eligible for
    camera monitoring, the same conservative direction as "under 18 without
    consent" — a roster row this prototype's own upload validation should
    normally prevent (server/main.py's /api/roster requires it for
    candidates), but a missing value must never default to "assume adult."
    """
    if date_of_birth is None:
        # Should be rare in practice: server/main.py's /api/roster upload
        # rejects a candidate row with no date_of_birth (a real gap this
        # phase's audit found and fixed — the CSV parser previously treated
        # it as optional, silently defeating this whole gate for any row
        # missing it). Still handled defensively here in case a row predates
        # that fix or DOB is cleared some other way.
        return ProctoringEligibility(camera_monitoring_allowed=False, reason="date_of_birth_unknown")
    if compute_age(date_of_birth, today) < AGE_OF_MAJORITY and not parental_consent_recorded:
        return ProctoringEligibility(camera_monitoring_allowed=False, reason="minor_no_parental_consent")
    return ProctoringEligibility(camera_monitoring_allowed=True, reason=None)
