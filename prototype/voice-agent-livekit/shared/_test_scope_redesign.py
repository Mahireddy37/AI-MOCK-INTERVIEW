"""Scratch regression test for the org_scope()/session_scope() redesign
(session-level GUC, no enclosing transaction, reset-on-release). Run once,
then delete."""
import asyncio
import os
import uuid

os.environ.setdefault("ADMIN_DATABASE_URL", "postgresql://interview_app:localdev@localhost:55432/interview_app")
os.environ.setdefault("DATABASE_URL", "postgresql://interview_app_rls:localdev_rls@localhost:55432/interview_app")

import db


async def main():
    await db.init_schema()
    org_a = str(uuid.uuid4())
    org_b = str(uuid.uuid4())
    await db.create_organization(org_a, "Org A")
    await db.create_organization(org_b, "Org B")

    # --- Durability without exiting the block: a second, independent
    # connection must see a row the instant it's inserted, not only after
    # the org_scope() block ends. ---
    async with db.org_scope(org_a) as conn:
        sess_id = str(uuid.uuid4())
        await db.create_session(sess_id, "Java/Spring", {}, organization_id=org_a, conn=conn)

        async with db.org_scope(org_a) as other_conn:
            visible = await db.get_session(sess_id, conn=other_conn)
            assert visible is not None, "a write must be durable immediately, not held until the block exits"
        print("OK: a write inside org_scope() is visible to an independent connection before the block ends")

    # --- Isolation still holds under the new session-level scheme ---
    async with db.org_scope(org_b) as conn:
        cross = await db.get_session(sess_id, conn=conn)
        assert cross is None, f"org B must still not see org A's session — leaked: {cross}"
    print("OK: cross-tenant isolation still holds with session-level set_config")

    # --- Reset-on-release: acquiring the pool bare afterwards must see nothing ---
    pool = await db.get_pool()
    async with pool.acquire() as bare:
        row = await bare.fetchrow("SELECT * FROM interview_sessions WHERE id = $1", sess_id)
        assert row is None, "GUC must be reset before the connection returns to the pool"
    print("OK: org_scope() resets app.current_org_id before releasing the connection")

    # --- session_scope(None) — anonymous fallback via the admin pool ---
    async with db.session_scope(None) as conn:
        anon_sess = str(uuid.uuid4())
        await db.create_session(anon_sess, None, {}, organization_id=None, conn=conn)
        row = await conn.fetchrow("SELECT id FROM interview_sessions WHERE id = $1", anon_sess)
        assert row is not None
    print("OK: session_scope(None) persists an anonymous session via the admin pool")

    # --- session_scope(org_id) — real tenancy path ---
    async with db.session_scope(org_a) as conn:
        row = await db.get_session(sess_id, conn=conn)
        assert row is not None
    print("OK: session_scope(org_id) behaves exactly like org_scope(org_id)")

    await db.close_pool()
    print("\nALL SCOPE-REDESIGN CHECKS PASSED")


asyncio.run(main())
