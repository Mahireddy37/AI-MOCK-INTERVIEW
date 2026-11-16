# Handover — read this first

This doc exists because work on this project has moved between Claude sessions/accounts, and
session memory does **not** carry over — only what's committed to files does. If you're picking this
up fresh, read this doc, then skim the two it points at, before changing anything.

## Read-first order

1. **This doc** — orientation, current status, what's in progress, house conventions.
2. [`prototype/voice-agent-livekit/README.md`](prototype/voice-agent-livekit/README.md) — the
   detailed, module-by-module log of everything built in the actual runnable prototype: what each
   piece does, exactly what was tested and how, every deviation from the spec and why, and (at the
   very end of its "Coding" section) the detailed remaining-work plan for the module currently
   in progress.
3. [`PLAN.md`](PLAN.md) — the full architecture/implementation plan the prototype is built against.
4. [`docs/DPR.md`](docs/DPR.md) — the source spec (Technical DPR v2.0) everything traces back to.

Don't skip straight to writing code from this doc alone — the prototype README has the actual
function names, file paths, and test coverage you need, and re-deriving them from scratch risks
diverging from decisions already made and verified.

## What this project is

An AI-run, voice-only technical mock interview platform for college placement prep (full context:
`docs/DPR.md`). Candidate uploads a resume → confirms extracted projects/skills → takes a spoken
interview that escalates in difficulty until their depth runs out → optionally does a live-coding
block → gets a rubric-scored report with transcript evidence, never a bare number or an unexplained
verdict.

**Two parallel workstreams exist:**
- `prototype/voice-agent-livekit/` — the actual runnable prototype, built incrementally, module by
  module, each one genuinely tested (not just written). This is where almost all real work has
  happened and where you should keep working.
- The **resume ingestion module** is being developed **separately by a coworker** on their own
  branch/session, per an earlier handover prompt — don't duplicate that work. A minimal resume
  upload/extraction flow already exists inline in `server/main.py` (text-based, single-session) as
  what the coworker is extending; treat it as "good enough to keep testing against" until their work
  lands, not as something to rebuild.

## Critical decisions already made — don't re-litigate these

- **Production LLM provider is AWS Bedrock.** OpenRouter (used everywhere in the prototype right
  now) is a **testing-only** stand-in, chosen purely because it needed no vendor signup. See
  `PLAN.md` §9 for the full decision record. The provider switch is a single env var
  (`LLM_PROVIDER=openrouter|bedrock`) via `shared/llm_client.py` — this abstraction is exactly why:
  every LLM call in the whole prototype goes through it, so the swap needs zero code changes when
  the time comes. **Never add a raw call to an LLM provider SDK anywhere outside this file.**
- **Architecture is a modular monolith, not microservices** — see `PLAN.md` §3/§4 for the reasoning.
  The prototype currently has 4 separate deployables (`agent/`, `server/`, `evaluator/`, plus the
  browser) — that's already close to the practical ceiling for this scale; don't split further
  without a real reason.
- **The evaluator must never participate in the live interview loop** (DPR §7.2) — this is enforced
  *structurally* in the prototype: `evaluator/` is a standalone process, never imported by
  `agent.py`. Keep it that way. Same principle: proctoring, resume extraction, and diarization are
  all fire-and-forget/best-effort from the agent's perspective — a failure in any of them must log
  a warning and continue, never raise into the interview.

## Current status

