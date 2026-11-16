"""
Async Postgres access layer — PLAN.md §5, DPR §8/§22.

Tenancy (added this phase, DPR §8): every tenant-owned table is protected by
RLS (see schema.sql's RLS section) keyed off the `app.current_org_id`
session-local GUC. `org_scope()` below is the ONLY correct way to set it —
it acquires ONE connection from the pool and holds it for an explicit
transaction, because a fresh `pool.execute()`/`pool.fetch()` call may be
served by a *different* physical connection each time (that's the whole
point of a pool), which would silently mean the GUC was never set for that
particular query. Every db.py function therefore accepts an optional `conn`
— pass the one `org_scope()` yielded, don't call with `conn=None` for
anything that's supposed to be tenant-scoped (that path exists for
init_schema() and a few genuinely pre-tenancy/global call sites only, and
under RLS it will see/write nothing for any tenant table — a very confusing
bug if hit by accident, not a security hole).

evaluations/dimension_scores are read and written by evaluator/evaluate_session.py,
a standalone script/process — deliberately NOT imported by or run inside
agent.py. This is the actual DPR §7.2 architectural invariant made concrete:
"the evaluator must never participate in the live interview loop" isn't just
a rule about timing (async vs. sync), it's enforced here by evaluation code
not existing in the voice-agent process's dependency tree at all.

session_id is still generated locally by the voice agent (uuid4) at the
start of each interview, unchanged from before tenancy — organization_id and
candidate_id (both new, DPR §8) are threaded in alongside it, not instead of
it; there is still exactly one place session identity is minted.

Uses asyncpg directly (no ORM) — deliberately minimal for a prototype;
PLAN.md §3 already specifies packages/py-shared/SQLAlchemy models for the
real monorepo. Both agent/ and server/ import this via the same sys.path
shim pattern as llm_client.py.

Verified against a real Postgres instance (2026-09-23, via `docker compose up`
in ../infra): every function that existed before this phase — init_schema,
create_session, insert_turn, get_session_transcript, get_session,
insert_code_submission, insert_execution_result, get_code_submissions,
create_evaluation, insert_dimension_score, complete_session — was run
end-to-end against the real container and confirmed correct. The tenancy
additions in this phase (org_scope, RLS-scoped queries, roster import) are
ALSO run against that same live container — see the isolation test this
phase adds — not just checked against asyncpg's API shape with a mocked pool.
"""
import logging
import os
from contextlib import asynccontextmanager
from datetime import datetime, timezone

import asyncpg

logger = logging.getLogger("db")

# Deliberately unprivileged — see schema.sql's header for why this must NOT
# be the same role as ADMIN_DATABASE_URL below (a superuser bypasses RLS
# unconditionally; this role owns nothing and has no elevated privilege, so
# RLS applies to it in full). Every regular db.py function connects via this.
DATABASE_URL = os.environ.get(
    "DATABASE_URL", "postgresql://interview_app_rls:localdev_rls@localhost:5432/interview_app"
)

# The original docker-compose POSTGRES_USER — a Postgres superuser (see
# schema.sql's header), used ONLY for schema DDL (init_schema, which also
# creates/grants the restricted role above). Never used for a regular query.
ADMIN_DATABASE_URL = os.environ.get(
    "ADMIN_DATABASE_URL", "postgresql://interview_app:localdev@localhost:5432/interview_app"
)

_pool: asyncpg.Pool | None = None
_admin_pool: asyncpg.Pool | None = None


async def get_pool() -> asyncpg.Pool:
    global _pool
    if _pool is None:
        _pool = await asyncpg.create_pool(DATABASE_URL, min_size=1, max_size=5)
    return _pool


async def get_admin_pool() -> asyncpg.Pool:
    global _admin_pool
    if _admin_pool is None:
        _admin_pool = await asyncpg.create_pool(ADMIN_DATABASE_URL, min_size=1, max_size=2)
    return _admin_pool


async def close_pool() -> None:
    global _pool, _admin_pool
    if _pool is not None:
        await _pool.close()
        _pool = None
    if _admin_pool is not None:
        await _admin_pool.close()
        _admin_pool = None


async def _executor(conn):
    """Every read/write function below takes an optional `conn` and routes
    through this — either the caller's own acquired (and, for tenant tables,
    org_scope()'d) connection, or a fresh pool checkout for genuinely
    unscoped/global calls. asyncpg.Pool proxies execute/fetch/fetchrow with
    the same signatures as Connection (verified via inspect.signature against
    the installed package before relying on it), so callers don't need to
    know which one they got."""
    return conn if conn is not None else await get_pool()


@asynccontextmanager
async def org_scope(organization_id: str):
    """DPR §8.1: RLS is the enforcement point ("a missing WHERE clause
    returns nothing rather than another institution's students"); this is
    how the app sets the session variable every RLS policy in schema.sql
    reads. Acquires ONE connection and sets app.current_org_id as a
    SESSION-level GUC (`set_config(..., false)`) — deliberately NOT wrapped
    in one enclosing transaction: a `with` block can span an entire ~40-
    minute interview (agent.py holds one open for the session's whole
    lifetime), and wrapping that in a single transaction would mean nothing
    commits durably until the interview ends, defeating the whole point of
    per-turn persistence surviving a mid-interview crash. Each statement the
    caller runs through the yielded `conn` auto-commits individually, same
    as any connection with no explicit transaction open.

    Resets the GUC to empty before releasing the connection, in `finally` —
    critical now that this is session-level, not transaction-local: without
    this, a recycled pooled connection would silently retain the PREVIOUS
    caller's org context for whoever acquires it next.

    Usage: `async with db.org_scope(org_id) as conn: await db.create_session(..., conn=conn)`.
    For a short, one-shot operation, prefer wrapping the caller's own
    queries in `async with conn.transaction():` inside the block if
    atomicity across multiple statements is actually needed.
    """
    pool = await get_pool()
    async with pool.acquire() as conn:
        await conn.execute("SELECT set_config('app.current_org_id', $1, false)", str(organization_id))
        try:
            yield conn
        finally:
            await conn.execute("SELECT set_config('app.current_org_id', '', false)")


