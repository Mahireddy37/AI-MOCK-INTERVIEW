"""
Tenancy isolation — DPR §29's Phase 1 exit criterion, formalized as a
permanent regression test (Batch 10 of the 2026-09-24 gap-closure plan;
this exact check was run ad hoc during Batch 1 and found the two real RLS
bugs documented in shared/schema.sql/shared/db.py — this file keeps it
runnable going forward instead of discarding it, per this repo's convention
for scratch tests that turn out to be worth keeping).

Requires a LIVE Postgres (infra/docker-compose.yml's `postgres` service) —
not run in CI (this prototype has no CI configured at all yet). Run with:

    python tests/test_tenancy_isolation.py

Exits non-zero (via assert -> traceback) on any failure, prints a pass line
per check on success — same convention as every other test script in this
repo, not pytest (this codebase has never used a test framework, and
introducing one for three files isn't worth the new dependency).
"""
import asyncio
import os
import sys
import uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "shared"))
os.environ.setdefault("DATABASE_URL", "postgresql://interview_app_rls:localdev_rls@localhost:55432/interview_app")
os.environ.setdefault("ADMIN_DATABASE_URL", "postgresql://interview_app:localdev@localhost:55432/interview_app")

import db


async def main() -> None:
    await db.init_schema()

    org_a = str(uuid.uuid4())
    org_b = str(uuid.uuid4())
    await db.create_organization(org_a, "Tenant A")
    await db.create_organization(org_b, "Tenant B")

    async with db.org_scope(org_a) as conn:
        session_a = str(uuid.uuid4())
        await db.create_session(session_a, "MERN", {}, organization_id=org_a, conn=conn)
        await db.insert_turn(session_a, 0, "candidate", "org A's secret transcript line", conn=conn)

    async with db.org_scope(org_b) as conn:
        session_b = str(uuid.uuid4())
        await db.create_session(session_b, "Java", {}, organization_id=org_b, conn=conn)
        await db.insert_turn(session_b, 0, "candidate", "org B's secret transcript line", conn=conn)

    # Org B's connection must see NOTHING of org A's data — no application-
    # level WHERE clause is relied on here; if RLS were silently disabled,
    # this SELECT * would return org A's row too.
    async with db.org_scope(org_b) as conn:
        leaked_sessions = await conn.fetch("SELECT id FROM interview_sessions WHERE id = $1", session_a)
        assert leaked_sessions == [], "RLS LEAK: org B's connection could read org A's session row"
        leaked_turns = await conn.fetch("SELECT id FROM turns WHERE session_id = $1", session_a)
        assert leaked_turns == [], "RLS LEAK: org B's connection could read org A's turns via the EXISTS-subquery policy"
    print("PASS: org B cannot read org A's sessions or turns")

    # Symmetric: org B cannot WRITE into what looks like org A's session
    # (WITH CHECK, not just USING) — attempting a turn insert against org A's
    # session_id while scoped as org B must be rejected by RLS.
    async with db.org_scope(org_b) as conn:
        try:
            await db.insert_turn(session_a, 1, "candidate", "attempted cross-tenant write", conn=conn)
            raised = False
        except Exception:
            raised = True
        assert raised, "RLS LEAK: org B's connection could WRITE a turn into org A's session"
    print("PASS: org B cannot write into org A's session")

    # An UNSCOPED connection (no app.current_org_id set at all) must see
    # NEITHER tenant's data — the missing-WHERE-clause guarantee DPR §8.1
    # names explicitly ("a missing WHERE clause returns nothing").
    pool = await db.get_pool()
    async with pool.acquire() as conn:
        unscoped_a = await conn.fetch("SELECT id FROM interview_sessions WHERE id = $1", session_a)
        unscoped_b = await conn.fetch("SELECT id FROM interview_sessions WHERE id = $1", session_b)
        assert unscoped_a == [] and unscoped_b == [], "RLS LEAK: an unscoped connection could read tenant data"
    print("PASS: an unscoped connection sees neither tenant's data")

    # The restricted role must be a genuine non-superuser (the specific bug
    # this test caught the first time it ran, Batch 1) — RLS enforcement
    # depends entirely on this being false.
    async with db.org_scope(org_a) as conn:
        row = await conn.fetchrow("SELECT rolsuper FROM pg_roles WHERE rolname = current_user")
        assert row["rolsuper"] is False, "the application DB role must NOT be a Postgres superuser — RLS silently no-ops otherwise"
    print("PASS: the application role (interview_app_rls) is confirmed non-superuser")

    await db.close_pool()
    print("ALL TENANCY ISOLATION CHECKS PASSED")


if __name__ == "__main__":
    asyncio.run(main())