| Module | Status | Where |
|---|---|---|
| Voice (stage machine, Director/Interviewer, escalation, session completion, VAD gate, STT boosting) | ✅ Done, tested | `agent/`, `shared/llm_client.py` |
| Proctoring (face/gaze, episode aggregation, attention checks, screen capture, calibration, second-voice) | ✅ Done, tested | `server/static/proctoring.js`, `agent/diarization.py`, `server/gaze_aggregation.py`, `server/attention_aggregation.py` |
| Foundation/persistence (Postgres, sessions+turns) | ✅ Done, confirmed against a **real, live Postgres** (see below) | `shared/db.py`, `shared/schema.sql`, `infra/docker-compose.yml` |
| Evaluation (transcript → LLM scoring → composite → report data) | ✅ Done, tested; now tenant-scoped + a `/100` headline composite alongside the anchored 1-5 dimensions | `evaluator/evaluate_session.py` |
| Coding | ✅ Backend, data channel, Monaco frontend, **and medium→hard progressive difficulty** all built and tested | `server/coding_problems.py`, `server/judge0_client.py`, `agent/stage_machine.py` (coding mode), `agent/agent.py` (data channel + watchdog + escalation), `server/static/monaco-coding.js` |
| Tenancy, RLS, auth, roster, audit/break-glass (DPR §5/§8) | ✅ Done, confirmed against real Postgres, incl. a real cross-tenant isolation test | `shared/schema.sql`, `shared/db.py`, `shared/auth.py`, `shared/audit.py`, `server/main.py` |
| Consent capture + mandatory resume confirmation (DPR §6.1/§26.2) | ✅ Done, tested live in a real browser | `server/main.py`, `server/static/index.html` |
| Hot InterviewState in Redis + cost/token tracking (DPR §7.3/§9.6/§24) | ✅ Done, confirmed against a real Redis + real Postgres | `agent/redis_state.py`, `shared/llm_client.py`, `shared/db.py` |
| Object storage — resumes + code submissions (DPR §10/§22.1) | ✅ Done, confirmed against a real, live **SeaweedFS** S3 gateway (MinIO's own free distribution is dead — see the end-to-end buildout phase section) | `shared/object_storage.py`, `infra/docker-compose.yml` |
| Degradation ladder (voice→text), provider circuit breaker, attempt guardrails, observability (DPR §9.3/§9.5/§12.2/§24) | ✅ Done — state machine + wiring unit/mock-tested, guardrails confirmed against real Postgres | `agent/agent.py`, `shared/llm_client.py`, `shared/attempt_guardrails.py`, `shared/observability.py` |
| Minors gate + retention sweep + candidate-initiated deletion (DPR §26.3/§26.4) | ✅ Done, confirmed live against real Postgres + object storage | `shared/minors_gate.py`, `shared/retention.py`, `server/main.py` |
| Reporting + cohort dashboard + exports (DPR §20/§8.4) | ✅ Done, confirmed live end-to-end incl. a real browser session against the dashboard; integrity timeline now real (was `None`) | `server/reports.py`, `server/cohort_analytics.py`, `server/static/dashboard/` |
| Question banks (Java+Spring/MERN) + drill mode + claim ledger (DPR §15) | ✅ Done, confirmed live against real Postgres (incl. pgvector); claim-ledger LLM calls mocked (no live key) | `shared/question_bank.py`, `shared/claim_ledger.py`, `agent/stage_machine.py` |
| Permanent regression tests (tenancy isolation, roster idempotency, prompt-injection wrapping, generated-content verification, session-scoped proctoring) | ✅ Done — 5 tests, 2 added this phase | `tests/` |
| Resume ingestion | ✅ Vision-model extraction added (PDF, with text-extraction fallback) — see end-to-end buildout phase | `shared/resume_vision.py`, `server/main.py` |
| Login UI + student dashboard + mode picker | ✅ Done, real magic-link flow, loads clean in a real browser | `server/static/login.html`, `server/static/student/index.html` |
| Resume-grounded question/coding-problem generation ("AI brain") | ✅ Done, confirmed live against a real local LLM (Ollama) — question-set generation and coding-problem generation both real, coding problems self-verified by actually executing the reference solution | `shared/question_generator.py`, `server/coding_problem_generator.py` |
| Voice provider chain (Sarvam → Deepgram → local Whisper/Vosk/Piper) | ✅ Done — Sarvam/Deepgram structurally verified (no live key); the 3 local engines confirmed with real model downloads + real inference | `shared/voice_client.py` |
| Ollama LLM provider (zero cloud key) | ✅ Done, confirmed with real calls against a real local Ollama server | `shared/llm_client.py` |
| Session-scoped proctoring events + gaze personal baselining + gaze×keystroke cross-reference | ✅ Done, confirmed live against real Postgres (a real datetime bug was found and fixed this phase — see below) | `shared/db.py`, `server/main.py`, `server/gaze_aggregation.py`, `server/static/proctoring.js` |
| Proctored lockdown (fullscreen, keyboard/copy-paste blocking) | ✅ Wired into `index.html`; loads clean in a real browser, not tested across a full browser matrix | `server/static/lockdown.js` |
| Device pre-flight check | ✅ Done, confirmed live (real round-trip latency measurement, graceful camera/mic-denial handling) | `server/static/device-check.js` |

See "DPR gap-closure phase (2026-09-24)" below for what changed and why, "DPR gap-closure phase
continued (2026-09-24, second pass)" for object storage / degradation / minors / reporting / question
banks / tests, and "End-to-end buildout phase (2026-09-25)" for login/AI-generated-content/voice-chain/
proctoring-persistence/device-check/real-infra — together these replace the previous "single-session
prototype, no tenancy" framing throughout this doc and the prototype README.

"✅ Done, tested" for modules from BEFORE the end-to-end buildout phase means: every pure function is
unit-tested, every external-service integration is verified structurally (API signatures checked
against the actual installed library, request/response shapes tested against a mock) but not
against live infrastructure — because until this phase, the environment these were built in had no
Docker daemon, no camera/mic, and no real API keys. That blanket sandbox caveat **no longer fully
applies** as of the end-to-end buildout phase — a real Postgres, a real local Ollama server, and
(later in that phase) real LiveKit/Judge0/object-storage containers were all found/brought up and
used directly; see that phase's own section for exactly what's now confirmed live vs. still
genuinely blocked (Judge0 execution specifically). The prototype README's per-module sections each
have an explicit "Verified" / "Not verified" split — trust those over any summary here.

## The Coding module is now complete (backend + data channel + Monaco frontend)

**Backend, done and tested (as before):**
- `agent/stage_machine.py` — coding-mode stage sequence (`warmup → coding → code_walkthrough →
  deep_dive → scenario → wrap`), DPR-real time budgets verified to sum to 30 min.
- `server/coding_problems.py` — one hardcoded problem (Two Sum), Python + JavaScript only, test
  harness generation actually executed locally (not mocked) against correct/buggy/crashing
  solutions. **Caught and fixed a real bug**: one of the problem's own test cases had a wrong
  expected answer, found by actually running the harness, not by inspection.
- `server/judge0_client.py` + `server/main.py`'s `/api/coding/*` endpoints — tested with Judge0
  mocked, including that test cases never leak to the browser and Judge0 failures degrade cleanly.
- `evaluator/evaluate_session.py`'s `compute_coding_score` — DPR §16.4: computed from deterministic
  signals only, kept in its own DB column, never blended into `core_composite`. **Caught and fixed a
  second real bug** here too: a SQL/Python argument-count mismatch in `db.create_evaluation`, caught
  by a test that asserts placeholder-count equals arg-count, not just "did it raise."
- `infra/docker-compose.yml` + `infra/judge0.conf` — self-hosted Judge0, isolated from the app's own
  Postgres (separate db+redis).

**Newly built this phase — everything the previous handover listed as "not started at all":**
1. `INTERVIEW_MODE` env var (`agent/.env`) selects coding vs. discussion mode at `entrypoint()`.
2. LiveKit data channel wiring, both directions: agent → browser `stage_changed`
   (`agent.py`'s `publish_stage_changed`) and browser → agent `code_submission`
   (`agent.py`'s `on_data_received`, persisting via the already-built `db.insert_code_submission`/
   `insert_execution_result`).
3. `coding_stage_watchdog` — a periodic background task that forces the coding stage to end once its
   time budget elapses even if the candidate never speaks (the correctness gap the previous handover
   flagged). **Still not implemented**: DPR §11.5's "90s keystroke idle" trigger specifically — needs
   a `keystroke_heartbeat` message from the browser this phase doesn't add. Flagged, not hidden.
4. The Monaco editor itself (`server/static/monaco-coding.js`, wired into `index.html`), including
   coding-specific paste-event instrumentation (`code_paste_event`, distinct from `proctoring.js`'s
   document-wide `paste_event`).

**Verified:** every Python addition with a scratch mocked-`ctx`/mocked-`asyncpg` test (run, confirmed
passing, then deleted per this repo's own convention); the JS pure functions run directly under
Node; the full frontend loaded in a real browser (bare static server, no backend) confirming Monaco
actually renders and is editable, `stage_changed` correctly shows/hides the editor, and
`code_submission` publishes the exact shape `on_data_received` expects. Every LiveKit API call used
(`publish_data`, `room.on("data_received", ...)`, the JS SDK's `publishData`/`RoomEvent.DataReceived`)
was checked against the actually-installed `livekit-agents`/`livekit` packages and the pinned
`livekit-client@2.22.3` SDK's own type definitions, not assumed from memory — this repo's own logged
convention, since it caught real bugs earlier in the project.

**Not verified:** an actual LiveKit room — every check above mocks the room/data-channel layer
directly, same "API shape confirmed, live behavior not" caveat as everything else in this prototype
(see "Sandbox limitations" below). A real agent ↔ browser round-trip over a live room, and an actual
Judge0 instance, have never run in this sandbox. Full detail: prototype README's "Data channel +
Monaco frontend" subsection under "Coding."

## DPR gap-closure phase (2026-09-24) — tenancy, consent, Redis state, cost tracking, coding escalation

Triggered by a fresh audit of `docs/DPR.md` against the actual code (found real gaps: no tenancy at
all, no consent flow, `InterviewState` living only in process memory, zero cost/token tracking, a
prompt-injection framing issue) plus new requirements from a stakeholder meeting (spoken confidence
check, medium→hard escalation with the "basic" tier removed, coding difficulty progression, a `/100`
headline score, teacher-feedback ML deferred to Phase 2). Full plan: see this session's approved plan
(multi-batch — tenancy first since almost everything else depends on organization/candidate identity).

**Batch 0 — correctness/security fixes:**
- Fixed the DPR §25 violation the audit found: `agent.py`'s `resume_block()`/`InterviewState.summary()`
  now wrap candidate-controlled resume text and submitted code in explicit `<candidate_resume_data>`/
  `<candidate_submitted_code>` tags with a guard instruction, instead of concatenating them bare into
  the system prompt.
- Coding-stage turn-taking suppression is now a REAL mechanism (`raise StopResponse()`, LiveKit
  Agents' actual API for this — verified via `inspect.signature`/`inspect.getsource` before use), not
  just a prompt instruction — `candidate_addressed_interviewer()` heuristic gates it.

**Batch 1 — multi-tenancy (DPR §5/§8), the foundation everything else depends on:**
- `shared/schema.sql` gained `organizations`, `users`, `org_members`, `cohorts`,
  `cohort_memberships`, `interview_assignments`, `roster_imports`, `audit_log`, plus RLS on every
  tenant table via a new `app_org_visible()` policy function.
- **Two real, serious bugs found and fixed only by actually running the live isolation test**, not by
  writing the policies and assuming they worked:
  1. The docker-compose `POSTGRES_USER` (`interview_app`) is a Postgres **superuser** by default in
     the official image — superusers bypass RLS unconditionally, `FORCE ROW LEVEL SECURITY` or not.
     Fix: a new, deliberately unprivileged `interview_app_rls` role that every regular query now runs
     as (`db.DATABASE_URL`); `interview_app` is now ONLY for schema DDL (`db.ADMIN_DATABASE_URL`).
  2. A recycled pooled connection reads a transaction-local GUC back as `''` (empty string), not
     `NULL`, once its transaction ends — crashed `app_org_visible()`'s `::uuid` cast instead of safely
     denying access. Fixed with a `NULLIF(..., '')` guard.
- `shared/db.py` gained `org_scope()`/`session_scope()` context managers (session-level `set_config`,
  NOT wrapped in one enclosing transaction — an earlier transaction-wrapped version would have held a
  DB transaction open for an entire ~40-minute interview; caught before it shipped).
- `shared/auth.py` (new): Google Workspace OIDC verification (real code, tested against a mocked
  JWKS/discovery doc — no real Workspace tenant available) + email magic-link fallback + role
  resolution. `shared/audit.py` (new): break-glass platform-admin access, logged before granted.
- **A third real bug, found only by running the actual server process**: `load_dotenv()` ran AFTER
  `import db` in both `server/main.py` and `agent/agent.py` — `db.py` reads `DATABASE_URL` as a
  module-level constant at import time, so the real `.env` value was silently never used. Fixed in
  all three processes (`evaluate_session.py` had the same bug in a different form — it never called
  `load_dotenv()` at all).
- **Verified**: a real cross-tenant isolation test against live Postgres — org A cannot read or write
  ANY of org B's rows through an org-A-scoped connection, an unscoped connection sees nothing, and the
  restricted role is confirmed non-superuser. This is the DPR §29 Phase 1 exit criterion, actually met.

**Batch 2 — consent + mandatory resume confirmation (DPR §6.1/§26.2):**
- Both were previously entirely absent — closed via `consents` table + `/api/consent`,
  `/api/resume/confirm` endpoints, and a real `index.html` UI (checkbox consent screen, editable
  resume-confirmation form) gating `/api/token`. Verified live in a real browser (consent → resume
  input unlocks → confirm/skip → join enables), not just unit-tested.

**Batch 4 — Redis-backed InterviewState + cost tracking (DPR §7.3/§9.6/§24):**
- `agent/redis_state.py` (new): checkpoints `InterviewState` to Redis on every turn/stage transition.
  Scope, honestly stated: builds the WRITE side and full serialize/deserialize contract (tested
  round-trip against a real Redis container); does NOT build session resumption (reconnecting a
  crashed process to the same room) — that needs a job-dispatch-level mechanism this phase doesn't add.
- `shared/llm_client.py`'s `complete()` now logs every call to a new `model_requests` table (tokens,
  latency, estimated cost) — the table DPR §24 calls "the source of truth for the §9.4 ceilings,"
  which didn't exist before this phase.
- `evaluator/evaluate_session.py` gained `compute_core_composite_100()` — a derived `/100` headline
  number (per the requirements review: "grade them on multiple aspects all adding up to 100"),
  computed FROM the same rigorous anchored 1-5 dimensions, NOT replacing them (DPR §19.3's whole point
  in moving off a granular scale still holds — this is a display convenience, not a new scoring path).
  **Also fixed a bug this phase's own tenancy rollout would otherwise have introduced**: every db.py
  call in `evaluate_session()` was missing `conn=`, which under RLS means it would have silently seen/
  written zero rows for every session, tenant or anonymous, once RLS went live. Fixed by resolving
  `organization_id` via `db.get_session_organization_id()` and opening one `db.session_scope()` for
  the whole flow.

**Batch 6 — coding module: extra language content + medium→hard progression:**
- `server/coding_problems.py` is now a registry (`CODING_PROBLEMS`) instead of one hardcoded problem —
  added "Longest Substring Without Repeating Characters" (hard) alongside Two Sum (medium), both
  Python + JavaScript, harness generation now generic (`function_name`/`arg_order`/`comparison` per
  problem) instead of hardcoding Two Sum's shape. **Every problem × language × outcome (correct/wrong/
  crashing) was actually executed locally** (python/node), not just read.
- New product behavior (2026-09-24 requirements review, extends DPR §16.1's original "one problem"
  scope): the coding stage starts on the medium problem and escalates to the hard one mid-stage,
  without ending the stage, if the candidate solves medium completely with ≥30% of the coding budget
  still remaining (`should_escalate_coding_difficulty()` in `agent.py`, mirrored in
  `coding_problems.should_escalate_to_hard()` — the two processes don't import from each other, kept
  manually in sync, documented). Wired end-to-end: `agent.py`'s `on_data_received` → a new
  `coding_problem_changed` data-channel message → `monaco-coding.js`'s `handleProblemChanged()`
  (re-fetches the harder problem, resets the editor/attempt tracking) — confirmed working in a real
  browser, including that `/api/coding/execute` correctly routes to the right problem's test cases.

**Interview flow changes (agent.py/stage_machine.py/director.py), independent of the batches above:**
- Escalation is now medium→hard only — the "basic" tier from the original meeting notes was removed
  after a follow-up decision; `stage_machine.DIFFICULTY_LABELS`/`MAX_DIFFICULTY_LEVEL` enforce the cap.
- A spoken confidence check now happens in warmup (candidate introduces themselves from their resume's
  professional summary, then says which skills they're most/least confident in) — captured via a new
  `confidence_note` field on the Director's own structured output, accumulated on
  `InterviewState.self_reported_confidence`, referenced by later stages' objectives.

**Explicitly deferred to Phase 2, not built this phase:** the teacher-feedback supervised-learning
loop for integrity false-flags — capturing labels is cheap, but actually retraining anything is gated
on having real reviewed session volume first, which doesn't exist yet; see the effort breakdown given
when this was discussed. **Still not done at all**: the vision-model resume extraction upgrade, object
storage (S3/MinIO), the cohort dashboard, full reporting, degradation/failover, minors/retention jobs —
see this session's plan file for the complete remaining-batch list if picking this up again.

## DPR gap-closure phase continued (2026-09-24, second pass) — object storage, degradation, minors/retention, reporting/dashboard, question banks, tests

Direct continuation of the phase above, same session, after the user said "don't work on aws but
cover the rest of the features and modules now" — i.e. skip the real-infra/AWS-keys track and keep
closing the remaining batches from this session's approved plan. Batches 3, 8, 9, 7, 5, 10 (in the
order actually built — dependency-driven, not numeric). Bedrock/AWS itself was NOT touched beyond the
provider-circuit-breaker CODE (no real AWS credentials used or needed for that).

**Batch 3 — object storage**: MinIO added to `infra/docker-compose.yml`, `shared/object_storage.py`
(put/get/delete/presigned-URL, SigV4-pinned after finding MinIO defaults to SigV2), resumes and code
submissions now flow through it with Postgres keeping only the object key. New `resumes`/
`resume_extractions` tables replace the old single-slot in-memory resume context with real,
content-hash-cached persistence.

**Batch 8 — degradation, circuit breaker, guardrails, observability**: real STT/TTS failure detection
via livekit-agents' `ErrorEvent`, a 3-strikes-per-direction degrade-to-text ladder with a working
frontend fallback panel, an LLM provider failover (`LLM_FALLBACK_PROVIDER`), 12h-cooldown +
report-must-be-opened attempt guardrails, and structured JSON observability logging.

**Batch 9 — minors gate + retention + deletion**: DOB-based camera-monitoring gate (found and fixed a
real bug: roster CSV upload didn't actually require `date_of_birth`, silently defeating the gate),
a retention sweep script for DPR §26.4's windows, and a candidate-initiated deletion endpoint.

**Batch 7 — reporting + cohort dashboard**: candidate/staff/trend reports, cohort readiness
distribution/heatmap/triage, PDF/XLSX exports, a vanilla-JS staff dashboard page. Found and fixed two
real gaps of the same shape: `next_actions` and the meeting's own headline `core_composite_100` score
were both computed by the evaluator and then discarded — neither had a database column to persist to.

**Batch 5 — question banks, drill mode, claim ledger**: curated Java+Spring/MERN content (16
questions, medium/hard only), a third "drill" interview template (8-10 min), and a claim-ledger
pipeline (live extraction, async-process consistency checking) — closing the last three gaps
`stage_machine.py`'s and `evaluate_session.py`'s own docstrings had been flagging since the Voice
phase.

**Batch 10 — permanent tests**: three ad hoc checks (tenancy isolation, roster idempotency,
prompt-injection wrapping) formalized as permanent, standalone (not pytest — this repo has never used
a test framework) scripts under `tests/`, kept rather than deleted per this session's plan.

**Everything above marked "✅ Done" in the status table this phase touched was run against real
Postgres/MinIO/a real running server (uvicorn on a scratch port) — not just written and assumed
correct.** Full detail, per module, is in the prototype `README.md`'s new sections (same one this
doc's read-first order already tells you to trust for exact function names/file paths).

**Still not done at all** (see "Excluded" in this session's plan file for the full reasoning): a real
login UI (every new auth/report/dashboard endpoint is real and tested, just not reachable from
`index.html`'s or `dashboard/index.html`'s current anonymous/paste-a-token flows), the calibration
programme, the gaze validation study, a real load test at 150 concurrent sessions, a live Google
Workspace SSO round-trip, and the teacher-feedback ML retraining pipeline (label capture itself was
also never added — deferred with the retraining pipeline, see the confidence/escalation section
above).

## End-to-end buildout phase (2026-09-25) — login UI, AI-generated content, voice provider chain,
## proctoring persistence, device check, real infra

The single biggest thing this phase changes: **this is no longer a sandbox with no live
infrastructure.** A real, natively-installed Postgres 18 and a real local Ollama server (both
already present on the dev machine this phase ran on) were found and wired in directly — meaning a
large fraction of what earlier phases could only mark "structurally correct, not confirmed live" is
now genuinely **confirmed live** in this phase, including two real bugs that were ONLY found by
actually running things end-to-end (see below). `docker compose up` was also run for real partway
through this phase, bringing LiveKit, Judge0, and object storage genuinely online too (see "Real
infra now available" below).

**Closed this phase, DPR/plan-mode-approved scope, previously flagged as missing:**

- **Login UI + student dashboard + mode picker** (`server/static/login.html`,
  `server/static/student/index.html`) — the single biggest standing gap the previous phase's own
  "Suggested immediate next step" named. Magic-link sign-in (dev-mode token shown directly, no email
  infra), a dashboard with "Start Interview" (reveals a Discussion/Coding picker) and "Start
  Assignment" (skips the picker entirely, per the product decision that assignment mode has no
  mode-choice step), and a past-attempts table backed by the already-existing
  `db.get_candidate_sessions`. `index.html` reads `?mode=` from the URL and attaches a stored
  `Authorization` header to every fetch that already accepted `get_principal_optional` — fully
  additive, the anonymous fallback flow is unchanged when no token is present.
- **A fourth session template, "assignment"** (`agent/stage_machine.py`'s `build_default_stages`,
  DPR §3.2-adjacent, a 2026-09-25 requirements addition): `warmup -> assignment_qa -> wrap`, drawing a
  random, difficulty-ascending sample from an LLM-generated question pool. `interview_sessions` gained
  an `interview_mode` column (`discussion|coding|drill|assignment`), threaded from the student
  dashboard through `/api/token`'s new `mode` param, LiveKit participant metadata, and
  `agent.py`'s `entrypoint()` (`get_session_context`, renamed/extended from `get_candidate_org_context`).
- **An "AI brain" that actually reads the resume and prepares questions, simple->hardest**
  (`shared/question_generator.py`, `server/coding_problem_generator.py`) — the literal product ask.
  Layered ON TOP of the existing live Director/escalation logic, never replacing it:
  `stage_machine.build_default_stages()`'s objective-building now prefers generated content over the
  curated bank over improvisation, for `stack_fundamentals`/`scenario`, plus the new
  `assignment_pool`. Coding problems follow the same pattern via a NEW table
  (`generated_coding_problems`) and a self-verification step that actually RUNS the generated
  reference solution locally (python3/node) against its own generated test cases before ever caching
  it as `verified=true` — the exact discipline that caught the hardcoded Two Sum fixture's bug
  earlier in this project, now applied to LLM-generated content specifically. Both are cached by
  resume `content_hash` so a repeat attempt against the same resume doesn't re-pay for generation.
- **Resume vision-model extraction** (`shared/resume_vision.py`) — PDFs now try a vision-model pass
  FIRST (real PDF-to-PNG rendering via `pymupdf`), falling back to the existing pypdf text path on
  any failure. Closes the PLAN.md §10/§14 deviation every earlier phase's docs flagged. DOCX stays
  text-only (rasterizing DOCX needs a conversion step out of scope this phase).
- **A switchable voice provider CHAIN, not just one fallback** (`shared/voice_client.py`, rewritten):
  `STT_FALLBACK_CHAIN`/`TTS_FALLBACK_CHAIN` (default: sarvam -> deepgram -> local engines), each
  attempt recorded and published to the browser as `voice_provider_status` — DPR the requirements
  review actually asked for by name ("mention which tool failed and mention which we are falling
  back to"). Sarvam AI (STT: saaras, TTS: bulbul) is now the primary provider, built against Sarvam's
  real documented REST API (fetched live while building this, not assumed). THREE local, zero-API-key
  engines were added and genuinely verified with real model downloads + real inference on this dev
  machine: **faster-whisper** (STT), **Vosk** (STT), **Piper** (TTS) — all real, not stubs. Kokoro-TTS
  was installed but its import proved too slow/heavy to practically verify this phase and was
  deliberately left out of the active chain; NVIDIA NeMo, Kyutai STT, Chatterbox, F5-TTS, and Coqui
  XTTS-v2 were not attempted at all (heavy/GPU-oriented, or license-restricted for a SaaS — see
  `voice_client.py`'s own docstring for the reasoning per engine).
- **A THIRD LLM provider: local Ollama, zero cloud API key** (`shared/llm_client.py`) — confirmed
  with real calls against this dev machine's actual installed models (`gemma4:latest` [vision-capable],
  `llama3.2:3b`, `mistral:latest`). `resume_extraction` uses `gemma4` specifically for its vision
  capability; every other role uses `mistral`/`llama3.2:3b` after `gemma4`'s real measured latency
  (~196s for one vision call, due to its own extended "thinking" mode) made it impractical for
  non-vision roles too.
- **Session-scoped proctoring events, replacing the old single global in-memory list** — the
  architectural gap `docs/handoffs/proctoring.md` named as blocking the staff report's integrity
  timeline and the cohort triage queue's integrity rows (both were hardcoded `None`/`"not_available"`
  before this phase; both are now real). New `proctoring_events` table, RLS via the same
  EXISTS-back-to-`interview_sessions` pattern `turns`/`claims` already use. **A real, serious bug
  found only by running the new permanent test (`tests/test_session_scoped_proctoring.py`) against
  live Postgres**: `client_timestamp` arrives from the browser as a JSON string, but asyncpg rejects a
  raw string for a `TIMESTAMPTZ` column outright — and this file's own "proctoring must never crash
  the interview" try/except was silently swallowing that `DataError` on every single event. **No
  proctoring event had actually been persisting at all** until this was found and fixed
  (`server/main.py`'s `ProctoringEvent.client_timestamp` is now typed `datetime`, so Pydantic parses
  it correctly at the API boundary). Exactly the kind of bug this project's "actually run it, don't
  just read it" convention exists to catch.
- **Deeper gaze signal integration** (`server/static/proctoring.js`, `server/gaze_aggregation.py`) —
  personal baselining (DPR §17.4): the gaze calibration screen's CENTER point now also samples the
  candidate's own resting yaw/pitch angle and subtracts it as a per-session offset before the fixed
  thresholds apply (only when calibration was itself reliable — an unreliable calibration's angle
  samples are just as untrustworthy as its on/off-screen classification). Gaze×keystroke
  cross-referencing (DPR §17.2): `monaco-coding.js`'s existing `keystroke_heartbeat` is now ALSO
  logged as a session-scoped proctoring event (previously only reached the live agent, never
  persisted anywhere `gaze_aggregation.py` could read it back from); `flag_gaze_during_active_typing()`
  adds a `flagged_during_typing` bool to gaze episodes that overlap a nearby keystroke — still just an
  additional flag, never a verdict.
- **Proctored lockdown, fully wired** (`server/static/lockdown.js` into `index.html`) — fullscreen
  request on Join, exit detection with a real "click to resume" overlay, keyboard-shortcut blocking,
  and — new this phase — REAL `copy`/`cut` event blocking (not just the keydown classifier, which
  can't catch a right-click-menu-triggered copy). Extension detection/disabling, true fullscreen
  force-lock, OS-level shortcut interception, and screenshot/recording prevention remain
  **permanently out of scope, by design** — none of these are possible from a web page in any
  browser, ever (see `docs/handoffs/interview-lockdown.md`'s own "what's not possible" section,
  unchanged).
- **Device pre-flight check screen** (`server/static/device-check.js`) — browser-support
  feature-detection, a real round-trip-latency measurement against a new no-auth `GET /api/ping`,
  and mic/camera PRESENCE checks (no face-detection model here — that stays gaze work's territory) +
  a speaker test tone, gating the rest of the flow. Deliberately no background-noise-quality gate
  (that's audio-integrity monitoring, out of this screen's scope by explicit product decision).
- **90s keystroke-idle coding-stage trigger** (DPR §11.5's previously-missing third trigger, now
  real) — `InterviewState.is_keystroke_idle()`, fed by the same `keystroke_heartbeat` message above,
  checked alongside the existing time-budget check in `coding_stage_watchdog`.
- **Always-visible live transcript of the interviewer's QUESTIONS ONLY** — `agent.py`'s existing
  `conversation_item_added` listener now unconditionally publishes `transcript_line` for
  assistant-role turns (previously this only existed for the degraded-to-text fallback panel).
  Never the candidate's own answers, matching the product ask exactly.
- **Two new permanent regression tests** (`tests/test_generated_content_verification.py`,
  `tests/test_session_scoped_proctoring.py`) — see `tests/README.md` for what each guards against,
  including the datetime bug above, which the second one actually caught.

**Real infra now available, confirmed live this phase** (previously all "no Docker daemon in this
sandbox" per every earlier phase's Sandbox Limitations section — that blanket caveat no longer
applies as stated; see the per-service notes below for what's still genuinely blocked):
- **Postgres**: a native Windows Postgres 18 service was found already running on this dev machine
  (port 5432) and used directly — `shared/schema.sql` (including every new table this phase added)
  was run against it for real. `docker compose up`'s own `postgres` container (port 55432, per this
  project's existing port-conflict override convention) was ALSO brought up later this phase and is
  what the new permanent tests default to, matching the existing three tests' own convention.
- **Ollama**: see the LLM-provider bullet above — real, not simulated.
- **LiveKit**: confirmed reachable (`HTTP 200` on `:7880`) once `docker compose up` actually ran.
- **MinIO is DEAD — replaced with SeaweedFS.** Both `minio/minio` on Docker Hub and
  `quay.io/minio/minio` now refuse anonymous pulls on every tag tried (confirmed live, not a
  transient error), and MinIO's own direct binary distribution (`dl.min.io`) returns `410 Gone` —
  MinIO's free-tier distribution appears to have been discontinued entirely as of this phase.
  `infra/docker-compose.yml`'s `minio` service is now `objectstore`, running
  `chrislusf/seaweedfs` (Apache-2.0, pulls freely) — every operation
  `shared/object_storage.py` uses (`head_bucket`/`create_bucket`/`put_object`/`get_object`/
  `delete_object`/`generate_presigned_url`) was individually re-verified against a real, live
  SeaweedFS S3 gateway this phase, not just assumed API-compatible. Env var names
  (`MINIO_ENDPOINT_URL` etc.) were deliberately left unchanged — they're this app's own config
  surface, not tied to which server implements S3 underneath.
- **Judge0 execution is STILL blocked**, but the failure mode changed: instead of hanging forever
  (the previous phase's finding), a real submission now fails immediately with `"Internal Error" /
  "No such file or directory @ rb_sysopen - /box/script.py"` — `isolate`'s sandbox still can't set up
  its execution box under this host's cgroup v2-only WSL2 VM. Same root cause as before
  (judge0/judge0#583), just a different symptom; not a code bug, not something this repo's own
  `docker-compose.yml`/`judge0.conf` can fix without a real Linux Docker host.
- **A real static-files startup bug, found only by actually launching the server via a wrapper**:
  `server/main.py`'s `StaticFiles(directory="static", ...)` used a bare relative path, which
  resolves against the PROCESS's cwd — fine when launched exactly as this repo's own README
  documents (`cd server && uvicorn main:app`), but a real footgun for any other launch method (a
  wrapper script, an IDE run config, a different working directory). Now
  `Path(__file__).resolve().parent / "static"` — always correct regardless of launch cwd.

**Explicitly out of scope this phase** (per the approved plan's own scope lines, not oversights):
NVIDIA NeMo/Kyutai STT/Chatterbox/F5-TTS/Coqui XTTS-v2 (see the voice-provider bullet above),
Kokoro-TTS (installed, not wired — too slow to verify this pass), a full Chrome/Firefox/Safari
lockdown compatibility matrix (checked in this session's one available browser only), a real load
test, teacher-feedback ML retraining, and a Google Workspace SSO live round-trip (still no real
Workspace tenant available).

## Working conventions — please follow these, they're load-bearing for consistency

This codebase has a consistent house style across every module built so far. Deviating from it will
make the next handover harder, not easier.

- **Split pure logic from untestable wiring, always.** Every module that touches a live service
  (camera, LLM, DB, Judge0) has its actual decision-making logic in small, pure, directly-testable
  functions, with only a thin wiring layer touching the real API. Examples: `EnergyVadGate`/`rmsOf`
  vs. `attachVadGate` (`vad-gate.js`); `compute_calibration_quality` vs. `runGazeCalibration`
  (`proctoring.js`); `validate_evaluation_response`/`compute_core_composite` vs. `evaluate_session`
  (`evaluate_session.py`). Follow this split for anything new.
- **Verify API assumptions against the actually-installed library before writing code against
  them**, don't rely on memory/training data for exact method signatures. This caught real,
  concrete bugs multiple times in this project (a wrong VAD event field, a wrong asyncpg arg count,
  wrong LiveKit track-publication API guesses). When you're about to call an unfamiliar library
  method, run a quick `inspect.signature(...)` or equivalent check first.
- **When you can actually execute the real logic instead of just testing around it, do that.** The
  coding-harness bug and the resume-fixture math bugs earlier in this project were both caught by
  *running the generated code*, not by reading it. If something generates code/SQL/prompts, try to
  run the generated artifact somewhere, not just assert its shape.
- **Document every deviation from `PLAN.md`/`docs/DPR.md` in two places**: a docstring/comment in
  the code itself, AND a paragraph in the relevant README section, explicitly labeled as a
  deviation with the reasoning. Never let a simplification be implicit — someone reading only the
  README should be able to tell exactly what's real vs. approximated vs. missing, for every module.
- **Never claim something is "verified" without saying against what.** This project distinguishes
  "unit-tested directly," "tested against a mocked external service," and "confirmed live" as three
  different claims — always say which one applies. Following that discipline is what makes the
  README trustworthy enough to hand off on.
- **`session_id` lives in exactly one place: the voice agent process** (`agent/agent.py`, generated
  locally per run). `server/main.py` and the browser are deliberately stateless with respect to it.
  Don't thread session identity through a third component without a real reason — this was a
  conscious simplification (see `shared/db.py`'s module docstring) to avoid multi-tenant/session
  plumbing before the actual Foundation/tenancy phase.
- **Nothing should ever crash or block the interview.** Every external call in the agent process
  (DB writes, diarization, resume fetch) is wrapped so a failure logs a warning and the interview
  continues. Match this for anything new you add to the live turn loop.
- **Clean up test artifacts.** `__pycache__`, scratch test scripts (this project's convention:
  prefix with `_test_` or `_harness_` and delete them after use), and temp `.env` copies used for
  local endpoint testing should not be left in the repo.

## Sandbox limitations — read before assuming anything "just works"

Updated again in the end-to-end buildout phase (2026-09-25) — this section used to say "no Docker
daemon, no camera/mic, no real API keys" as a blanket statement; that's no longer accurate. What's
now genuinely resolved vs. what still isn't:

**Resolved this phase:**
- **Postgres**: real (a native install on the dev machine, plus the docker-compose one once
  `docker compose up` was run for real) — every schema change and every new query this phase added
  was run against it, not mocked.
- **An LLM provider with no API key needed at all**: real, local Ollama — Director/Interviewer/
  Evaluator/resume-extraction/question-generation/coding-problem-generation can all run against it
  today, confirmed with real calls.
- **A voice provider with no API key needed at all**: real, local faster-whisper (STT) + Piper
  (TTS) — confirmed with real model downloads and real inference.
- **Docker daemon**: real, brought up for real partway through this phase — LiveKit, Judge0, and
  object storage (SeaweedFS, replacing dead MinIO) are all genuinely reachable now.

**Still genuinely blocked, same as before:**
- **No camera or microphone in THIS environment specifically** — the device-check screen and
  proctoring code paths are verified only up to the point where they'd touch a real device in THIS
  sandbox; the denial/failure paths were tested live in a real browser here, the success paths
  need testing on a machine with an actual camera/mic (the dev machine this phase ran on has real
  Docker/Postgres/Ollama, but this specific execution environment still has no device access).
- **No real Sarvam/Deepgram/LiveKit-production API keys** — the voice provider chain's cloud tiers
  (Sarvam, Deepgram) and a live end-to-end voice round-trip through a real LiveKit room are
  structurally correct and tested with mocks/local fallbacks, never called for real. The user
  running this phase has committed to supplying Deepgram + LiveKit keys; not yet provided as of
  this doc's last update.
- **Judge0 code EXECUTION** — reachable now (unlike before), but still can't actually execute code;
  see the end-to-end buildout phase section for the current failure mode (an immediate `isolate`
  sandbox error now, instead of a hang) and why it's a platform limitation, not a code bug.

## Live-infra verification (2026-09-23) — what's now confirmed vs. still blocked

`docker compose up` in `infra/` was run for real for the first time, against a shared Docker Desktop
host that also runs unrelated projects (don't assume a clean machine — see the port-conflict note
below). Results:

- **Postgres: confirmed live.** `shared/db.py`'s `init_schema()` plus every insert/read function
  (sessions, turns, evaluations, dimension scores, code submissions, execution results) ran against
  the real container and passed. The "unverified against a real Postgres instance" caveat that used
  to be in `shared/db.py`'s docstring and this doc no longer applies.
- **LiveKit: confirmed reachable** (`HTTP 200` on `:7880`). The actual voice round-trip is still
  untested (needs a real Deepgram key + mic, see above).
- **A real bug found and fixed**: `infra/judge0.conf` had `REDIS_HOST=redis`, but the actual
  docker-compose service is named `judge0-redis` — Judge0 couldn't reach its own queue at all until
  this was corrected. Only found because this was actually run, not mocked.
- **Judge0 execution: still blocked, root cause fully diagnosed, not a code bug.** `judge0/judge0:1.13.0`'s
  `isolate` sandbox requires cgroup v1; this (and any current) Docker Desktop for Windows/WSL2 host
  runs cgroup v2 only, and `privileged: true` does not work around it — confirmed against
  [judge0/judge0#583](https://github.com/judge0/judge0/issues/583), an exact-match upstream issue.
  Two remediation paths were tried and both failed to change anything:
  1. A newer image tag — Docker Hub's newest available tag is `1.13.1` (same 2+-year-old release
     era, same `isolate`/cgroup-v1 dependency; the linked issue confirms no version fixes this).
  2. Forcing WSL2 to cgroup v1 via `.wslconfig`'s `kernelCommandLine = systemd.unified_cgroup_hierarchy=0`
     — confirmed the kernel actually booted with that parameter (`cat /proc/cmdline` inside the
     `docker-desktop` WSL distro shows it), but Docker Desktop's own container runtime uses a custom
     minimal init (not systemd) inside its WSL2 VM and mounts cgroup v2 regardless — the parameter
     has no effect on it. Reverted (`.wslconfig` removed) since it accomplished nothing.

  **This is a genuine, currently-unfixed platform limitation of Judge0 1.13.x on Docker Desktop for
  Windows**, not something to keep spending time on without either a Linux Docker host (a real Linux
  VM/machine, not Docker Desktop for Windows) or an unmaintained-for-2-years upstream shipping a fix.
  The exact source code Judge0 would run was already independently verified correct by actually
  executing it locally (see prototype README's "Judge0 execution" section) — the gap that remains is
  purely "does Judge0's own sandboxing plumbing work on this host," not "is the code correct."

- **Port conflict note**: this dev machine already runs an unrelated project's Postgres on the
  default `5432`. `infra/docker-compose.yml`'s postgres service now reads `POSTGRES_HOST_PORT` from
  `infra/.env` (default still `5432` for a clean machine) — see `infra/.env.example`. If you hit the
  same "port is already allocated" error, that's why; don't touch other unrelated containers running
  on a shared Docker host to fix it, just add your own `infra/.env` override.

If you have a real camera/mic and API keys, **running the full voice loop end-to-end is still the
single highest-value thing left** — Postgres and LiveKit are confirmed reachable, so the remaining
gap is genuinely just "plug in real Deepgram + LLM provider keys and see what breaks," not
infrastructure reachability.

## How to run it

See [`prototype/voice-agent-livekit/README.md`](prototype/voice-agent-livekit/README.md)'s
"Prerequisites" and "Setup" sections — exact commands, which `.env` vars to fill in, which terminal
runs which process (up to 5 now: LiveKit+Postgres+Judge0 via `docker compose`, the voice agent, the
resume/token/coding server, the evaluator, and the browser).

## Feature handoffs to other colleagues (2026-09-24)

Several features are being handed off to other people to continue, each with its own doc under
`docs/handoffs/` (same read-first convention as this file — read the handoff doc before touching
the code, don't re-derive the current state from scratch):

- **[Proctoring / integrity subsystem (umbrella doc)](docs/handoffs/proctoring.md)** — the full
  signal inventory (DPR §17.2) against what's actually built, and the one architectural gap that
  matters most: the entire event pipeline is a single in-memory list with no `session_id` at all,
  which is the root cause blocking the staff report's integrity timeline and half the cohort triage
  queue. Read this one first if "proctoring" broadly is what you're picking up; it links to the two
  more specific docs below for gaze and lockdown.
- **[Gaze detection](docs/handoffs/gaze-detection.md)** — points at the existing code
  (`server/static/proctoring.js`'s head-pose-based zone classification + calibration,
  `server/gaze_aggregation.py`'s episode aggregation), what's verified against what, and the real
  gap the requirements meeting named that isn't built at all yet (glasses/reflection handling). No
  new code from this session — this feature already existed, the doc is the handoff.
- **[Interview lockdown](docs/handoffs/interview-lockdown.md)** (fullscreen lock, keyboard-shortcut
  blocking, tab-switch detection) — brand new feature, previously nonexistent. The handoff doc leads
  with what's NOT achievable from a web page (browser extensions can't be detected/disabled by a
  page, at all, ever; fullscreen can't be force-locked, only requested-and-monitored; OS-level
  shortcuts like Alt+Tab never reach the browser) before describing the realistic scope. A starting
  scaffold exists at `server/static/lockdown.js` (pure keyboard-shortcut classifier, unit-tested;
  fullscreen/keydown/context-menu wiring, NOT yet wired into `index.html` or tested in a real
  browser) — the doc's own TODO list says exactly what's left.

## Suggested immediate next step

Every batch in this session's approved plan is now closed except the items explicitly excluded from
the start (see the plan file's "Excluded" section: calibration programme, gaze validation study, a
real load test at scale, a live Google SSO round-trip, secrets-management-backend selection, and the
business decisions DPR §30 assigns to Founder/Product). What's actually left is infra/UI, not more
gap-closure batches:

1. **Real infra/keys track** (unchanged from before this phase, since it was explicitly out of scope
   this time — "don't work on aws"): a real Deepgram key + one real LLM provider key + an actual
   camera/mic. Fill in `agent/.env`/`server/.env`/`evaluator/.env`, run a full discussion-mode
   interview end-to-end, then flip `INTERVIEW_MODE=coding` (or `drill`, now a third option) and
   confirm the data-channel wiring round-trips over a live LiveKit room — every check on that wiring
   so far mocks the room/data-channel layer directly. Judge0-dependent verification stays blocked on
   a Linux Docker host (see "Live-infra verification" above).
2. **A real login UI**: this is now the single biggest gap between "the backend is done" and "the
   product is usable" — tenancy, auth, reports, cohort dashboard, attempt guardrails, and the minors
   gate are all real, tested, and live-verified, but `server/static/index.html` still only has the
   original anonymous-fallback candidate flow, and `server/static/dashboard/index.html` has a
   paste-a-token field instead of a sign-in page. Every endpoint these would call already exists.
3. **Subject-matter review of draft content**: `CONSENT_ITEMS` (server/main.py) and the 16 curated
   question-bank Q&A pairs (shared/question_bank.py) are both explicitly flagged as my own draft, not
   reviewed by legal/an SME respectively — worth a real review pass before any of this touches a real
   candidate.