@asynccontextmanager
async def session_scope(organization_id: str | None):
    """Yields an org_scope()'d connection when organization_id is known (the
    real, RLS-enforced tenancy path), or a plain ADMIN-pool connection when
    it's not — today's anonymous fallback, used only where no login UI
    exists yet to authenticate the candidate (see agent/agent.py's
    entrypoint()). A superuser admin connection bypasses RLS entirely, which
    is fine specifically because there IS no real tenant to protect in the
    anonymous case; this must never be used as a shortcut for a session that
    DOES have a real organization_id. Lets every call site just pass
    `conn=` without caring which case it is."""
    if organization_id is not None:
        async with org_scope(organization_id) as conn:
            yield conn
    else:
        admin_pool = await get_admin_pool()
        async with admin_pool.acquire() as conn:
            yield conn


async def init_schema() -> None:
    """Idempotent CREATE TABLE IF NOT EXISTS — fine for a prototype, not a
    substitute for real migrations (PLAN.md's real monorepo uses Alembic,
    see db/migrations in PLAN.md §3). Deliberately NOT org-scoped — schema
    DDL applies platform-wide, not per-tenant.

    MUST run via the admin pool, not the regular one: this is also where the
    restricted interview_app_rls role itself gets created (schema.sql's
    header) — every other db.py function connects as that role, which won't
    exist yet on a brand-new database until this has run once via an admin
    connection. Callers must call this before any other db.py function on a
    fresh database (agent.py's entrypoint() already does, first thing)."""
    schema_path = os.path.join(os.path.dirname(__file__), "schema.sql")
    with open(schema_path, encoding="utf-8") as f:
        schema_sql = f.read()
    admin_pool = await get_admin_pool()
    await admin_pool.execute(schema_sql)


# ---------------------------------------------------------------------------
# Tenancy (DPR §8) — organizations, users/candidates, roster import
# ---------------------------------------------------------------------------

async def create_organization(organization_id: str, name: str) -> None:
    """Provisioning a brand-new tenant is inherently a platform-admin action
    (DPR §5), not something any org's own scoped connection could do anyway
    — there's no app.current_org_id to satisfy organizations' RLS WITH CHECK
    before the org exists. Runs via the ADMIN pool for exactly that reason
    (confirmed by actually hitting InsufficientPrivilegeError against the
    restricted role first, not assumed)."""
    admin_pool = await get_admin_pool()
    await admin_pool.execute(
        "INSERT INTO organizations (id, name) VALUES ($1, $2)", organization_id, name
    )


async def upsert_roster_row(
    organization_id: str,
    roll_number: str,
    full_name: str | None,
    email: str | None,
    date_of_birth,
    conn,
) -> str:
    """DPR §8.3: idempotent upsert on (organization_id, roll_number) — the
    same file uploaded twice must create no duplicates. Returns the user id.
    Requires an org_scope()'d conn — this writes a tenant-owned row."""
    row = await conn.fetchrow(
        """
        INSERT INTO users (organization_id, roll_number, full_name, email, date_of_birth)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (organization_id, roll_number)
        DO UPDATE SET full_name = EXCLUDED.full_name, email = EXCLUDED.email,
                      date_of_birth = EXCLUDED.date_of_birth
        RETURNING id
        """,
        organization_id, roll_number, full_name, email, date_of_birth,
    )
    return str(row["id"])


async def create_roster_import(
    organization_id: str, filename: str, total_rows: int, succeeded_rows: int,
    row_errors: list[dict], imported_by: str | None, conn,
) -> str:
    row = await conn.fetchrow(
        """
        INSERT INTO roster_imports (organization_id, filename, total_rows, succeeded_rows, row_errors, imported_by)
        VALUES ($1, $2, $3, $4, $5::jsonb, $6) RETURNING id
        """,
        organization_id, filename, total_rows, succeeded_rows, _to_jsonb_text(row_errors), imported_by,
    )
    return str(row["id"])


async def get_user_by_roll_number(organization_id: str, roll_number: str, conn) -> dict | None:
    row = await conn.fetchrow(
        "SELECT * FROM users WHERE organization_id = $1 AND roll_number = $2",
        organization_id, roll_number,
    )
    return dict(row) if row else None


async def get_user_by_email(organization_id: str, email: str, conn) -> dict | None:
    """DPR §8.3: "Self-signup into an organization is not permitted" — both
    auth paths (magic-link, Google SSO) resolve identity by looking up a
    pre-provisioned roster row by email, never creating one on the fly. No
    match here means "not on this institution's roster," not "create an
    account."""
    row = await conn.fetchrow(
        "SELECT * FROM users WHERE organization_id = $1 AND email = $2", organization_id, email
    )
    return dict(row) if row else None


async def insert_model_request(
    *,
    organization_id: str | None,
    session_id: str | None,
    role: str,
    provider: str,
    model: str,
    prompt_tokens: int,
    completion_tokens: int,
    cached_tokens: int,
    latency_ms: float,
    cost_usd: float | None,
    fallback: bool = False,
    conn=None,
) -> None:
    """DPR §9.6/§24 — logged by shared/llm_client.py's complete() after
    every direct-completion call. `conn` should come from
    db.session_scope(organization_id) — see that function's docstring."""
    executor = await _executor(conn)
    await executor.execute(
        """
        INSERT INTO model_requests (
            organization_id, session_id, role, provider, model,
            prompt_tokens, completion_tokens, cached_tokens, latency_ms, cost_usd, fallback
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
        """,
        organization_id, session_id, role, provider, model,
        prompt_tokens, completion_tokens, cached_tokens, latency_ms, cost_usd, fallback,
    )


