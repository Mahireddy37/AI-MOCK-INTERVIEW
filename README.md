# AI Technical Interview Platform

Resume-driven, voice-only AI technical interviews for college and training-institute placement readiness. Built from **Technical DPR v2.0 (September 2026)** — see [`docs/DPR.md`](docs/DPR.md) for the source-of-truth product/architecture spec and [`PLAN.md`](PLAN.md) for the implementation plan derived from it.

> **Status:** Active prototyping. **Read [`HANDOVER.md`](HANDOVER.md) first** if you're picking this
> project up in a new session — it's the up-to-date orientation doc (what's built, what's tested,
> what's in progress right now, and the conventions this codebase follows). This README's
> "Repository layout" and "Getting started" sections below describe the eventual *production*
> monorepo target per `PLAN.md` §3, which does not exist yet — the actual runnable code today lives
> entirely under [`prototype/voice-agent-livekit/`](prototype/voice-agent-livekit/README.md), which
> has its own much more detailed and current README.

## What this product does

A candidate uploads their resume, confirms the AI's extraction of their projects/skills/stack, and takes a 30-minute (extendable to 40) spoken technical interview conducted by an AI interviewer in Indian English. The interview escalates in difficulty until the candidate's depth runs out, optionally includes a live-coding block with real code execution, and closes with a project deep dive and a scenario question. The candidate and their institution receive a rubric-scored report with transcript evidence — never a bare number, never an unexplained verdict.

Full product definition: [`docs/DPR.md`](docs/DPR.md) §2–§6.

## Repository layout (target — see PLAN.md §3)

```
/apps
  /web            Next.js — candidate app (Monaco, media capture, on-device gaze inference) + staff dashboard
  /api            FastAPI — synchronous REST API
  /voice-agent    LiveKit Agents worker — the realtime STT→Director→Interviewer→TTS turn loop
  /workers        Celery workers — evaluation, resume extraction, proctoring aggregation, reports, cohort rollups
/packages
  /shared-types   Generated OpenAPI/zod types shared between web and api
  /py-shared      SQLAlchemy models, RLS session helper, LLMService, prompt/rubric registry
/db/migrations    Alembic migrations
/content          Authored question banks, reference answers, scenarios (versioned source)
/infra            docker-compose and deployment config
/docs             DPR, architecture notes, ADRs
```

None of these directories exist yet. They are created as each implementation phase in `PLAN.md` begins.

## Core architecture (summary)

The system is split into a **synchronous** path (the live interview — stage machine, turn loop, director/interviewer, never touched by the evaluator) and an **asynchronous** path (everything after the interview ends — evaluation, rubric scoring, report generation, proctoring aggregation, cohort rollups). This split is what makes the sub-second in-loop latency budget and the 90-second report budget independent, achievable numbers rather than one number that can't be met.

- **Frontend:** Next.js, React, Monaco Editor; on-device MediaPipe + ONNX Runtime Web for gaze inference (frames never leave the browser).
- **Realtime:** LiveKit / WebRTC, LiveKit Agents; WebRTC data channel carries code state.
- **Backend:** Python, FastAPI; Celery over Redis for async workers.
- **Database:** PostgreSQL with pgvector and PgBouncer, PostgreSQL Row-Level Security for tenant isolation.
- **Code execution:** Self-hosted Judge0 behind a queue — Java, Python, C++, C, JavaScript, SQL.
- **Object storage:** S3-compatible, keys prefixed by `organization_id`.

Full rationale and detailed contracts: `PLAN.md` §3–§14.

## Multi-tenancy

The institution is the tenant. Shared-schema PostgreSQL, `organization_id` on every tenant table, enforced by Row-Level Security (the database is the enforcement point, not the application). See `PLAN.md` §5 and §16.

## Getting started

There is no production monorepo yet (the `/apps`, `/packages` layout above is still just the
target). What DOES run today is the prototype: see
[`prototype/voice-agent-livekit/README.md`](prototype/voice-agent-livekit/README.md)'s "Prerequisites"
and "Setup" sections for exact steps (`docker compose up`, per-process `.env` files, which terminal
runs what). It requires Docker, a free Deepgram key, and a free OpenRouter key — no paid accounts.

## Key documents

| Document | Purpose |
|---|---|
| [`HANDOVER.md`](HANDOVER.md) | **Start here for a new session.** Current status, what's mid-flight, working conventions, sandbox limitations to know about. |
| [`docs/DPR.md`](docs/DPR.md) | Technical DPR v2.0 — product definition and architecture source of truth |
| [`PLAN.md`](PLAN.md) | Implementation plan: gap analysis, data model, contracts, phases, blockers, open decisions |
| [`prototype/voice-agent-livekit/README.md`](prototype/voice-agent-livekit/README.md) | The actual prototype's documentation — module-by-module, what's built, what's tested, what's not |

## Non-goals (deliberately out of scope — see DPR §4)

- No behavioural, HR, or aptitude interview rounds.
- No emotion, sentiment, personality, or truthfulness inference from face, voice, or language.
- No cheating verdict or single integrity score — proctoring produces observations for human review only.
- No claim that a technical answer was "wrong" — reports state what an answer did not cover against a reference.
- No cross-stack technical score ranking.
- No candidate code execution on application infrastructure.
- No dependency on a single model provider or a single model gateway.

## Contributing / working conventions

Not yet established — this section will be filled in during Phase 1 once CI, linting, and testing conventions are chosen (see `PLAN.md` §19 for the intended testing strategy).
