"""
Audit logging — DPR §5/§25: every cross-organization access by a platform
admin is recorded (actor, reason, scope, duration) and visible to the
affected org admin. The audit row is written BEFORE access is granted, never
after — a crash mid-access still leaves the record, which is the entire
point of an audit trail.

audit_log itself carries no RLS (see schema.sql's note on it): writes only
ever go through break_glass()/log_action() below, never a raw INSERT from
elsewhere, so there is no cross-tenant write to guard against; reads are
app-layer filtered by organization_id (get_org_audit_log), the same
"convenience filter over an already-scoped read" DPR §8.1 treats as fine
when RLS isn't the thing actually doing the protecting.
"""
import time
from contextlib import asynccontextmanager

import db


async def log_action(
    *,
    actor_user_id: str | None,
    actor_role: str | None,
    action: str,
    organization_id: str | None,
    reason: str | None = None,
    scope: str | None = None,
) -> None:
    """Ordinary (non-break-glass) audit entry — e.g. an org_admin viewing
    their own org's roster. Runs via the admin pool since audit_log has no
    RLS to satisfy either way."""
    admin_pool = await db.get_admin_pool()
    await admin_pool.execute(
        """
        INSERT INTO audit_log (actor_user_id, actor_role, action, organization_id, reason, scope)
        VALUES ($1, $2, $3, $4, $5, $6)
        """,
        actor_user_id, actor_role, action, organization_id, reason, scope,
    )


@asynccontextmanager
async def break_glass(
    *,
    actor_user_id: str,
    actor_role: str,
    action: str,
    organization_id: str | None,
    reason: str,
    scope: str,
    conn=None,
):
    """DPR §5: platform-admin cross-org access to CANDIDATE CONTENT
    specifically (operational metadata needs no break-glass at all — that's
    just a normal admin-pool read). Logged BEFORE access is granted:
    the audit_log row is inserted and durably committed as its own
    statement, THEN app.platform_admin_breakglass is set — never the other
    order. Uses session-level set_config (NOT transaction-local) because the
    flag must stay active across every statement the caller runs inside the
    `with` block, not just one transaction; it's explicitly reset to 'false'
    in `finally` regardless of how the block exits.
    """
    # `conn`: normally None (this function acquires and releases its own
    # admin-pool connection); a caller can supply one it already holds
    # (e.g. a test that needs to inspect the connection's GUC state AFTER
    # this context manager exits, which asyncpg forbids on a connection
    # that's already been released back to its pool).
    admin_pool = await db.get_admin_pool()
    owns_conn = conn is None
    if owns_conn:
        conn = await admin_pool.acquire()
    try:
        start = time.monotonic()
        row = await conn.fetchrow(
            """
            INSERT INTO audit_log (actor_user_id, actor_role, action, organization_id, reason, scope)
            VALUES ($1, $2, $3, $4, $5, $6) RETURNING id
            """,
            actor_user_id, actor_role, action, organization_id, reason, scope,
        )
        await conn.execute("SELECT set_config('app.platform_admin_breakglass', 'true', false)")
        try:
            yield conn
        finally:
            duration_ms = (time.monotonic() - start) * 1000
            await conn.execute("SELECT set_config('app.platform_admin_breakglass', 'false', false)")
            await conn.execute("UPDATE audit_log SET duration_ms = $1 WHERE id = $2", duration_ms, row["id"])
    finally:
        if owns_conn:
            await admin_pool.release(conn)


async def get_org_audit_log(organization_id: str, conn) -> list[dict]:
    """DPR §5: "surfaced to the org admin" — reads scoped to the caller's
    OWN org via their own org_scope()'d connection."""
    rows = await conn.fetch(
        "SELECT * FROM audit_log WHERE organization_id = $1 ORDER BY created_at DESC LIMIT 500",
        organization_id,
    )
    return [dict(r) for r in rows]