async def create_consent(
    token: str, organization_id: str | None, candidate_id: str | None, version: str, items: dict, conn
) -> None:
    """DPR §26.2. `conn` comes from db.session_scope(organization_id) —
    routes through the admin pool for today's anonymous flow (organization_id
    is None) or a real org-scoped connection once a candidate is
    authenticated, same pattern as every other tenant-aware write."""
    await conn.execute(
        "INSERT INTO consents (token, organization_id, candidate_id, version, items) VALUES ($1, $2, $3, $4, $5::jsonb)",
        token, organization_id, candidate_id, version, _to_jsonb_text(items),
    )


async def get_consent(token: str, conn) -> dict | None:
    row = await conn.fetchrow("SELECT * FROM consents WHERE token = $1", token)
    return dict(row) if row else None


async def create_resume(
    organization_id: str | None, candidate_id: str | None, filename: str | None,
    content_hash: str, object_key: str, conn,
) -> str:
    """Batch 3 (object storage, DPR §6.1/§10). `conn` from
    db.session_scope(organization_id) — routes through the admin pool for
    today's anonymous flow, same pattern as create_consent."""
    row = await conn.fetchrow(
        """
        INSERT INTO resumes (organization_id, candidate_id, filename, content_hash, object_key)
        VALUES ($1, $2, $3, $4, $5) RETURNING id
        """,
        organization_id, candidate_id, filename, content_hash, object_key,
    )
    return str(row["id"])


async def get_resume_by_hash(organization_id: str | None, candidate_id: str | None, content_hash: str, conn) -> dict | None:
    """DPR §6.1's "cached by content hash" — a byte-identical re-upload by
    the same (org, candidate) reuses this row instead of re-extracting."""
    row = await conn.fetchrow(
        """
        SELECT * FROM resumes
        WHERE organization_id IS NOT DISTINCT FROM $1
          AND candidate_id IS NOT DISTINCT FROM $2
          AND content_hash = $3
        ORDER BY uploaded_at DESC LIMIT 1
        """,
        organization_id, candidate_id, content_hash,
    )
    return dict(row) if row else None


async def create_resume_extraction(
    resume_id: str, organization_id: str | None, extraction: dict, conn,
) -> str:
    row = await conn.fetchrow(
        "INSERT INTO resume_extractions (resume_id, organization_id, extraction) VALUES ($1, $2, $3::jsonb) RETURNING id",
        resume_id, organization_id, _to_jsonb_text(extraction),
    )
    return str(row["id"])


async def get_latest_resume_extraction(resume_id: str, conn) -> dict | None:
    row = await conn.fetchrow(
        "SELECT * FROM resume_extractions WHERE resume_id = $1 ORDER BY created_at DESC LIMIT 1",
        resume_id,
    )
    return dict(row) if row else None


async def confirm_resume_extraction(extraction_id: str, confirmed_data: dict, conn) -> None:
    """DPR §6.1: the candidate's (possibly edited) version of the extracted
    fields — stored separately from the model's raw `extraction`, never
    overwriting it, so a reviewer can always see what the model actually said
    versus what the candidate corrected it to."""
    await conn.execute(
        """
        UPDATE resume_extractions
        SET confirmed = true, confirmed_data = $2::jsonb, confirmed_at = now()
        WHERE id = $1
        """,
        extraction_id, _to_jsonb_text(confirmed_data),
    )


# ---------------------------------------------------------------------------
# End-to-end buildout phase (2026-09-25) — LLM-generated, resume-grounded
# question sets and coding problems, cached by resume content_hash (same
# cache-by-content-hash convention as resumes/resume_extractions above so a
# candidate re-interviewing against the same resume doesn't re-pay for the
# generation LLM call). See shared/question_generator.py and
# server/coding_problem_generator.py for the callers.
#
# `conn` is REQUIRED (no default), same as create_resume/get_resume_by_hash
# above and for the same reason: these two tables carry RLS via the
# organization-scoped loop in schema.sql, and an anonymous (organization_id
# IS NULL) row is only ever visible through the ADMIN pool — a caller must
# pass whatever db.session_scope(organization_id) yields, never rely on a
# conn=None default silently falling back to the regular (RLS-enforced) pool,
# which would see zero rows for the anonymous case. This is exactly the bug
# class HANDOVER.md documents catching elsewhere in this codebase (a missing
# conn= that would have silently returned nothing under RLS).
# ---------------------------------------------------------------------------

async def get_generated_question_set(resume_content_hash: str, conn) -> dict | None:
    row = await conn.fetchrow(
        "SELECT * FROM generated_question_sets WHERE resume_content_hash = $1",
        resume_content_hash,
    )
    return dict(row) if row else None


async def create_generated_question_set(
    organization_id: str | None,
    resume_content_hash: str,
    generated_for_mode: str,
    questions: dict,
    model_id: str | None,
    prompt_version: str | None,
    conn,
) -> str:
    """ON CONFLICT DO UPDATE (not DO NOTHING) so a caller that regenerates
    after a validation failure on a previous attempt can overwrite the old
    cache row rather than being stuck with nothing under the same key.
    `generated_for_mode` is informational only — see schema.sql's table
    comment for why mode isn't part of the cache key."""
    row = await conn.fetchrow(
        """
        INSERT INTO generated_question_sets (organization_id, resume_content_hash, generated_for_mode, questions, model_id, prompt_version)
        VALUES ($1, $2, $3, $4::jsonb, $5, $6)
        ON CONFLICT (resume_content_hash)
        DO UPDATE SET questions = EXCLUDED.questions, model_id = EXCLUDED.model_id, prompt_version = EXCLUDED.prompt_version
        RETURNING id
        """,
        organization_id, resume_content_hash, generated_for_mode, _to_jsonb_text(questions), model_id, prompt_version,
    )
    return str(row["id"])


async def get_generated_coding_problem(resume_content_hash: str, difficulty: str, conn) -> dict | None:
    row = await conn.fetchrow(
        "SELECT * FROM generated_coding_problems WHERE resume_content_hash = $1 AND difficulty = $2 AND verified = true",
        resume_content_hash, difficulty,
    )
    return dict(row) if row else None


