-- Persistence schema for the prototype — PLAN.md §5, DPR §8/§22.
--
-- Restricted app role (added this phase, found necessary by actually running
-- the RLS isolation test against live Postgres, not assumed): the official
-- postgres Docker image's POSTGRES_USER (interview_app, per
-- infra/docker-compose.yml) is created as a Postgres SUPERUSER by initdb —
-- and superusers bypass RLS unconditionally, regardless of FORCE ROW LEVEL
-- SECURITY, which only restricts a table's OWNER when that owner is a
-- non-superuser. The first version of this migration ran entirely as
-- interview_app and its RLS policies silently did nothing — caught by the
-- isolation test actually leaking org B's data to an org-A-scoped
-- connection, not by inspection. Fix: interview_app stays the schema
-- owner/migration role (DDL only, via db.py's ADMIN_DATABASE_URL); a new,
-- deliberately unprivileged interview_app_rls role is what every actual
-- application query runs as (db.py's DATABASE_URL) — RLS applies to it in
-- full, since it owns nothing and has no elevated privilege.
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'interview_app_rls') THEN
        CREATE ROLE interview_app_rls LOGIN PASSWORD 'localdev_rls' NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
    END IF;
END $$;

GRANT USAGE ON SCHEMA public TO interview_app_rls;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO interview_app_rls;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO interview_app_rls;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO interview_app_rls;
-- Covers tables/sequences/functions created by LATER runs of this same
-- schema file too, not just what exists at the moment this grant runs.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO interview_app_rls;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO interview_app_rls;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO interview_app_rls;

CREATE TABLE IF NOT EXISTS interview_sessions (
    id UUID PRIMARY KEY,
    declared_stack TEXT,
    resume_snapshot JSONB,
    status TEXT NOT NULL DEFAULT 'in_progress',  -- in_progress | completed
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    completed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS turns (
    id BIGSERIAL PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES interview_sessions(id) ON DELETE CASCADE,
    turn_index INT NOT NULL,
    speaker TEXT NOT NULL,       -- candidate | interviewer
    text TEXT NOT NULL,
    stage_name TEXT,
    difficulty_level INT,
    director_decision TEXT,
    director_reason TEXT,
    answer_quality TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_turns_session ON turns(session_id, turn_index);

-- Evaluation phase (PLAN.md §14, DPR §19/§21) — scoped down same as above.
-- No claim_ledger_entries/evidence_spans as separate tables; evidence spans
-- live inline as JSONB on dimension_scores (see evaluator/evaluate_session.py)
-- — a reasonable prototype simplification, not a stand-in for a real
-- normalized evidence-span table a production system should have.
--
-- Re-scoring (DPR §21): re-running the evaluator on the same session_id
-- INSERTS a new row rather than overwriting, and flips is_current — never
-- mutates a historical evaluation. This is the exact mechanism a future
-- "re-score under a new rubric/prompt version" needs, already in place.
CREATE TABLE IF NOT EXISTS evaluations (
    id UUID PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES interview_sessions(id) ON DELETE CASCADE,
    model_id TEXT NOT NULL,
    prompt_version TEXT NOT NULL,   -- content hash of the prompt template, see evaluate_session.py
    core_composite NUMERIC,          -- computed app-side from the 4 cross-stack dimensions, never model-returned
    -- Batch 7 fix: evaluate_session.py's compute_core_composite_100() (added
    -- Batch 4, the 2026-09-24 requirements review's "/100 headline score")
    -- was computed and returned in evaluate_session()'s in-memory result
    -- dict, but create_evaluation() never had a column to put it in — the
    -- exact same discard-on-process-exit gap as next_actions below, for the
    -- one figure the original stakeholder meeting asked for by name. Found
    -- while building reports.py, which needs to actually DISPLAY it.
    core_composite_100 NUMERIC,
    coding_score NUMERIC,             -- DPR §16.4: NEVER blended into core_composite, computed separately from deterministic signals only
    -- Batch 7 (reports, DPR §20) fix: the evaluator LLM has always RETURNED
    -- next_actions (see evaluate_session.py's EVALUATOR_PROMPT_TEMPLATE),
    -- but nothing ever persisted it — evaluate_session() handed it back in
    -- an in-memory result dict that the standalone evaluator process then
    -- discards on exit. A real gap: reports.py has nothing to read once
    -- that process exits without this column.
    next_actions JSONB NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'pending',  -- pending | complete | failed
    is_current BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE evaluations ADD COLUMN IF NOT EXISTS next_actions JSONB NOT NULL DEFAULT '[]';
ALTER TABLE evaluations ADD COLUMN IF NOT EXISTS core_composite_100 NUMERIC;
CREATE INDEX IF NOT EXISTS idx_evaluations_session ON evaluations(session_id, created_at DESC);

CREATE TABLE IF NOT EXISTS dimension_scores (
    id BIGSERIAL PRIMARY KEY,
    evaluation_id UUID NOT NULL REFERENCES evaluations(id) ON DELETE CASCADE,
    dimension TEXT NOT NULL,   -- ownership_depth | ceiling_depth | technical_communication | reasoning_under_scenario | correctness_within_stack
    level INT NOT NULL,        -- anchored 1-5, DPR §19.3
    descriptor TEXT,
    confidence NUMERIC,        -- evaluation-reliability, NOT candidate confidence — see evaluate_session.py
    evidence_spans JSONB NOT NULL DEFAULT '[]'
);
CREATE INDEX IF NOT EXISTS idx_dimension_scores_evaluation ON dimension_scores(evaluation_id);

-- Coding phase (DPR §16.1/§16.2) — persisted by the AGENT (not server/main.py),
-- once the browser reports the final code+result over the LiveKit data
-- channel. Deliberately keeps session_id ownership in exactly one place
-- (see agent/agent.py's data-channel handler docstring for why).
-- ==========================================================================
-- Tenancy (DPR §8, §22.1) — added this phase. The institution is the tenant;
-- everything above this line predates tenancy and was single-session/
-- implicit-org. organizations/users/org_members/cohorts/cohort_memberships/
-- interview_assignments/roster_imports/audit_log are new; interview_sessions
-- gains organization_id/candidate_id below, and RLS is enabled on every
-- tenant-owned table at the end of this file.
--
-- Simplification, documented: DPR §22.1 wants organization_id as a literal
-- column ("the leading column of every composite index") on every tenant
-- table. Denormalizing it onto turns/evaluations/dimension_scores/
-- code_submissions/execution_results as well would need a column + trigger
-- (or app-level duplication) on each. This prototype instead enforces their
-- isolation via an EXISTS subquery against interview_sessions in each
-- table's RLS policy — real enforcement, same "missing WHERE clause returns
-- nothing" guarantee, just not the denormalized-column performance shape
-- DPR's production schema wants at scale.
-- ==========================================================================

CREATE TABLE IF NOT EXISTS organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    plan TEXT NOT NULL DEFAULT 'pilot',
    contract_start_date DATE,
    contract_end_date DATE,
    -- DPR §26: e.g. {"self_service_monitored": false} — §30's open decision,
    -- configurable per org rather than hardcoded, default matches DPR's
    -- stated default (off).
    proctoring_policy JSONB NOT NULL DEFAULT '{"self_service_monitored": false}',
    -- DPR §26.4 retention table, overridable within its configurable ranges.
    retention_policy JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Both staff and candidates live here (DPR §5's five roles all resolve to a
-- `users` row); org_members is the staff-only role assignment table.
-- roll_number is the stable candidate key (DPR §8.3) — NULL for pure staff
-- accounts that only ever authenticate via SSO/magic-link, never a roster row.
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    roll_number TEXT,
    email TEXT,  -- mutable, magic-link fallback auth only — NEVER the identity key (DPR §8.3)
    full_name TEXT,
    date_of_birth DATE,  -- required at roster import for candidates, DPR §26.3
    parental_consent_recorded BOOLEAN NOT NULL DEFAULT false,  -- DPR §26.3 hard gate
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (organization_id, roll_number)
);
CREATE INDEX IF NOT EXISTS idx_users_org ON users(organization_id);

CREATE TABLE IF NOT EXISTS org_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('faculty_reviewer', 'placement_officer', 'org_admin')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (organization_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_org_members_org ON org_members(organization_id);

CREATE TABLE IF NOT EXISTS cohorts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    program TEXT,
    graduating_year INT,
    start_date DATE,
    end_date DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_cohorts_org ON cohorts(organization_id);

CREATE TABLE IF NOT EXISTS cohort_memberships (
    cohort_id UUID NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    PRIMARY KEY (cohort_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_cohort_memberships_org ON cohort_memberships(organization_id);

CREATE TABLE IF NOT EXISTS interview_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    cohort_id UUID NOT NULL REFERENCES cohorts(id) ON DELETE CASCADE,
    mode TEXT NOT NULL CHECK (mode IN ('coding', 'discussion', 'drill')),
    mandated BOOLEAN NOT NULL DEFAULT true,
    window_start TIMESTAMPTZ,
    window_end TIMESTAMPTZ,
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_assignments_org ON interview_assignments(organization_id);

-- Audit of bulk provisioning (DPR §8.3: idempotent upsert on (organization_id,
-- roll_number), per-row error reporting — row_errors holds exactly that).
CREATE TABLE IF NOT EXISTS roster_imports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    filename TEXT,
    total_rows INT NOT NULL,
    succeeded_rows INT NOT NULL,
    row_errors JSONB NOT NULL DEFAULT '[]',
    imported_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_roster_imports_org ON roster_imports(organization_id);

-- DPR §5/§25: every cross-organization access by a platform admin is
-- recorded (actor, reason, scope, duration) and visible to the affected org
-- admin. organization_id nullable for platform-wide actions with no single
-- org target (e.g. listing all orgs).
CREATE TABLE IF NOT EXISTS audit_log (
    id BIGSERIAL PRIMARY KEY,
    actor_user_id UUID,
    actor_role TEXT,
    action TEXT NOT NULL,
    organization_id UUID,
    reason TEXT,
    scope TEXT,
    duration_ms NUMERIC,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_log_org ON audit_log(organization_id, created_at DESC);

-- DPR §26.2 consent capture — added this phase to close a real gap the
-- 2026-09-23 DPR audit found: no consent flow existed at all. Persisted to
-- the DB always, even for today's anonymous/no-login candidate flow
-- (organization_id/candidate_id nullable) — unlike the resume-context/
-- integrity-events in-memory stores elsewhere in this prototype, consent is
-- legally significant enough that losing it on a process restart is a real
-- problem, not an acceptable simplification. `token` is what the frontend
-- holds onto and sends back with /api/token to prove consent was captured
-- before a session starts (DPR: session start is a hard gate on this).
CREATE TABLE IF NOT EXISTS consents (
    token TEXT PRIMARY KEY,
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    candidate_id UUID REFERENCES users(id),
    version TEXT NOT NULL,
    items JSONB NOT NULL,
    accepted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_consents_org ON consents(organization_id);

-- DPR §8.3 magic-link fallback auth (shared/auth.py). token_hash, never the
-- raw token — same principle as never storing a plaintext password; a DB
-- compromise then can't hand out live, usable login links. Created/verified
-- via the ADMIN pool (see auth.py) since authenticating is inherently a
-- pre-tenant-context operation — no app.current_org_id to scope into before
-- we know who's logging in.
CREATE TABLE IF NOT EXISTS magic_link_tokens (
    token_hash TEXT PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ==========================================================================
-- Question banks (Batch 5, DPR §15) — curated stack_fundamentals/scenario
-- content for the two stacks PLAN.md recommends first (Java+Spring, MERN).
-- Deliberately PLATFORM-WIDE, no organization_id/RLS: this is shared
-- reference content authored once for every tenant, the same "static
-- content library" shape as CODING_PROBLEMS in server/coding_problems.py
-- (which is also unscoped) — not tenant-owned data. reference_answer is
-- folded directly onto `questions` rather than a separate reference_answers
-- table the plan originally sketched — a 1:1, no-independent-lifecycle
-- relationship isn't worth a second table for this prototype's scope,
-- documented as a simplification, not a silent deviation.
--
-- `embedding` (pgvector, matching the pgvector/pgvector image
-- infra/docker-compose.yml already runs) is RESERVED, not populated —
-- generating real embeddings needs a live embedding-model API call this
-- sandbox has no key for (same "no real LLM keys" limitation as everywhere
-- else). Retrieval today is a simple stack+stage+difficulty match
-- (shared/question_bank.py's resolve_stack_key), not vector similarity —
-- flagged here rather than silently claiming semantic retrieval that
-- doesn't exist yet.
-- ==========================================================================
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS question_banks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stack_key TEXT NOT NULL,          -- 'java_spring' | 'mern' — see question_bank.py's STACK_ALIASES
    stage TEXT NOT NULL,              -- 'stack_fundamentals' | 'scenario'
    kind TEXT NOT NULL DEFAULT 'assessment' CHECK (kind IN ('practice', 'assessment')),  -- DPR §15.4
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (stack_key, stage, kind)
);

CREATE TABLE IF NOT EXISTS questions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    bank_id UUID NOT NULL REFERENCES question_banks(id) ON DELETE CASCADE,
    difficulty TEXT NOT NULL CHECK (difficulty IN ('medium', 'hard')),  -- no basic tier, 2026-09-24 requirements review
    prompt TEXT NOT NULL,
    reference_answer TEXT NOT NULL,
    tags TEXT[] NOT NULL DEFAULT '{}',
    embedding vector(1536),  -- reserved, unused — see table comment above
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_questions_bank ON questions(bank_id, difficulty);

-- Claim ledger (Batch 5, DPR §15.3) — candidate assertions accumulated per
-- turn (shared/claim_ledger.py's extract_claims, called fire-and-forget from
-- agent.py, same pattern as turn persistence) so evaluate_session.py (a
-- SEPARATE process with no access to live InterviewState, DPR §7.2) can
-- still check them for internal inconsistency at evaluation time.
CREATE TABLE IF NOT EXISTS claims (
    id BIGSERIAL PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES interview_sessions(id) ON DELETE CASCADE,
    turn_index INT NOT NULL,
    claim_text TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_claims_session ON claims(session_id);
-- RLS enabled further down, alongside every other table (needs
-- app_org_visible(), defined later in this file — see that section).

-- DPR §9.6/§22.1/§24: "This table is the source of truth for the §9.4
-- ceilings." Added this phase — previously didn't exist at all, so every
-- cost/latency claim in the DPR had nothing to measure against, even at
-- prototype scale. Logged by shared/llm_client.py's complete() wrapper —
-- see that module for exactly which calls are and aren't instrumented yet.
CREATE TABLE IF NOT EXISTS model_requests (
    id BIGSERIAL PRIMARY KEY,
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    session_id UUID,
    role TEXT NOT NULL,             -- director | interviewer | resume_extraction | evaluator | report_narrator
    provider TEXT NOT NULL,         -- openrouter | bedrock
    model TEXT NOT NULL,
    prompt_tokens INT,
    completion_tokens INT,
    cached_tokens INT,
    latency_ms NUMERIC NOT NULL,
    cost_usd NUMERIC,
    fallback BOOLEAN NOT NULL DEFAULT false,  -- true if a provider failover occurred (Batch 8)
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_model_requests_org ON model_requests(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_model_requests_session ON model_requests(session_id);

-- interview_sessions predates tenancy (single implicit session/org) — add
-- the columns RLS below enforces on. Nullable at the column level only
-- because ADD COLUMN on an existing table can't retroactively backfill a
-- NOT NULL value for pre-tenancy rows; every NEW row from this phase forward
-- is written with a real organization_id (see db.py's create_session).
ALTER TABLE interview_sessions ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id);
ALTER TABLE interview_sessions ADD COLUMN IF NOT EXISTS candidate_id UUID REFERENCES users(id);
CREATE INDEX IF NOT EXISTS idx_interview_sessions_org ON interview_sessions(organization_id);

-- Batch 8 attempt guardrails (DPR §9.5): "12h cooldown between full
-- interviews" reads started_at off existing rows (see
-- db.get_candidate_sessions, already Batch-1 work) — report_opened_at is the
-- new bit of state this needs, set once by server/reports.py's candidate-
-- report endpoint the FIRST time it's actually opened, never on generation.
ALTER TABLE interview_sessions ADD COLUMN IF NOT EXISTS report_opened_at TIMESTAMPTZ;

-- End-to-end buildout phase (2026-09-25): what stage TEMPLATE this session
-- actually ran (discussion|coding|drill|assignment). Previously this only
-- ever lived as a per-PROCESS env var (agent/agent.py's INTERVIEW_MODE) —
-- never recorded per-session, so reports.py had nothing to distinguish an
-- "Assignment" session from an "Interview" one, and a single agent worker
-- could never serve two different modes to two different candidates. See
-- server/main.py's /api/token (embeds `mode` into LiveKit participant
-- metadata) and agent/agent.py's entrypoint() (reads it back, falling to the
-- INTERVIEW_MODE env var only when metadata is absent).
ALTER TABLE interview_sessions ADD COLUMN IF NOT EXISTS interview_mode TEXT NOT NULL DEFAULT 'discussion' CHECK (interview_mode IN ('discussion', 'coding', 'drill', 'assignment'));

-- `code` is nullable as of Batch 3 (object storage, DPR §10/§22.1): new rows
-- store the code in MinIO/S3 (shared/object_storage.py) and keep only
-- `object_key` here — "DB rows keep the object key, not the payload." `code`
-- itself is kept as a column, NOT dropped, for two reasons: (1) it's the
-- fallback agent.py writes to when an object-storage put fails (this must
-- never crash or drop the interview's persistence — see agent.py's
-- _persist_code_submission_safely), and (2) it's still what a schema
-- migrated from before this phase already has inline. A reader must check
-- object_key first and fall back to `code` — see db.get_code_submissions's
-- docstring.
CREATE TABLE IF NOT EXISTS code_submissions (
    id UUID PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES interview_sessions(id) ON DELETE CASCADE,
    language TEXT NOT NULL,
    code TEXT,
    object_key TEXT,
    is_final BOOLEAN NOT NULL DEFAULT true,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE code_submissions ALTER COLUMN code DROP NOT NULL;
ALTER TABLE code_submissions ADD COLUMN IF NOT EXISTS object_key TEXT;

-- Resumes (Batch 3, DPR §6.1/§10/§22.1): previously a single global
-- in-memory slot (server/main.py's `_resume_context`) with no persistence
-- and no per-candidate/org scoping — a real gap once tenancy (Batch 1)
-- existed. The raw uploaded file goes to object storage (object_key below);
-- content_hash is what DPR §6.1's "cached by content hash" keys off, so a
-- byte-identical re-upload skips re-running the (paid) extraction LLM call.
-- organization_id/candidate_id nullable — same anonymous-fallback pattern as
-- interview_sessions, consents, etc. throughout this schema.
CREATE TABLE IF NOT EXISTS resumes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    candidate_id UUID REFERENCES users(id),
    filename TEXT,
    content_hash TEXT NOT NULL,
    object_key TEXT NOT NULL,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_resumes_org ON resumes(organization_id);
CREATE INDEX IF NOT EXISTS idx_resumes_hash ON resumes(organization_id, content_hash);

-- One extraction per resume upload (re-extraction on a cache miss inserts a
-- new row, mirroring evaluations' is_current-flip pattern rather than
-- overwriting); `confirmed`/`confirmed_data` capture DPR §6.1's mandatory
-- candidate-edited confirmation step — confirmed_data may differ from the
-- model's raw `extraction` if the candidate corrected a field.
CREATE TABLE IF NOT EXISTS resume_extractions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    resume_id UUID NOT NULL REFERENCES resumes(id) ON DELETE CASCADE,
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    extraction JSONB NOT NULL,
    confirmed BOOLEAN NOT NULL DEFAULT false,
    confirmed_data JSONB,
    confirmed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_resume_extractions_resume ON resume_extractions(resume_id);
CREATE INDEX IF NOT EXISTS idx_resume_extractions_org ON resume_extractions(organization_id);

CREATE TABLE IF NOT EXISTS execution_results (
    id BIGSERIAL PRIMARY KEY,
    code_submission_id UUID NOT NULL REFERENCES code_submissions(id) ON DELETE CASCADE,
    tests_passed INT NOT NULL,
    tests_total INT NOT NULL,
    attempt_number INT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_code_submissions_session ON code_submissions(session_id);

-- ==========================================================================
-- End-to-end buildout phase (2026-09-25): resume-grounded question/coding-
-- problem generation, cached by content_hash so a candidate re-interviewing
-- against the same resume doesn't re-pay for an LLM call — same
-- cache-by-content-hash convention resumes/resume_extractions already use.
-- Deliberately platform-content-shaped (organization_id nullable, no
-- candidate_id) rather than session-owned data: the SAME resume, re-used by
-- the same candidate for a second attempt, should hit this cache — RLS still
-- scopes it to the organization that generated it, but it is not
-- exclusively owned by one interview_session the way turns/code_submissions
-- are.
-- ==========================================================================
-- One row per resume, not per (resume, mode): the generated content itself
-- (stack_fundamentals/scenario/assignment_pool question lists) is resume-
-- grounded, not mode-specific — `scenario` is already reused across
-- discussion/coding/drill per shared/question_bank.py's own existing
-- convention, and `assignment_pool` just happens to only be CONSUMED by
-- assignment-mode sessions, not regenerated per mode. `generated_for_mode`
-- is informational only (which mode's session first triggered generation),
-- never part of the cache key.
CREATE TABLE IF NOT EXISTS generated_question_sets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    resume_content_hash TEXT NOT NULL UNIQUE,
    generated_for_mode TEXT,
    questions JSONB NOT NULL,
    model_id TEXT,
    prompt_version TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_generated_question_sets_org ON generated_question_sets(organization_id);

-- `verified` (self-check result — see server/coding_problem_generator.py):
-- a generated problem is only ever served to a candidate once its own
-- reference solution has actually been RUN locally against its own
-- generated test cases and passed every one — never trusted on the strength
-- of the JSON parsing/shape-check alone. This is exactly the discipline
-- that caught the hardcoded Two Sum fixture's wrong expected-answer bug
-- (see the coding section of the prototype README) — applied here to
-- LLM-generated content instead of hand-authored content, where the same
-- failure mode is if anything more likely.
CREATE TABLE IF NOT EXISTS generated_coding_problems (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    resume_content_hash TEXT NOT NULL,
    difficulty TEXT NOT NULL CHECK (difficulty IN ('medium', 'hard')),
    problem JSONB NOT NULL,
    verified BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (resume_content_hash, difficulty)
);
CREATE INDEX IF NOT EXISTS idx_generated_coding_problems_org ON generated_coding_problems(organization_id);

-- Session-scoped proctoring events (2026-09-25) — replaces server/main.py's
-- in-memory `_integrity_events` ring buffer, which had no session_id at all
-- and was the single architectural gap docs/handoffs/proctoring.md flagged
-- as blocking the staff report's integrity timeline and the cohort triage
-- queue's "large paste events"/"flagged integrity episodes" rows (both
-- previously hardcoded "not_available"). Same shape as claims (session_id
-- FK, no organization_id column — RLS reaches it via the EXISTS-back-to-
-- interview_sessions pattern below, not a denormalized column), since these
-- rows are exclusively owned by one interview session, unlike the
-- generated-content tables above.
CREATE TABLE IF NOT EXISTS proctoring_events (
    id BIGSERIAL PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES interview_sessions(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}',
    client_timestamp TIMESTAMPTZ,
    server_timestamp TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_proctoring_events_session ON proctoring_events(session_id, server_timestamp);

-- ==========================================================================
-- Row-Level Security (DPR §8.1/§25) — the database is the enforcement
-- point: app-level organization_id filtering is a convenience, RLS is the
-- control, so a missing WHERE clause returns nothing rather than another
-- institution's rows. FORCE ROW LEVEL SECURITY is required in addition to
-- ENABLE — Postgres exempts the table OWNER from RLS by default, and this
-- prototype's single DB role (interview_app) both owns every table AND is
-- the role the app connects as; without FORCE, RLS would silently do
-- nothing and the isolation test would give a false pass.
--
-- app.current_org_id is set per request via shared/db.py's org_scope()
-- context manager — see its docstring for why every query in one request
-- MUST run on the SAME acquired connection, not a fresh pool.execute() each
-- time (session-pooled connections are otherwise not guaranteed to be the
-- same physical connection the GUC was set on).
--
-- app_org_visible() also allows a logged platform-admin break-glass path
-- (DPR §5: "Platform admin... candidate content only under logged
-- break-glass"): shared/audit.py's break_glass() writes an audit_log row
-- FIRST, then sets app.platform_admin_breakglass — access is always logged
-- before it's granted, never after.
-- ==========================================================================

-- NULLIF(..., '')-guarded: a custom GUC that was set transaction-locally
-- (set_config(..., true), as org_scope() does) reads back as '' — not NULL —
-- on that same physical connection once the transaction ends, because
-- Postgres now considers the parameter "known" but reset to empty. A pooled
-- connection recycled back to a later, unscoped caller would otherwise crash
-- this function's ::uuid cast (found by actually running the isolation test
-- against a real pool, not assumed) instead of just safely denying access —
-- NULLIF converts '' to NULL first so the IS NOT NULL guard short-circuits
-- before the cast is ever attempted.
CREATE OR REPLACE FUNCTION app_org_visible(target_org_id UUID) RETURNS BOOLEAN AS $$
    SELECT (
        target_org_id IS NOT NULL
        AND NULLIF(current_setting('app.current_org_id', true), '') IS NOT NULL
        AND target_org_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid
    ) OR (
        NULLIF(current_setting('app.platform_admin_breakglass', true), '') = 'true'
    );
$$ LANGUAGE SQL STABLE;

ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organizations FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON organizations;
CREATE POLICY tenant_isolation ON organizations USING (app_org_visible(id)) WITH CHECK (app_org_visible(id));

ALTER TABLE interview_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE interview_sessions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON interview_sessions;
CREATE POLICY tenant_isolation ON interview_sessions
    USING (app_org_visible(organization_id)) WITH CHECK (app_org_visible(organization_id));

ALTER TABLE turns ENABLE ROW LEVEL SECURITY;
ALTER TABLE turns FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON turns;
CREATE POLICY tenant_isolation ON turns
    USING (EXISTS (SELECT 1 FROM interview_sessions s WHERE s.id = turns.session_id AND app_org_visible(s.organization_id)))
    WITH CHECK (EXISTS (SELECT 1 FROM interview_sessions s WHERE s.id = turns.session_id AND app_org_visible(s.organization_id)));

ALTER TABLE evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE evaluations FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON evaluations;
CREATE POLICY tenant_isolation ON evaluations
    USING (EXISTS (SELECT 1 FROM interview_sessions s WHERE s.id = evaluations.session_id AND app_org_visible(s.organization_id)))
    WITH CHECK (EXISTS (SELECT 1 FROM interview_sessions s WHERE s.id = evaluations.session_id AND app_org_visible(s.organization_id)));

ALTER TABLE dimension_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE dimension_scores FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON dimension_scores;
CREATE POLICY tenant_isolation ON dimension_scores
    USING (EXISTS (
        SELECT 1 FROM evaluations e JOIN interview_sessions s ON s.id = e.session_id
        WHERE e.id = dimension_scores.evaluation_id AND app_org_visible(s.organization_id)
    ))
    WITH CHECK (EXISTS (
        SELECT 1 FROM evaluations e JOIN interview_sessions s ON s.id = e.session_id
        WHERE e.id = dimension_scores.evaluation_id AND app_org_visible(s.organization_id)
    ));

ALTER TABLE code_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE code_submissions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON code_submissions;
CREATE POLICY tenant_isolation ON code_submissions
    USING (EXISTS (SELECT 1 FROM interview_sessions s WHERE s.id = code_submissions.session_id AND app_org_visible(s.organization_id)))
    WITH CHECK (EXISTS (SELECT 1 FROM interview_sessions s WHERE s.id = code_submissions.session_id AND app_org_visible(s.organization_id)));

ALTER TABLE execution_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE execution_results FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON execution_results;
CREATE POLICY tenant_isolation ON execution_results
    USING (EXISTS (
        SELECT 1 FROM code_submissions cs JOIN interview_sessions s ON s.id = cs.session_id
        WHERE cs.id = execution_results.code_submission_id AND app_org_visible(s.organization_id)
    ))
    WITH CHECK (EXISTS (
        SELECT 1 FROM code_submissions cs JOIN interview_sessions s ON s.id = cs.session_id
        WHERE cs.id = execution_results.code_submission_id AND app_org_visible(s.organization_id)
    ));

ALTER TABLE claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE claims FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON claims;
CREATE POLICY tenant_isolation ON claims
    USING (EXISTS (SELECT 1 FROM interview_sessions s WHERE s.id = claims.session_id AND app_org_visible(s.organization_id)))
    WITH CHECK (EXISTS (SELECT 1 FROM interview_sessions s WHERE s.id = claims.session_id AND app_org_visible(s.organization_id)));

ALTER TABLE proctoring_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE proctoring_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON proctoring_events;
CREATE POLICY tenant_isolation ON proctoring_events
    USING (EXISTS (SELECT 1 FROM interview_sessions s WHERE s.id = proctoring_events.session_id AND app_org_visible(s.organization_id)))
    WITH CHECK (EXISTS (SELECT 1 FROM interview_sessions s WHERE s.id = proctoring_events.session_id AND app_org_visible(s.organization_id)));

-- Directly org-scoped tables — one straightforward column-equality policy
-- each, generated in a loop rather than repeated six times.
DO $$
DECLARE
    t TEXT;
BEGIN
    FOR t IN SELECT unnest(ARRAY['users', 'org_members', 'cohorts', 'cohort_memberships', 'interview_assignments', 'roster_imports', 'consents', 'model_requests', 'resumes', 'resume_extractions', 'generated_question_sets', 'generated_coding_problems'])
    LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
        EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
        EXECUTE format(
            'CREATE POLICY tenant_isolation ON %I USING (app_org_visible(organization_id)) WITH CHECK (app_org_visible(organization_id))',
            t
        );
    END LOOP;
END $$;

-- audit_log itself is intentionally NOT RLS-restricted to a single org at
-- the row level for org_admins reading their OWN org's entries (DPR §5:
-- "surfaced to the org admin" — read access is app-layer filtered by
-- organization_id via shared/audit.py, same convenience-filter-over-RLS
-- pattern DPR §8.1 describes as acceptable for reads that are already
-- naturally scoped); write access always goes through audit.py's helper,
-- never raw inserts, so there's no cross-tenant write to guard against here.
