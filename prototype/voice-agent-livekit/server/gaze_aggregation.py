"""
Gaze episode derivation — DPR §17.7.

Turns the flat gaze_zone_change event log into actual episodes (start/end/
duration per continuous zone) and flags ones exceeding a duration threshold.
This is the aggregation step production does asynchronously over
integrity_events (PLAN.md §5/§13) — structure over the raw log, still not a
verdict of any kind, same as everything else in the proctoring subsystem.

Deviation from DPR §17.3/§17.7, documented (matches the note in
static/proctoring.js's header): `mean_confidence` here is a placeholder 1.0
for every episode, since the current zone heuristic (head-pose only) doesn't
produce a real per-frame confidence the way a trained classifier would. When
that classifier exists, its confidence slots into this same field unchanged —
this aggregation logic doesn't need to change, only the producer of the
zone events does.

Pure functions, no FastAPI/DB — fully unit-testable with synthetic event
lists, which is how this was actually verified (see the test run in the repo
history / README, not a live camera).
"""
from datetime import datetime, timedelta, timezone

FLAGGED_ZONES = {"off_down", "off_left", "off_right", "face_absent"}
FLAG_DURATION_THRESHOLD_MS = 3000  # DPR §17.7's own example implies a few-seconds order of magnitude


def _parse_ts(ts: str) -> datetime:
    return datetime.fromisoformat(ts.replace("Z", "+00:00"))


def derive_gaze_episodes(events: list[dict], now: datetime | None = None) -> dict:
    """`events`: the full integrity_events log (any event_type) — filtered to
    gaze_zone_change here. `now` is injectable for deterministic testing;
    defaults to the real current time (used only to size the still-open final
    episode's duration, if the zone hasn't changed again since)."""
    now = now or datetime.now(timezone.utc)

    zone_events = sorted(
        (e for e in events if e.get("event_type") == "gaze_zone_change"),
        key=lambda e: e["client_timestamp"],
    )

    episodes = []
    for i, evt in enumerate(zone_events):
        zone = evt.get("payload", {}).get("zone")
        start_ts = evt["client_timestamp"]
        start_dt = _parse_ts(start_ts)

        if i + 1 < len(zone_events):
            end_ts = zone_events[i + 1]["client_timestamp"]
            duration_ms = (_parse_ts(end_ts) - start_dt).total_seconds() * 1000
            ongoing = False
        else:
            end_ts = None
            duration_ms = (now - start_dt).total_seconds() * 1000
            ongoing = True

        flagged = zone in FLAGGED_ZONES and duration_ms >= FLAG_DURATION_THRESHOLD_MS

        episodes.append(
            {
                "zone": zone,
                "start_ts": start_ts,
                "end_ts": end_ts,
                "duration_ms": round(duration_ms, 1),
                "mean_confidence": 1.0,  # placeholder — see module docstring
                "ongoing": ongoing,
                "flagged": flagged,
            }
        )

    flagged_episodes = [e for e in episodes if e["flagged"]]
    aggregate = {
        "total_episodes": len(episodes),
        "flagged_episode_count": len(flagged_episodes),
        "flagged_total_duration_ms": round(sum(e["duration_ms"] for e in flagged_episodes), 1),
        "by_zone": {zone: sum(1 for e in episodes if e["zone"] == zone) for zone in sorted({e["zone"] for e in episodes})},
    }

    return {"episodes": episodes, "aggregate": aggregate}


# End-to-end buildout phase (DPR §17.2: gaze-vs-keystroke cross-referencing
# during the coding stage) — correlates gaze-off-screen episodes against
# `keystroke_heartbeat` events (server/static/monaco-coding.js, throttled to
# once per 10s while the coding stage is visible) to flag "off-screen while
# allegedly still typing" episodes: a candidate whose gaze leaves the screen
# for an extended stretch WHILE keystrokes keep arriving is a materially
# different signal than simply looking away while idle (which is common and
# unremarkable — thinking, stretching). Still just an additional FLAG on the
# existing episode, never a verdict — same DPR §4/§17.1 principle every
# other proctoring signal in this codebase already follows.
KEYSTROKE_PROXIMITY_MS = 5000  # a keystroke within this window of an episode counts as "still typing"


def flag_gaze_during_active_typing(episodes: list[dict], events: list[dict]) -> list[dict]:
    """Pure. `episodes` from derive_gaze_episodes() above; `events` the same
    full event list derive_gaze_episodes() was given (filtered here to
    `keystroke_heartbeat` internally). Returns a NEW list — does not mutate
    `episodes` in place — with `flagged_during_typing: bool` added to every
    episode. An episode with no `end_ts` (still ongoing) is checked against
    `now`-independent logic: any keystroke at or after its `start_ts` counts,
    since there's no end boundary yet to bound the window by."""
    keystroke_ts = sorted(
        _parse_ts(e["client_timestamp"]) for e in events
        if e.get("event_type") == "keystroke_heartbeat" and e.get("client_timestamp")
    )

    def _has_nearby_keystroke(start_ts: str, end_ts: str | None) -> bool:
        if not keystroke_ts:
            return False
        start_dt = _parse_ts(start_ts) - timedelta(milliseconds=KEYSTROKE_PROXIMITY_MS)
        end_dt = (_parse_ts(end_ts) if end_ts else keystroke_ts[-1]) + timedelta(milliseconds=KEYSTROKE_PROXIMITY_MS)
        return any(start_dt <= ts <= end_dt for ts in keystroke_ts)

    result = []
    for episode in episodes:
        flagged_during_typing = (
            episode["zone"] in FLAGGED_ZONES
            and _has_nearby_keystroke(episode["start_ts"], episode["end_ts"])
        )
        result.append({**episode, "flagged_during_typing": flagged_during_typing})
    return result