async def create_generated_coding_problem(
    organization_id: str | None,
    resume_content_hash: str,
    difficulty: str,
    problem: dict,
    verified: bool,
    conn,
) -> str:
    row = await conn.fetchrow(
        """
        INSERT INTO generated_coding_problems (organization_id, resume_content_hash, difficulty, problem, verified)
        VALUES ($1, $2, $3, $4::jsonb, $5)
        ON CONFLICT (resume_content_hash, difficulty)
        DO UPDATE SET problem = EXCLUDED.problem, verified = EXCLUDED.verified
        RETURNING id
        """,
        organization_id, resume_content_hash, difficulty, _to_jsonb_text(problem), verified,
    )
    return str(row["id"])


# ---------------------------------------------------------------------------
# Session-scoped proctoring events (2026-09-25) — replaces server/main.py's
# in-memory `_integrity_events` ring buffer. session_id-scoped like claims
# (see schema.sql's RLS section), so every call here takes the same
# conn=None/`_executor` pattern as turns/claims, not the organization_id-first
# signature the tenancy-era functions above use.
# ---------------------------------------------------------------------------

async def insert_proctoring_event(
    session_id: str,
    event_type: str,
    payload: dict,
    client_timestamp=None,
    conn=None,
) -> None:
    executor = await _executor(conn)
    await executor.execute(
        """
        INSERT INTO proctoring_events (session_id, event_type, payload, client_timestamp)
        VALUES ($1, $2, $3::jsonb, $4)
        """,
        session_id, event_type, _to_jsonb_text(payload), client_timestamp,
    )


async def get_proctoring_events(session_id: str, event_type: str | None = None, conn=None) -> list[dict]:
    """Returns `client_timestamp`/`server_timestamp` as ISO strings, not raw
    asyncpg datetime objects — gaze_aggregation.py's/attention_aggregation.py's
    `_parse_ts()` calls `.replace("Z", ...)` on this field (a str-only
    method), the same shape the in-memory event log this replaces always
    had (client-side `new Date().toISOString()` via the Pydantic model)."""
    executor = await _executor(conn)
    query = "SELECT event_type, payload, client_timestamp, server_timestamp FROM proctoring_events WHERE session_id = $1"
    params = [session_id]
    if event_type is not None:
        query += " AND event_type = $2"
        params.append(event_type)
    query += " ORDER BY server_timestamp ASC"
    rows = await executor.fetch(query, *params)
    results = []
    for row in rows:
        d = dict(row)
        if d.get("client_timestamp") is not None:
            d["client_timestamp"] = d["client_timestamp"].isoformat()
        if d.get("server_timestamp") is not None:
            d["server_timestamp"] = d["server_timestamp"].isoformat()
        if isinstance(d.get("payload"), str):
            # asyncpg returns JSONB as raw text in this project (no codec
            # registered) — same manual json.loads() every other JSONB read
            # in this file already needs (see get_latest_resume_extraction).
            import json as _json

            d["payload"] = _json.loads(d["payload"])
        results.append(d)
    return results


async def get_user(organization_id: str, user_id: str, conn) -> dict | None:
    """Batch 9 (DPR §26.3 minors gate) needs date_of_birth/parental_consent_recorded
    for the authenticated principal — the only other per-user reads so far
    (get_user_by_roll_number/get_user_by_email) key off different columns."""
    row = await conn.fetchrow(
        "SELECT * FROM users WHERE organization_id = $1 AND id = $2", organization_id, user_id
    )
    return dict(row) if row else None


# ---------------------------------------------------------------------------
# Batch 9 — candidate-initiated deletion (DPR §26.4) and retention sweeps.
# Deletion-by-candidate is org_scope()'d (RLS-enforced, same as everything
# else a real request does); the retention SWEEP is a scheduled background
# job with no single tenant to scope to, so its functions take an ADMIN pool
# connection explicitly (see shared/retention.py) — same "legitimate,
# narrow, documented" cross-tenant admin-pool use as
# evaluate_session.py's _watch_loop.
# ---------------------------------------------------------------------------

async def get_resumes_for_candidate(organization_id: str, candidate_id: str, conn) -> list[dict]:
    rows = await conn.fetch(
        "SELECT id, object_key FROM resumes WHERE organization_id = $1 AND candidate_id = $2",
        organization_id, candidate_id,
    )
    return [dict(row) for row in rows]


async def get_code_submission_keys_for_candidate(organization_id: str, candidate_id: str, conn) -> list[str]:
    rows = await conn.fetch(
        """
        SELECT cs.object_key FROM code_submissions cs
        JOIN interview_sessions s ON s.id = cs.session_id
        WHERE s.organization_id = $1 AND s.candidate_id = $2 AND cs.object_key IS NOT NULL
        """,
        organization_id, candidate_id,
    )
    return [row["object_key"] for row in rows]


async def delete_candidate_practice_data(organization_id: str, candidate_id: str, conn) -> dict:
    """DPR §26.4: "candidate-initiated deletion endpoint for self-service
    practice data." Deletes interview_sessions (cascades turns/evaluations/
    dimension_scores/code_submissions/execution_results, schema.sql's own
    ON DELETE CASCADE chain) and resumes (cascades resume_extractions) for
    this candidate. Does NOT delete the users/roster row itself — that's
    institution-owned enrollment data (DPR §8.3: provisioned via roster
    import, not something a candidate unilaterally removes), not something
    this endpoint's "practice data" scope covers. Caller is responsible for
    deleting the underlying OBJECT STORAGE blobs (resumes/code submissions'
    object_key) BEFORE calling this, using
    get_resumes_for_candidate/get_code_submission_keys_for_candidate above —
    this function only ever touches Postgres."""
    deleted_sessions = await conn.fetch(
        "DELETE FROM interview_sessions WHERE organization_id = $1 AND candidate_id = $2 RETURNING id",
        organization_id, candidate_id,
    )
    deleted_resumes = await conn.fetch(
        "DELETE FROM resumes WHERE organization_id = $1 AND candidate_id = $2 RETURNING id",
        organization_id, candidate_id,
    )
    return {"sessions_deleted": len(deleted_sessions), "resumes_deleted": len(deleted_resumes)}


