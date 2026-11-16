"""
Session-scoped proctoring event isolation — end-to-end buildout phase
(2026-09-25). Extends test_tenancy_isolation.py's exact pattern to the new
`proctoring_events` table, which replaced server/main.py's old single
global in-memory `_integrity_events` list — the architectural gap
docs/handoffs/proctoring.md flagged as blocking the staff report's
integrity timeline and the cohort triage queue's integrity rows.

Two things this guards against, both real risks the new table introduces:
  1. Cross-tenant leakage (same RLS-bypass risk every other tenant table in
     this schema already has a permanent test for — proctoring_events uses
     the EXISTS-back-to-interview_sessions RLS pattern, same as turns/claims,
     not yet independently proven for this specific new table).
  2. Cross-SESSION leakage within the SAME tenant — a candidate's gaze/
     paste/keystroke events must never be readable via a DIFFERENT session's
     lookup, even one belonging to the same organization. This is a NEW risk
     class the tenancy-only tests don't cover: RLS here scopes by
     organization, not by session, so session-level isolation is an
     APPLICATION-layer guarantee (db.get_proctoring_events(session_id, ...)
     filtering by session_id) that a live test should actually confirm
     rather than assume from reading the WHERE clause.

Requires a LIVE Postgres (infra/docker-compose.yml's `postgres` service).
Run with:

    python tests/test_session_scoped_proctoring.py
"""
import asyncio
import os
import sys
import uuid
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "shared"))
os.environ.setdefault("DATABASE_URL", "postgresql://interview_app_rls:localdev_rls@localhost:55432/interview_app")
os.environ.setdefault("ADMIN_DATABASE_URL", "postgresql://interview_app:localdev@localhost:55432/interview_app")

import db


async def main() -> None:
    await db.init_schema()

    org_a = str(uuid.uuid4())
    org_b = str(uuid.uuid4())
    await db.create_organization(org_a, "Proctoring Test Tenant A")
    await db.create_organization(org_b, "Proctoring Test Tenant B")

    session_a1 = str(uuid.uuid4())
    session_a2 = str(uuid.uuid4())
    session_b1 = str(uuid.uuid4())

    # A real event always carries client_timestamp (the browser's own
    # new Date().toISOString()) — passed explicitly here so this test
    # exercises the SAME shape a live candidate session actually sends,
    # not the function's None default (which is a real, distinct code path
    # get_proctoring_events already handles correctly, just not what this
    # test is checking).
    now_iso = datetime.now(timezone.utc)

    async with db.org_scope(org_a) as conn:
        await db.create_session(session_a1, "MERN", {}, organization_id=org_a, conn=conn)
        await db.create_session(session_a2, "MERN", {}, organization_id=org_a, conn=conn)
        await db.insert_proctoring_event(session_a1, "gaze_zone_change", {"zone": "off_left"}, client_timestamp=now_iso, conn=conn)
        await db.insert_proctoring_event(session_a1, "paste_event", {"char_count": 500}, client_timestamp=now_iso, conn=conn)
        await db.insert_proctoring_event(session_a2, "gaze_zone_change", {"zone": "on_screen"}, client_timestamp=now_iso, conn=conn)

    async with db.org_scope(org_b) as conn:
        await db.create_session(session_b1, "Java", {}, organization_id=org_b, conn=conn)
        await db.insert_proctoring_event(session_b1, "gaze_zone_change", {"zone": "off_down"}, client_timestamp=now_iso, conn=conn)

    # 1. Cross-tenant isolation (same class of check as test_tenancy_isolation.py,
    # applied to this specific new table).
    async with db.org_scope(org_b) as conn:
        leaked = await conn.fetch("SELECT id FROM proctoring_events WHERE session_id = $1", session_a1)
        assert leaked == [], "RLS LEAK: org B's connection could read org A's proctoring events"
    print("PASS: org B cannot read org A's proctoring events")

    async with db.org_scope(org_b) as conn:
        try:
            await db.insert_proctoring_event(session_a1, "blocked_copy", {}, conn=conn)
            raised = False
        except Exception:
            raised = True
        assert raised, "RLS LEAK: org B's connection could WRITE a proctoring event into org A's session"
    print("PASS: org B cannot write a proctoring event into org A's session")

    # 2. Session-level isolation WITHIN the same tenant — the new risk class
    # this table specifically introduces (turns/claims already have this
    # property by construction since they're always queried by session_id
    # too, but it was never independently proven live for this table).
    async with db.org_scope(org_a) as conn:
        session_a1_events = await db.get_proctoring_events(session_a1, conn=conn)
        session_a2_events = await db.get_proctoring_events(session_a2, conn=conn)

    assert len(session_a1_events) == 2, f"expected exactly 2 events for session_a1, got {len(session_a1_events)}"
    assert len(session_a2_events) == 1, f"expected exactly 1 event for session_a2, got {len(session_a2_events)}"
    a1_types = {e["event_type"] for e in session_a1_events}
    a2_types = {e["event_type"] for e in session_a2_events}
    assert a1_types == {"gaze_zone_change", "paste_event"}, a1_types
    assert a2_types == {"gaze_zone_change"}, a2_types
    assert "paste_event" not in a2_types, "session_a2's query must not see session_a1's paste_event — same-tenant, different-session leakage"
    print("PASS: two sessions in the SAME organization do not see each other's proctoring events")

    # 3. payload/client_timestamp come back as usable Python types (dict,
    # ISO string), not raw JSONB text or asyncpg datetime objects — the
    # exact shape gaze_aggregation.py's/attention_aggregation.py's
    # _parse_ts()/dict-indexing logic requires (see db.get_proctoring_events'
    # own docstring for why this conversion exists).
    sample = session_a1_events[0]
    assert isinstance(sample["payload"], dict), f"payload must be a dict, got {type(sample['payload'])}"
    assert isinstance(sample["client_timestamp"], str), f"client_timestamp must be a str, got {type(sample['client_timestamp'])}"
    print("PASS: payload/client_timestamp are returned as usable Python types, not raw JSONB/datetime")

    await db.close_pool()
    print("ALL SESSION-SCOPED PROCTORING ISOLATION CHECKS PASSED")


if __name__ == "__main__":
    asyncio.run(main())
