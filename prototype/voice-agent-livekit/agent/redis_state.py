"""
Redis-backed hot InterviewState — DPR §7.3: "Redis holds hot InterviewState
for the turn loop... Loss of a Redis node costs the candidate one turn, not
the interview." Postgres (shared/db.py) remains the durable per-TURN record
(the transcript); this is the fast, frequently-overwritten snapshot of the
STATE MACHINE itself (stage, difficulty, ceiling, confidence notes) — a real
gap the 2026-09-23 audit found: that state previously lived ONLY in the
agent process's memory, nowhere else, so a crash lost the whole interview's
progress, not "one turn."

Scope, honestly stated: this phase builds and wires the WRITE side (every
turn/stage transition checkpoints InterviewState here) and the full
serialization contract, tested round-trip against a real Redis instance. It
does NOT build session RESUMPTION — reconnecting a crashed agent process to
the SAME LiveKit room/job and continuing an in-progress interview needs a
job-dispatch-level mechanism (detecting "this is a resumed session,"
rejoining the same room) that doesn't exist anywhere in this prototype yet;
that's separate, larger LiveKit-integration work. What's real today: the
state a resumption mechanism would need is now actually being persisted,
checkably, on every turn — see load_state()'s docstring for the one caller
this phase doesn't add.

Serialization note: InterviewState.stage_started_at is a time.monotonic()
value — its epoch is arbitrary per-process, so storing it raw would be
meaningless after a restart. We store the RELATIVE elapsed-seconds-in-stage
instead and reconstruct stage_started_at against the restoring process's OWN
time.monotonic() on load, so elapsed-time math keeps working correctly.
"""
import dataclasses
import json
import logging
import os
import time

import redis.asyncio as redis

from stage_machine import InterviewState, Stage

logger = logging.getLogger("redis_state")

REDIS_URL = os.environ.get("REDIS_URL", "redis://:localdev@localhost:6379/0")
# 3h — generous relative to the DPR §6.2 40-minute max interview, not tied
# to it precisely; just needs to comfortably outlive any single session.
STATE_TTL_SECONDS = int(os.environ.get("REDIS_STATE_TTL_SECONDS", 3 * 60 * 60))

_client: "redis.Redis | None" = None


def _get_client() -> "redis.Redis":
    global _client
    if _client is None:
        _client = redis.Redis.from_url(REDIS_URL, decode_responses=True)
    return _client


def _key(session_id: str) -> str:
    return f"interview_state:{session_id}"


def serialize_state(state: InterviewState) -> str:
    """Pure — no I/O, fully unit-testable independent of a real Redis
    connection."""
    data = dataclasses.asdict(state)
    data["_elapsed_in_stage_seconds"] = state.elapsed_in_stage()
    del data["stage_started_at"]  # meaningless across a process boundary, see module docstring
    return json.dumps(data)


def deserialize_state(raw: str) -> InterviewState:
    """Pure — no I/O, fully unit-testable. Inverse of serialize_state()."""
    data = json.loads(raw)
    elapsed = data.pop("_elapsed_in_stage_seconds")
    stages = [Stage(**s) for s in data.pop("stages")]
    state = InterviewState(stages=stages, **data)
    state.stage_started_at = time.monotonic() - elapsed
    return state


async def save_state(session_id: str, state: InterviewState) -> None:
    """Fire-and-forget checkpoint, called on every turn and stage transition
    (see agent.py) — a failure here must never affect the interview, same
    non-blocking principle as every other external call in this prototype."""
    try:
        client = _get_client()
        await client.set(_key(session_id), serialize_state(state), ex=STATE_TTL_SECONDS)
    except Exception:
        logger.warning("Failed to checkpoint InterviewState for session %s to Redis", session_id, exc_info=True)


async def load_state(session_id: str) -> InterviewState | None:
    """Returns None on any failure OR if no checkpoint exists — callers
    should fall back to constructing a fresh InterviewState, exactly like a
    cache miss. NOT currently called anywhere in agent.py's entrypoint():
    session_id is always freshly generated today (no resumption trigger
    exists yet, see module docstring), so there's nothing to load in
    practice. Implemented and tested now so the capability is real and
    ready the moment a resumption mechanism exists, rather than another
    round of "build the whole thing later.\""""
    try:
        client = _get_client()
        raw = await client.get(_key(session_id))
        if raw is None:
            return None
        return deserialize_state(raw)
    except Exception:
        logger.warning("Failed to load InterviewState checkpoint for session %s from Redis", session_id, exc_info=True)
        return None


async def close() -> None:
    global _client
    if _client is not None:
        await _client.aclose()
        _client = None