# ---------------------------------------------------------------------------
# Batch 5 — question banks (DPR §15) and claim ledger (DPR §15.3). Question
# banks are platform-wide/unscoped (see schema.sql's table comment) — no
# organization_id, no conn-vs-admin-pool distinction needed, always via the
# regular pool. Claims ARE tenant-scoped (via their session's organization_id,
# same EXISTS-subquery RLS pattern as turns) — every claims call below takes
# `conn` the same way turns/code_submissions do.
# ---------------------------------------------------------------------------

async def get_bank_questions(stack_key: str, stage: str, difficulty: str | None = None, kind: str = "assessment") -> list[dict]:
    """DPR §15.4: practice/assessment bank separation — defaults to
    'assessment' (the live-interview bank); a future self-service practice
    UI would pass kind='practice' instead. Returns [] (not an error) when no
    bank exists for this stack/stage — stage_machine.py's own docstring
    already documents "falls back to today's improvised behavior otherwise."
    """
    pool = await get_pool()
    query = """
        SELECT q.id, q.difficulty, q.prompt, q.reference_answer, q.tags
        FROM questions q
        JOIN question_banks b ON b.id = q.bank_id
        WHERE b.stack_key = $1 AND b.stage = $2 AND b.kind = $3
    """
    params = [stack_key, stage, kind]
    if difficulty is not None:
        query += " AND q.difficulty = $4"
        params.append(difficulty)
    rows = await pool.fetch(query, *params)
    return [dict(row) for row in rows]


async def upsert_question_bank(stack_key: str, stage: str, kind: str, questions: list[dict]) -> str:
    """Idempotent seeding (shared/question_bank.py's seed_question_banks) —
    ON CONFLICT on the bank's own (stack_key, stage, kind) unique constraint,
    then DELETE+re-INSERT its questions so re-running the seed with edited
    content doesn't accumulate duplicates or leave stale rows behind."""
    pool = await get_pool()
    async with pool.acquire() as conn:
        async with conn.transaction():
            row = await conn.fetchrow(
                """
                INSERT INTO question_banks (stack_key, stage, kind) VALUES ($1, $2, $3)
                ON CONFLICT (stack_key, stage, kind) DO UPDATE SET stack_key = EXCLUDED.stack_key
                RETURNING id
                """,
                stack_key, stage, kind,
            )
            bank_id = str(row["id"])
            await conn.execute("DELETE FROM questions WHERE bank_id = $1", bank_id)
            for q in questions:
                await conn.execute(
                    "INSERT INTO questions (bank_id, difficulty, prompt, reference_answer, tags) VALUES ($1, $2, $3, $4, $5)",
                    bank_id, q["difficulty"], q["prompt"], q["reference_answer"], q.get("tags", []),
                )
    return bank_id


async def insert_claim(session_id: str, turn_index: int, claim_text: str, conn=None) -> None:
    executor = await _executor(conn)
    await executor.execute(
        "INSERT INTO claims (session_id, turn_index, claim_text) VALUES ($1, $2, $3)",
        session_id, turn_index, claim_text,
    )


async def get_claims(session_id: str, conn=None) -> list[dict]:
    executor = await _executor(conn)
    rows = await executor.fetch(
        "SELECT turn_index, claim_text FROM claims WHERE session_id = $1 ORDER BY turn_index ASC", session_id
    )
    return [dict(row) for row in rows]


async def get_org_member_role(organization_id: str, user_id: str, conn) -> str | None:
    """DPR §5 role resolution. A user with no org_members row and no
    roll_number-based candidate row has no role in this org at all."""
    row = await conn.fetchrow(
        "SELECT role FROM org_members WHERE organization_id = $1 AND user_id = $2",
        organization_id, user_id,
    )
    return row["role"] if row else None


# ---------------------------------------------------------------------------
# Session / turns (existing, now organization/candidate-scoped)
# ---------------------------------------------------------------------------

async def create_session(
    session_id: str,
    declared_stack: str | None,
    resume_snapshot: dict,
    *,
    organization_id: str | None = None,
    candidate_id: str | None = None,
    interview_mode: str = "discussion",
    conn=None,
) -> None:
    executor = await _executor(conn)
    await executor.execute(
        """
        INSERT INTO interview_sessions (id, declared_stack, resume_snapshot, organization_id, candidate_id, interview_mode)
        VALUES ($1, $2, $3::jsonb, $4, $5, $6)
        """,
        session_id,
        declared_stack,
        _to_jsonb_text(resume_snapshot),
        organization_id,
        candidate_id,
        interview_mode,
    )


async def complete_session(session_id: str, conn=None) -> None:
    executor = await _executor(conn)
    await executor.execute(
        """
        UPDATE interview_sessions
        SET status = 'completed', completed_at = $2
        WHERE id = $1
        """,
        session_id,
        datetime.now(timezone.utc),
    )


async def insert_turn(
    session_id: str,
    turn_index: int,
    speaker: str,
    text: str,
    *,
    stage_name: str | None = None,
    difficulty_level: int | None = None,
    director_decision: str | None = None,
    director_reason: str | None = None,
    answer_quality: str | None = None,
    conn=None,
) -> None:
    executor = await _executor(conn)
    await executor.execute(
        """
        INSERT INTO turns (
            session_id, turn_index, speaker, text, stage_name,
            difficulty_level, director_decision, director_reason, answer_quality
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        """,
        session_id,
        turn_index,
        speaker,
        text,
        stage_name,
        difficulty_level,
        director_decision,
        director_reason,
        answer_quality,
    )


async def get_session_transcript(session_id: str, conn=None) -> list[dict]:
    """Returns turns in order — this is the shape the Evaluation module reads
    to build its prompt."""
    executor = await _executor(conn)
    rows = await executor.fetch(
        """
        SELECT turn_index, speaker, text, stage_name, difficulty_level,
               director_decision, director_reason, answer_quality, created_at
        FROM turns
        WHERE session_id = $1
        ORDER BY turn_index ASC
        """,
        session_id,
    )
    return [dict(row) for row in rows]


async def get_session_organization_id(session_id: str) -> str | None:
    """The one narrow, deliberate use of the ADMIN (superuser) pool for a
    read, not a write: a caller that only has a session_id (evaluator/
    evaluate_session.py's CLI) has no organization_id yet to open org_scope()
    with — and reading interview_sessions to find it is itself blocked by
    RLS on the regular pool. This resolves ONLY the routing column
    (organization_id), nothing else about the session, specifically so the
    caller can immediately open a properly org_scope()'d connection for
    every other read/write that session needs. Never used as a shortcut to
    read anything besides this one column."""
    admin_pool = await get_admin_pool()
    row = await admin_pool.fetchrow("SELECT organization_id FROM interview_sessions WHERE id = $1", session_id)
    return str(row["organization_id"]) if row and row["organization_id"] else None


async def get_session(session_id: str, conn=None) -> dict | None:
    """Fetches the session row itself — the evaluator needs declared_stack/
    resume_snapshot alongside the transcript, not just the turns."""
    executor = await _executor(conn)
    row = await executor.fetchrow(
        """
        SELECT id, declared_stack, resume_snapshot, status, started_at, completed_at,
               organization_id, candidate_id, interview_mode
        FROM interview_sessions WHERE id = $1
        """,
        session_id,
    )
    return dict(row) if row else None


async def get_candidate_sessions(organization_id: str, candidate_id: str, conn) -> list[dict]:
    """DPR §9.5 attempt guardrails need "has the candidate's previous report
    been opened" and "was their last full interview within 12h" — both read
    this. Requires an org_scope()'d conn."""
    rows = await conn.fetch(
        """
        SELECT id, status, started_at, completed_at, report_opened_at, interview_mode
        FROM interview_sessions
        WHERE organization_id = $1 AND candidate_id = $2
        ORDER BY started_at DESC
        """,
        organization_id, candidate_id,
    )
    return [dict(row) for row in rows]


async def mark_report_opened(session_id: str, conn=None) -> None:
    """DPR §9.5: set the FIRST time a candidate's report is actually opened
    (server/reports.py), never on generation/evaluation — a report that's
    ready but unread must not itself block the next attempt."""
    executor = await _executor(conn)
    await executor.execute(
        "UPDATE interview_sessions SET report_opened_at = COALESCE(report_opened_at, now()) WHERE id = $1",
        session_id,
    )


async def create_evaluation(
    evaluation_id: str,
    session_id: str,
    model_id: str,
    prompt_version: str,
    core_composite: float | None,
    status: str,
    coding_score: float | None = None,
    next_actions: list | None = None,
    core_composite_100: float | None = None,
    conn=None,
) -> None:
    """DPR §21 re-scoring: marks any prior evaluation for this session as
    NOT current, then inserts this one as current, in one transaction —
    never overwrites a historical row, mirroring the same is_current-flip
    pattern PLAN.md §14 specifies. `coding_score` (DPR §16.4) is stored
    alongside `core_composite` but NEVER blended into it — two separate
    columns, two separate figures on the report. `next_actions`/
    `core_composite_100` (Batch 7 fixes, see schema.sql's column comments)
    default to an empty list / None — a failed evaluation legitimately has
    neither yet."""
    async def _run(c) -> None:
        async with c.transaction():
            await c.execute("UPDATE evaluations SET is_current = false WHERE session_id = $1", session_id)
            await c.execute(
                """
                INSERT INTO evaluations (id, session_id, model_id, prompt_version, core_composite, core_composite_100, coding_score, next_actions, status, is_current)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, true)
                """,
                evaluation_id,
                session_id,
                model_id,
                prompt_version,
                core_composite,
                core_composite_100,
                coding_score,
                _to_jsonb_text(next_actions or []),
                status,
            )

    if conn is not None:
        # Caller already holds a live connection (e.g. org_scope()'d) —
        # reuse it directly. Nesting a fresh pool.acquire() inside an
        # already-acquired connection would instead hang waiting for a free
        # pool slot rather than just using the one we already have.
        await _run(conn)
    else:
        pool = await get_pool()
        async with pool.acquire() as c:
            await _run(c)


async def insert_dimension_score(
    evaluation_id: str,
    dimension: str,
    level: int,
    descriptor: str,
    confidence: float,
    evidence_spans: list[dict],
    conn=None,
) -> None:
    executor = await _executor(conn)
    await executor.execute(
        """
        INSERT INTO dimension_scores (evaluation_id, dimension, level, descriptor, confidence, evidence_spans)
        VALUES ($1, $2, $3, $4, $5, $6::jsonb)
        """,
        evaluation_id,
        dimension,
        level,
        descriptor,
        confidence,
        _to_jsonb_text(evidence_spans),
    )


async def insert_code_submission(
    submission_id: str,
    session_id: str,
    language: str,
    code: str | None = None,
    object_key: str | None = None,
    is_final: bool = True,
    conn=None,
) -> None:
    """Batch 3 (object storage, DPR §10/§22.1): pass EXACTLY ONE of
    `code`/`object_key` — the caller (agent.py's _persist_code_submission_safely)
    tries object storage first and falls back to inline `code` only if that
    write fails, so both being set here would mean the caller's fallback
    logic has a bug worth finding, not something to silently allow."""
    if (code is None) == (object_key is None):
        raise ValueError("insert_code_submission requires exactly one of code= or object_key=")
    executor = await _executor(conn)
    await executor.execute(
        "INSERT INTO code_submissions (id, session_id, language, code, object_key, is_final) VALUES ($1, $2, $3, $4, $5, $6)",
        submission_id,
        session_id,
        language,
        code,
        object_key,
        is_final,
    )


async def insert_execution_result(
    submission_id: str, tests_passed: int, tests_total: int, attempt_number: int, conn=None
) -> None:
    executor = await _executor(conn)
    await executor.execute(
        """
        INSERT INTO execution_results (code_submission_id, tests_passed, tests_total, attempt_number)
        VALUES ($1, $2, $3, $4)
        """,
        submission_id,
        tests_passed,
        tests_total,
        attempt_number,
    )


async def get_current_evaluation(session_id: str, conn=None) -> dict | None:
    """Batch 7 (reports, DPR §20) — the current (is_current=true) evaluation
    row for a session, or None if none exists yet (evaluator hasn't run) or
    the only one that exists has status='failed'."""
    executor = await _executor(conn)
    row = await executor.fetchrow(
        "SELECT * FROM evaluations WHERE session_id = $1 AND is_current = true", session_id
    )
    return dict(row) if row else None


async def get_dimension_scores(evaluation_id: str, conn=None) -> list[dict]:
    executor = await _executor(conn)
    rows = await executor.fetch(
        "SELECT dimension, level, descriptor, confidence, evidence_spans FROM dimension_scores WHERE evaluation_id = $1",
        evaluation_id,
    )
    return [dict(row) for row in rows]


async def get_completed_sessions_for_candidate(organization_id: str, candidate_id: str, conn) -> list[dict]:
    """Batch 7 trend view (DPR §20: "first/latest/best side by side") — only
    COMPLETED sessions with a CURRENT, COMPLETE evaluation are trend-worthy;
    an abandoned session or a failed evaluation has no composite to compare."""
    rows = await conn.fetch(
        """
        SELECT s.id AS session_id, s.candidate_id, s.started_at, s.completed_at, e.core_composite, e.core_composite_100, e.coding_score, e.id AS evaluation_id
        FROM interview_sessions s
        JOIN evaluations e ON e.session_id = s.id AND e.is_current = true AND e.status = 'complete'
        WHERE s.organization_id = $1 AND s.candidate_id = $2 AND s.status = 'completed'
        ORDER BY s.started_at ASC
        """,
        organization_id, candidate_id,
    )
    return [dict(row) for row in rows]


async def get_cohort_member_ids(organization_id: str, cohort_id: str, conn) -> list[str]:
    """Batch 7 cohort analytics (DPR §8.4)."""
    rows = await conn.fetch(
        "SELECT user_id FROM cohort_memberships WHERE organization_id = $1 AND cohort_id = $2",
        organization_id, cohort_id,
    )
    return [str(row["user_id"]) for row in rows]


async def get_latest_evaluations_for_candidates(organization_id: str, candidate_ids: list[str], conn) -> list[dict]:
    """Batch 7 cohort analytics: one row per candidate — their MOST RECENT
    completed session's current evaluation (DISTINCT ON, ordered by the
    session's started_at DESC — "most recent attempt" is what a cohort
    readiness view should reflect, not a first attempt or a stale one). A
    candidate with no completed+evaluated session at all is simply absent
    from the result — the caller treats "absent" as "not yet attempted",
    never as a zero score."""
    if not candidate_ids:
        return []
    rows = await conn.fetch(
        """
        SELECT DISTINCT ON (s.candidate_id)
            s.candidate_id, s.id AS session_id, s.started_at,
            e.core_composite, e.core_composite_100, e.coding_score
        FROM interview_sessions s
        JOIN evaluations e ON e.session_id = s.id AND e.is_current = true AND e.status = 'complete'
        WHERE s.organization_id = $1 AND s.candidate_id = ANY($2::uuid[]) AND s.status = 'completed'
        ORDER BY s.candidate_id, s.started_at DESC
        """,
        organization_id, candidate_ids,
    )
    return [dict(row) for row in rows]


async def get_dimension_scores_for_candidates(organization_id: str, candidate_ids: list[str], conn) -> list[dict]:
    """Batch 7 dimension heatmap: every dimension_score row from each
    candidate's MOST RECENT completed+evaluated session (same "most recent
    attempt" semantics as get_latest_evaluations_for_candidates — this
    re-derives the same set of evaluation ids rather than sharing a query,
    since asyncpg doesn't make composing two DISTINCT ON queries clean)."""
    if not candidate_ids:
        return []
    rows = await conn.fetch(
        """
        SELECT ds.dimension, ds.level
        FROM dimension_scores ds
        JOIN (
            SELECT DISTINCT ON (s.candidate_id) e.id AS evaluation_id
            FROM interview_sessions s
            JOIN evaluations e ON e.session_id = s.id AND e.is_current = true AND e.status = 'complete'
            WHERE s.organization_id = $1 AND s.candidate_id = ANY($2::uuid[]) AND s.status = 'completed'
            ORDER BY s.candidate_id, s.started_at DESC
        ) latest ON latest.evaluation_id = ds.evaluation_id
        """,
        organization_id, candidate_ids,
    )
    return [dict(row) for row in rows]


async def get_proctoring_events_for_candidates(organization_id: str, candidate_ids: list[str], conn) -> list[dict]:
    """End-to-end buildout phase — cohort triage's "large paste events" /
    "flagged integrity episodes" (server/cohort_analytics.py), now backed by
    the session-scoped `proctoring_events` table instead of "not_available".
    Same JSON/timestamp normalization as get_proctoring_events (asyncpg
    returns JSONB as raw text and TIMESTAMPTZ as a datetime object in this
    project — see that function's docstring), plus `session_id`/
    `candidate_id` so the caller can group per session before deriving gaze
    episodes (a session, not a candidate, is the unit derive_gaze_episodes
    operates over)."""
    if not candidate_ids:
        return []
    rows = await conn.fetch(
        """
        SELECT s.candidate_id, pe.session_id, pe.event_type, pe.payload, pe.client_timestamp
        FROM proctoring_events pe
        JOIN interview_sessions s ON s.id = pe.session_id
        WHERE s.organization_id = $1 AND s.candidate_id = ANY($2::uuid[])
        ORDER BY s.candidate_id, pe.session_id, pe.server_timestamp ASC
        """,
        organization_id, candidate_ids,
    )
    results = []
    for row in rows:
        d = dict(row)
        d["candidate_id"] = str(d["candidate_id"])
        d["session_id"] = str(d["session_id"])
        if d.get("client_timestamp") is not None:
            d["client_timestamp"] = d["client_timestamp"].isoformat()
        if isinstance(d.get("payload"), str):
            import json as _json

            d["payload"] = _json.loads(d["payload"])
        results.append(d)
    return results


async def get_final_code_submissions_for_candidates(organization_id: str, candidate_ids: list[str], conn) -> list[dict]:
    """Batch 7 triage queue (DPR §8.4): "zero-passing-tests" and
    "implausibly-fast solutions" are both derivable from what's already
    persisted (execution_results + submitted_at vs. the session's
    started_at) — unlike "large paste events" / "flagged integrity
    episodes", which have no session-scoped persistence anywhere yet (see
    server/main.py's own module docstring: proctoring events are a single
    in-memory list with no session_id at all). This function supplies only
    the two criteria that actually have data behind them."""
    if not candidate_ids:
        return []
    rows = await conn.fetch(
        """
        SELECT s.candidate_id, s.id AS session_id, s.started_at,
               cs.submitted_at, er.tests_passed, er.tests_total
        FROM code_submissions cs
        JOIN interview_sessions s ON s.id = cs.session_id
        LEFT JOIN execution_results er ON er.code_submission_id = cs.id
        WHERE s.organization_id = $1 AND s.candidate_id = ANY($2::uuid[]) AND cs.is_final = true
        """,
        organization_id, candidate_ids,
    )
    return [dict(row) for row in rows]


async def get_code_submissions(session_id: str, conn=None) -> list[dict]:
    """Returns each submission joined with its execution result — this is
    what the evaluator's coding-score computation reads (DPR §16.4: kept
    entirely separate from the core_composite dimensions; compute_coding_score
    only reads tests_passed/tests_total/attempt_number, never the code text
    itself, so it doesn't need object storage at all).

    Rows carry `code` (inline, legacy/fallback) XOR `object_key` (Batch 3,
    the normal case going forward) — never both (see insert_code_submission).
    A caller that needs the actual code TEXT (server/reports.py, Batch 7) is
    responsible for calling shared/object_storage.get_object(object_key) when
    object_key is set; this function deliberately does not import
    object_storage itself (db.py stays a pure persistence layer, same
    separation as it not knowing about llm_client)."""
    executor = await _executor(conn)
    rows = await executor.fetch(
        """
        SELECT cs.id, cs.language, cs.code, cs.object_key, cs.is_final, cs.submitted_at,
               er.tests_passed, er.tests_total, er.attempt_number
        FROM code_submissions cs
        LEFT JOIN execution_results er ON er.code_submission_id = cs.id
        WHERE cs.session_id = $1
        ORDER BY cs.submitted_at ASC
        """,
        session_id,
    )
    return [dict(row) for row in rows]


# ---------------------------------------------------------------------------
# Batch 9 — retention sweep (DPR §26.4), platform-wide, ADMIN pool only.
# Every function here takes an admin_conn explicitly (never a default,
# unlike everything above) — a retention sweep has no single organization to
# org_scope() into, and RLS's per-row app_org_visible() check would just
# silently see nothing for every tenant on the regular pool, not raise,
# which is exactly the "confusing bug if hit by accident" org_scope()'s own
# docstring warns about. shared/retention.py is the only caller.
# ---------------------------------------------------------------------------

async def get_code_submission_keys_older_than(cutoff, admin_conn) -> list[str]:
    rows = await admin_conn.fetch(
        """
        SELECT cs.object_key FROM code_submissions cs
        JOIN interview_sessions s ON s.id = cs.session_id
        WHERE s.started_at < $1 AND cs.object_key IS NOT NULL
        """,
        cutoff,
    )
    return [row["object_key"] for row in rows]


async def delete_transcripts_and_evaluations_older_than(cutoff, admin_conn) -> dict:
    """DPR §26.4: transcripts (turns) and evaluations, 24 months default.
    Deletes the CHILD rows only — the interview_sessions row itself (a much
    lighter record: declared_stack/status/timestamps, no transcript text)
    is left alone, so a session's existence and outcome-level metadata
    survive even after its content is purged."""
    deleted_turns = await admin_conn.fetch(
        "DELETE FROM turns WHERE session_id IN (SELECT id FROM interview_sessions WHERE started_at < $1) RETURNING id",
        cutoff,
    )
    deleted_evaluations = await admin_conn.fetch(
        "DELETE FROM evaluations WHERE session_id IN (SELECT id FROM interview_sessions WHERE started_at < $1) RETURNING id",
        cutoff,
    )
    return {"turns_deleted": len(deleted_turns), "evaluations_deleted": len(deleted_evaluations)}


async def delete_code_submissions_older_than(cutoff, admin_conn) -> int:
    """DPR §26.4: code, 12 months default. Caller must delete the object-
    storage blobs FIRST via get_code_submission_keys_older_than — same
    ordering convention as delete_candidate_practice_data."""
    deleted = await admin_conn.fetch(
        "DELETE FROM code_submissions WHERE session_id IN (SELECT id FROM interview_sessions WHERE started_at < $1) RETURNING id",
        cutoff,
    )
    return len(deleted)


async def delete_model_requests_older_than(cutoff, admin_conn) -> int:
    """DPR §26.4: model_requests, 13 months default."""
    deleted = await admin_conn.fetch("DELETE FROM model_requests WHERE created_at < $1 RETURNING id", cutoff)
    return len(deleted)


def _to_jsonb_text(value: dict | list) -> str:
    import json

    return json.dumps(value)
