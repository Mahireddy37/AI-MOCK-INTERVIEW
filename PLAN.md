# AI Technical Interview Platform — Architecture & Implementation Plan

> Derived from [`docs/DPR.md`](docs/DPR.md) (Technical DPR v2.0, September 2026). This is the engineering plan of approach — architecture, data model, contracts, phasing, and open decisions — reviewed and approved before implementation begins.

## Context

`G:\AI mock interviews` was a **completely empty directory** at the time this plan was written — not a git repo, no manifests, no source of any kind. This is a **greenfield build**. The DPR v2.0 is a mature, internally-consistent, unusually prescriptive spec: it already names the stack, the tenancy model, the latency budget, the cost ceiling, the rubric design and the phase sequence. The job here is not to invent architecture from scratch — it's to (a) turn the DPR's prose into concrete module boundaries, schemas and contracts, (b) fill the gaps the DPR deliberately leaves open (composite formula, confidence fields, dispute workflow, failure matrix), and (c) sequence the build into phases small enough to actually finish one at a time.

Legend used throughout: **[DPR §x.x]** = requirement sourced directly from the document. **[REPO]** = constraint from existing code (none exist — noted only where relevant). **[REC]** = recommended engineering decision, not mandated by the DPR. **[DECISION]** = requires sign-off before Phase 1 starts.

---

# 1. Repository Assessment

- Directory was empty: no `.git`, no `package.json`/`pyproject.toml`, no source files, no CI config, no infra-as-code.
- Nothing to reuse, nothing to reconcile, no legacy conventions to respect.
- Practical consequence: every cell in the gap matrix below reads "None — greenfield," and every architectural decision in this plan is a fresh recommendation, not a migration from an existing pattern.
- **[REC]** Initialize git and a monorepo skeleton as the literal first commit of Phase 1.

---

# 2. DPR → Repository Gap Analysis

| System | Existing implementation | Gap | Proposed implementation | Dependencies | Risk |
|---|---|---|---|---|---|
| Tenancy / RLS **[DPR §8]** | None | 100% | Shared-schema Postgres, `organization_id` on every tenant table, RLS policies, `app.current_org_id` session var set post-auth | Postgres 15+, auth middleware | Low — well-trodden pattern |
| Auth / roles **[DPR §5, §8.3]** | None | 100% | Google Workspace SSO (primary), email magic-link (fallback); 5 roles; roster-based provisioning, no self-signup | SSO provider config, roster import | Medium — SSO domain verification per institution |
| Resume ingestion **[DPR §14]** | None | 100% | Vision-model page extraction, content-hash cache, mandatory candidate confirmation | Vision-capable model access | Medium — extraction accuracy on Canva-style resumes |
| Voice pipeline **[DPR §11]** | None | 100% | Cascaded STT→Director→Interviewer→TTS via LiveKit Agents, client VAD gating, semantic endpointing | LiveKit infra, STT/TTS providers | High — latency budget is unforgiving (700ms in-loop) |
| Interview orchestration **[DPR §13]** | None | 100% | Explicit stage machine, `InterviewState` in Redis+Postgres | Redis, Postgres | Medium — state machine correctness under disconnect/reconnect |
| Coding + Judge0 **[DPR §16]** | None | 100% | Monaco + WebRTC data channel + self-hosted Judge0 behind a queue | Judge0 self-host, 6 language images | Medium — burst-load sizing at end of lab slot |
| Evaluation **[DPR §19, §21]** | None | 100% | Async-only evaluator, anchored 1–5 scale, evidence spans, prompt/rubric versioning, re-scoring | Top-tier model access, gold set (§23) | High — calibration gates are the commercial claim |
| Proctoring / gaze **[DPR §17, §18]** | None | 100% | On-device MediaPipe+ONNX gaze classifier, event-only upload, human-review timeline | Base gaze model, pilot data collection | High — fine-tuning needs pilot data with long lead time |
| Reporting / cohort analytics **[DPR §8.4, §20]** | None | 100% | Candidate/staff reports, trend view, cohort dashboard, triage queue | Evaluation pipeline complete | Low — mostly query/render work once data model is right |
| Observability **[DPR §24]** | None | 100% | `model_requests` as cost source of truth + OTel traces + APM | — | Low |
| Data protection **[DPR §26]** | None | 100% | Consent versioning, minors hard-gate, retention jobs per artifact type | Legal review of DPDP obligations | High — regulatory, not purely technical |

No discrepancies to resolve between DPR and existing code, because there is no existing code. Where this plan deviates from a literal reading of the DPR, it's flagged inline as **[REC]** with rationale — e.g., the DPR names components (LiveKit Agents, Celery, Judge0) without specifying deployment topology; that topology is this plan's addition.

---

# 3. Proposed Architecture

**[DPR §7.1]** mandates five tiers: client surfaces, edge/transport, application core (sync + async, strictly separated), external providers behind abstractions, and data. **[REC]** Realize this as a **modular monolith with a small number of necessarily-separate deployables**, not a microservice mesh — because the DPR itself only forces a split where the runtime shape demands it (LiveKit Agents is a long-lived room-joining process; Celery workers scale independently of the request path; Judge0 is a separate open-source service by definition).

```
Candidate/Staff Browser
   │ HTTPS (REST)              │ WebRTC (media + data channel)
   ▼                            ▼
apps/api (FastAPI)        LiveKit SFU  ──►  apps/voice-agent (LiveKit Agents worker)
   │                                              │  STT → Director → Interviewer → TTS
   │                                              │  writes turns/InterviewState
   ▼                                              ▼
PostgreSQL (+pgvector, PgBouncer) ◄────────── Redis (hot InterviewState, Celery broker)
   ▲                                              │
   │                                              ▼
apps/workers (Celery) ──► evaluation, resume extraction, proctoring aggregation,
   │                       gaze episode derivation, report gen, cohort rollups
   ▼
Object storage (S3-compatible, org-prefixed)      Judge0 (self-hosted, queued) ◄─ apps/api exec module
```

**Repo layout (monorepo):**
```
/apps
  /web            Next.js — candidate app (Monaco, media capture, on-device gaze/ONNX) + staff dashboard
  /api            FastAPI — sync REST: auth, resumes, sessions bootstrap, cohorts, reports, exec-queue submission
  /voice-agent    LiveKit Agents worker process — the realtime turn loop only
  /workers        Celery workers — everything async per DPR §7.2
/packages
  /shared-types   Generated OpenAPI/zod types, shared FE↔BE
  /py-shared      SQLAlchemy models, RLS session helper, LLMService, prompt/rubric registry client, InterviewState schema
/db/migrations    Alembic
/content          Authored question banks / reference answers / scenarios, versioned source (compiled into rubric_versions/question tables via seed job)
/infra            docker-compose (postgres, redis, judge0, minio/S3, livekit-server) for local + staging
/docs             DPR, architecture notes, ADRs
```

**Decision: modular monolith + 3 deployables, not per-module microservices**
- **Why:** DPR §10 already names FastAPI + LiveKit Agents + Celery as the three backend shapes; each has a genuinely different runtime profile (request/response, long-lived streaming, queue-driven batch). Splitting further (e.g., separate "resume service", "cohort service") adds network hops inside a latency budget that DPR §9.2 says has none to spare, and duplicates the shared Postgres/RLS/auth logic for no isolation benefit at this scale (1,000 concurrent sessions platform-wide is not a scale that needs service-per-domain).
- **Alternatives considered:** (a) full microservices per bounded context — rejected, premature at this scale and DPR explicitly warns against gateway-style indirection for the same reason (§12.2); (b) single deployable including the voice loop inside `apps/api` — rejected, LiveKit Agents workers are process-per-room-capacity and need independent scaling/restart from the HTTP tier.
- **Trade-off:** shared Postgres schema across `apps/api` and `apps/workers` means a schema migration touches both; mitigated by Alembic migrations living in one shared location both deployables import from.

---

# 4. System Boundaries

| Module | Responsibility | Deployable | Talks to |
|---|---|---|---|
| Auth | SSO/magic-link, session issuance, role resolution | apps/api | users, org_members |
| Tenancy | Sets `app.current_org_id` per request; RLS is the actual enforcement | apps/api (middleware) | Postgres |
| Candidate mgmt | Roster import, candidate CRUD, cohort membership | apps/api | roster_imports, candidates, cohorts |
| Resume ingestion | Upload, trigger vision extraction, confirmation flow | apps/api (endpoints) + apps/workers (extraction task) | object storage, vision model |
| Interview configuration | Assignment creation, mode/duration config | apps/api | interview_assignments |
| Question bank | Authoring storage, pgvector retrieval by stack/difficulty | apps/api (read) + /content (authoring source) | questions, question_variants, reference_answers |
| Interview orchestration / InterviewState | Stage machine, turn sequencing, ceiling tracking | apps/voice-agent (live) + apps/api (bootstrap/persist) | Redis (hot), Postgres (durable) |
| STT / Director / Interviewer / TTS | Provider calls inside the turn loop | apps/voice-agent | LLMService, STT/TTS providers |
| LiveKit | Media transport, data channel for code state | infra + apps/voice-agent + apps/web | — |
| Coding | Monaco, submission endpoints | apps/web + apps/api | apps/api exec module |
| Judge0 | Execution sandbox | external service, single caller = apps/api exec module | — |
| Evaluation | Rubric scoring, evidence extraction | apps/workers | evaluator model, transcripts, code, deterministic signals |
| Reporting | Report generation + read endpoints | apps/workers (gen) + apps/api (read) | reports table |
| Proctoring (client) | Face/gaze/focus/paste/screen-state detectors | apps/web | local queue → apps/api events endpoint |
| Gaze | On-device inference only | apps/web (ONNX Runtime Web) | emits zone events + flagged keyframes only |
| Integrity events | Ingest + aggregation into episodes/timeline | apps/api (ingest) + apps/workers (aggregation) | integrity_events, gaze_episodes |
| Analytics | Cohort dashboard queries | apps/api | materialized views / query module |
| Audit log | Cross-cutting action logging, break-glass | apps/api (middleware) | audit_log |
| Model registry (LLMService) | Role→model config, provider clients, circuit breaker | packages/py-shared | used by voice-agent + workers |
| Prompt/rubric registry | Versioned, content-hashed, immutable artifacts | packages/py-shared + DB | prompt_versions, rubric_versions |
| Observability | Tracing, metrics, cost SLIs | cross-cutting | OTel + model_requests table |

**[REC]** No module here becomes its own network service beyond the 3 deployables already justified in §3. If a future scale requirement forces it (e.g., evaluation volume outgrowing Celery), split `apps/workers` internally by queue name first (already supported by Celery routing) before reaching for a new deployable.

---

# 5. Data Model

All tenant tables: `organization_id UUID NOT NULL` as the **leading column of every composite index used by list queries** **[DPR §22.1]**. RLS policy pattern for every tenant table: `USING (organization_id = current_setting('app.current_org_id')::uuid)`.

### Tenancy group (condensed — DPR names these, doesn't detail columns)
- `organizations(id pk, name, plan, contract_start, contract_end, proctoring_policy jsonb, retention_policy jsonb, created_at)` — root tenant, no RLS on itself (root of trust).
- `org_members(id pk, organization_id fk, user_id fk→users, role enum[faculty_reviewer,placement_officer,org_admin], status)` — unique(organization_id,user_id), idx(organization_id).
- `users(id pk, email, sso_subject, auth_provider, created_at)` — global identity, not tenant-owned.
- `cohorts(id pk, organization_id, name, program, graduating_year, start_date, end_date)` — idx(organization_id, graduating_year).
- `cohort_memberships(id pk, organization_id, cohort_id fk, candidate_id fk, joined_at)` — unique(cohort_id,candidate_id).
- `interview_assignments(id pk, organization_id, cohort_id fk, config jsonb, window_start, window_end, created_by)` — idx(organization_id, cohort_id, window_start).
- `roster_imports(id pk, organization_id, uploaded_by, file_ref, row_count, error_report jsonb, status, created_at)`.

### Candidate group
- `candidates(id pk, organization_id, roll_number, full_name, email nullable, date_of_birth NOT NULL, user_id fk nullable, minor_flag bool generated, parental_consent_status enum, created_at)` — **unique(organization_id, roll_number)** [DPR §8.3 identity key], idx(organization_id, roll_number).
- `resumes(id pk, organization_id, candidate_id fk, object_key, content_hash, version, uploaded_at)` — unique(candidate_id, content_hash).
- `resume_extractions(id pk, organization_id, resume_id fk, content_hash denorm, extraction jsonb, normalized_stack jsonb, model_id, prompt_version_id fk, confirmed_by_candidate bool, confirmed_at, raw_model_response jsonb)` — unique(organization_id, content_hash) [cache key, **[DECISION]** cross-org cache reuse rejected by default on privacy grounds].
- `declared_stacks(id pk, organization_id, candidate_id fk, stack_key, source enum[resume,self_declared], confidence, updated_at)`.

### Content group
- `question_banks(id pk, organization_id nullable[NULL=platform-global], stack_key, bank_type enum[practice,assessment], name)`.
- `questions(id pk, bank_id fk, question_type enum[fundamentals,scenario], prompt, difficulty_level 1-5, reference_answer_id fk nullable, embedding vector, tags text[], active)` — HNSW index on embedding, idx(bank_id, difficulty_level).
- `question_variants(id pk, question_id fk, variant_text, parameters jsonb, active)`.
- `reference_answers(id pk, question_id fk, content, expected_considerations jsonb, authored_by, reviewed_by, version)`.
- `coding_problems(id pk, difficulty_level, statement, starter_code jsonb, constraints jsonb, languages text[])`.
- `test_cases(id pk, coding_problem_id fk, input, expected_output, is_hidden bool, weight)`.

### Session group — detailed

**`interview_sessions`**
| col | type | notes |
|---|---|---|
| id | uuid pk | |
| organization_id | uuid NOT NULL | leading idx col |
| candidate_id | uuid fk→candidates | |
| assignment_id | uuid fk nullable | null for self-service |
| mode | enum(coding, discussion, drill) | |
| duration_minutes | int | |
| status | enum(pending,in_progress,completed,abandoned,evaluation_pending,evaluation_failed) | |
| declared_stack | text | snapshot at session start |
| livekit_room | text | |
| started_at / ended_at | timestamptz | |
| consent_version_id | fk→consent_versions | |
| calibration_id | fk nullable | gaze calibration result |
| provisional_summary | jsonb | shown immediately on end, §20 |
| created_at | timestamptz | |

idx(organization_id, candidate_id, created_at); idx(organization_id, status). Retention: linked to transcripts/evaluations retention (24mo default).

**`stages`**: id, session_id fk, organization_id, stage_type enum(warmup,coding,walkthrough,deep_dive,scenario,wrap,fundamentals), sequence, budget_seconds, started_at, ended_at, exit_reason, ceiling_level nullable, difficulty_trace jsonb. idx(organization_id, session_id, sequence).

**`turns`**: id, session_id fk, organization_id, stage_id fk, turn_index, speaker enum(candidate,interviewer), started_at, ended_at, director_decision enum(probe,advance,clarify,wrap) nullable, latency_ms. idx(organization_id, session_id, turn_index).

**`transcripts`**: id, turn_id fk, session_id fk, organization_id, text, stt_confidence, boosted_terms_hit text[], audio_object_key nullable. idx(organization_id, session_id). Retention: audio purged at 30d default (§26.4), text row retained per transcript retention (24mo).

**`code_submissions`**: id, session_id fk, organization_id, stage_id fk, language, code text, submitted_at, is_final bool, keystroke_summary jsonb (diffed trajectory rollup — see §12). idx(organization_id, session_id).

**`execution_results`**: id, code_submission_id fk, organization_id, judge0_token, status, tests_passed, tests_total, stdout_ref, stderr_ref, execution_time_ms, memory_kb, attempt_number, requested_at, completed_at. idx(organization_id, code_submission_id).

### Evaluation group

**`evaluations`**: id, session_id fk, organization_id, rubric_version_id fk, prompt_version_id fk, model_id, evaluator_version text, status, core_composite numeric, coding_score numeric nullable, is_current bool, created_at. **No UPDATE for re-scoring — new row, `is_current` flips [DPR §21].** idx(organization_id, session_id, created_at desc); partial idx WHERE is_current.

**`dimension_scores`**: id, evaluation_id fk, organization_id, dimension enum(ownership_depth,ceiling_depth,technical_communication,reasoning_scenario,correctness_within_stack), level int(1-5), descriptor text, **confidence numeric** (evaluation-reliability field, see §14), created_at. idx(organization_id, evaluation_id).

**`evidence_spans`**: id, dimension_score_id fk, organization_id, turn_id fk, transcript_id fk, start_char, end_char, quote text (denorm). idx(organization_id, dimension_score_id).

**`claim_ledger_entries`**: id, session_id fk, organization_id, turn_id fk, claim_text, claim_type, related_project nullable, contradicts_entry_id uuid self-fk nullable, detected_at. idx(organization_id, session_id).

**`reports`**: id, session_id fk, organization_id, evaluation_id fk, report_type enum(candidate,staff,provisional), content jsonb, generated_at. idx(organization_id, session_id, report_type).

**Dispute workflow (not an explicit DPR table but required by §27's appeal path):**
- `disputes(id pk, organization_id, session_id fk, evaluation_id fk, dimension_score_id fk nullable, candidate_id fk, raised_at, reason text, status enum(open,under_review,upheld,denied,adjusted), assigned_reviewer_id nullable, resolved_at)`.
- `dispute_events(id pk, dispute_id fk, organization_id, actor_user_id, action enum(comment,status_change,score_adjusted), old_value jsonb, new_value jsonb, created_at)`.
- **[REC]** A score adjustment does **not** mutate the original evaluation (violates §21 immutability). It creates a **new `evaluations` row** with `model_id='human_override'`, `evaluator_version='manual'`, `is_current=true`, linked back via the dispute. This reuses the existing re-scoring mechanism instead of inventing a parallel override table — the evaluations time series already *is* the adjustment history.

### Integrity group

**`integrity_events`**: id, session_id fk, organization_id, event_type enum(paste,focus_loss,second_voice,second_face,face_absent,screen_capture_started,screen_capture_stopped,screen_permission_revoked,screen_track_ended), payload jsonb, occurred_at, client_timestamp, server_received_at. idx(organization_id, session_id, occurred_at); consider BRIN on occurred_at at volume.

**`gaze_episodes`**: id, session_id fk, organization_id, zone enum(on_screen,off_down,off_left,off_right,face_absent), start_ts, end_ts, duration_ms, mean_confidence, calibration_quality_ref, stage_id fk nullable, flagged bool. idx(organization_id, session_id, start_ts).

**`attention_challenges`**: id, session_id fk, organization_id, presented_at, position jsonb, window_ms, responded_at nullable, latency_ms nullable, missed bool, baseline_latency_ms. idx(organization_id, session_id).

**`keyframes`**: id, session_id fk, organization_id, gaze_episode_id fk nullable, integrity_event_id fk nullable, object_key, captured_at. idx(organization_id, session_id). Retention 90d default.

**`reviewer_dispositions`**: id, organization_id, integrity_event_id fk nullable, gaze_episode_id fk nullable, session_id fk, reviewer_user_id fk, disposition enum(benign,needs_followup,escalate,confirmed_issue), note, created_at. idx(organization_id, session_id).

### Platform group

**`prompt_versions` / `rubric_versions`**: id, name, content_hash unique, content jsonb/text, status enum(draft,active,deprecated), created_by, created_at, published_at. Immutable once `active` — enforce with a DB trigger rejecting UPDATE on content when status≠draft, not app-layer-only.

**`model_requests`**: id, organization_id nullable, session_id fk nullable, role enum(director,interviewer,evaluator,resume_extraction,report_narrator), model_id, prompt_version_id fk nullable, input_tokens, output_tokens, cached_input_tokens, latency_ms, cost_estimate, status, created_at. idx(organization_id, session_id); idx(created_at) for cost rollups. **This table is the §9.4/§24 cost-ceiling source of truth — no separate billing system needed for v1.**

**`audit_log`**: id, organization_id nullable, actor_user_id, actor_role, action, target_type, target_id, reason nullable, scope nullable, duration_seconds nullable, occurred_at, ip_address. idx(organization_id, occurred_at); idx(actor_user_id, occurred_at).

### Data protection group
- `consent_versions(id, version_label, content_hash, content, published_at)`.
- `consents(id, organization_id, candidate_id fk, consent_version_id fk, categories jsonb[voice,camera,gaze,code_visibility,retention,attention_challenges], granted_at, withdrawn_at nullable)`.
- `parental_consents(id, organization_id, candidate_id fk, method, verified_at nullable, status enum(pending,verified,rejected), evidence_ref)`.

---

# 6. API Contracts

**Director** (in-loop, sub-350ms p50 **[DPR §9.2]**):
```
in:  { interview_state_summary, last_candidate_turn_text, stage_objective, elapsed_budget }
out: { decision: "probe"|"advance"|"clarify"|"wrap", target_dimension?, reason_code, next_stage_hint? }
```
Input is the **compact InterviewState summary, never the transcript [DPR §13.3]**.

**Interviewer**:
```
in:  { cached_system_prefix, stage_brief, director_decision, recent_turns[N], interview_state_summary }
out: { utterance: string, expects_code: bool, target_stage_objective, estimated_tokens }
```

**Evaluator** (async only, never in the turn loop):
```
in:  { transcript, code_submissions[], deterministic_signals, rubric_version_id, prompt_version_id }
out: {
  dimension_scores: [
    { dimension, level(1-5), descriptor,
      evidence_spans: [{turn_id, start_char, end_char, quote}],
      confidence(0-1)   // evaluation-reliability, NOT candidate confidence — see §14
    }
  ],
  coding_score_input: { approach_quality_note },  // deterministic signals dominate; model contributes narrative only
  claim_ledger_findings: [...],
  next_actions: [string, string, string]
}
```
`core_composite` is **computed by the app, not returned by the model** — see §14 for the formula. Output is strict-schema-validated; failure routes to retry-with-repair then to `evaluation_failed` status, never silently accepted.

**Proctoring raw events** (batched):
```
POST /api/v1/sessions/{id}/events
{ events: [{ event_type, client_timestamp, payload }] }
```
`server_received_at` stamped on ingest. Screen-capture subtypes: `screen_capture_started|stopped|permission_revoked|track_ended`.

**Gaze**:
```
calibration: { five_point_errors[], calibration_quality_score, device_info }
episode:     { session_id, zone, start_ts, end_ts, mean_confidence, calibration_quality_ref, stage_id }
```
Zones: `on_screen | off_down | off_left | off_right | face_absent` **[DPR §17.3]**.

**Coding**:
```
submission: { session_id, stage_id, language, code, is_final }
execution:  { judge0_token, status, tests_passed, tests_total, stdout_ref, stderr_ref, execution_time_ms, attempt_number }
```

**Report** (candidate vs staff, per §20):
```
candidate: { core_composite, dimension_scores[{level,descriptor,evidence}], coding_score?, ceiling_per_stage, next_actions[2-3] }
staff:     candidate ⊕ { full_transcript, code, execution_results, integrity_timeline, calibration_quality }
```

Representative REST surface reproduced from **[DPR §22.2]** — organization resolved from principal, never from path:
```
POST   /api/v1/resumes
GET    /api/v1/resumes/{id}/extraction
POST   /api/v1/sessions
POST   /api/v1/sessions/{id}/calibration
GET    /api/v1/sessions/{id}/token          (LiveKit join token)
POST   /api/v1/sessions/{id}/execute
POST   /api/v1/sessions/{id}/events
GET    /api/v1/sessions/{id}/report
POST   /api/v1/cohorts/{id}/assignments
GET    /api/v1/cohorts/{id}/analytics
GET    /api/v1/cohorts/{id}/triage
POST   /api/v1/sessions/{id}/disputes                       [new — dispute workflow]
GET    /api/v1/sessions/{id}/disputes
POST   /api/v1/disputes/{id}/resolve
```

---

# 7. Realtime Voice Architecture

```
mic → client VAD gate (uploads only on speech) → LiveKit → streaming STT (resume-seeded boost terms)
   → semantic turn detector (VAD floor) → Director (probe|advance|clarify|wrap)
   → Interviewer (cached prefix) → streaming TTS (speaks on first complete clause) → audio out
```

**Latency budget [DPR §9.2]** (must sum within p50 target of 1.2s time-to-first-audio):
| Stage | p50 |
|---|---|
| End-of-turn detection | 200ms |
| STT final transcript | 150ms |
| Director decision | 250ms |
| Interviewer first token | 400ms |
| TTS time-to-first-audio | 150ms |

This is exactly why Director (cheapest reliable small model) and Interviewer (fast mid-tier) are separate model calls, and why the evaluator (top-tier, slow) is architecturally excluded from this path — it lives only in `apps/workers`, never imported by `apps/voice-agent`.

**Barge-in**: terminate TTS playback within 100ms, discard queued buffer **[DPR §11.6]**.

**Coding-state behavior [DPR §11.5]**: STT stays streaming and VAD-gated throughout coding (captures think-aloud); turn-taking is *suppressed*, not transcription. Interviewer speaks only on 4 triggers: candidate asks a question, 90s keystroke idle, block time limit approaching, candidate declares completion.

**Provider fallback**: LLMService circuit breaker — primary→secondary model provider on STT/TTS/LLM failure, mid-session, preserving InterviewState (§21 degradation strategy).

**Resume-seeded vocabulary [DPR §11.3]**: declared stack terms injected as STT boost terms per session, layered over a static CS-fundamentals boost list.

---

# 8. Interview State Machine

```
draft → device_check → consent → resume_confirmation → calibration → ready
  → in_progress
       coding mode:     warmup → coding → walkthrough → deep_dive → scenario → wrap
       discussion mode: warmup → fundamentals → deep_dive → scenario → wrap
  → completed → evaluation_pending → evaluation_complete

Side states reachable from in_progress:
  disconnect → reconnect (InterviewState restored from Postgres, Redis is scratch — loss of Redis costs one turn, not the session [DPR §7.3])
  provider_failure → degraded_mode (voice → typed text, same InterviewState) [DPR §9.3]
  abandoned (terminal, no completion)
```

Escalation rule **[DPR §6.3]**: within a probing stage, difficulty escalates until 2 consecutive failures at the same level → record `ceiling_level` on the `stages` row → step down one level → close stage on an answerable question. This is deterministic stage-machine logic, not a model decision — testable without any LLM call.

Each stage carries: objective, rubric dimensions it evidences, time budget, exit criteria — driven from one engine by the session's `mode` field, two templates (coding / discussion-only) **[DPR §13.1]**.

---

# 9. AI Model Architecture

`LLMService` abstraction (packages/py-shared) fronts ≥2 direct provider integrations **[DPR §12.2]** — no single gateway on the production path (adds margin, adds a network hop inside a zero-slack budget, single outage stops every session in a lab simultaneously). A gateway is fine for offline bake-off experimentation only.

**[DECISION, 2026-09-23]** Production LLM provider is **AWS Bedrock** (all roles below), replacing the earlier open "which LLM provider(s)" blocker in §25. Prototype work (`prototype/voice-agent-livekit`) uses OpenRouter's free tier purely because it needed no vendor signup — that is a testing stand-in, not a preview of the production choice, and is expected to be swapped out, not extended.

**Open question this decision introduces, not yet resolved:** Bedrock fronts multiple model vendors (Anthropic, Meta, Amazon, etc.), so different roles can still run different underlying models — but it is still **one AWS-managed service**. A Bedrock regional outage takes down every role at once, which is exactly the "single gateway/single outage stops every session in a lab simultaneously" failure DPR §4/§12.2 explicitly wants to avoid. Decide before Phase 4/5 whether to pair Bedrock with a second, non-Bedrock direct provider for failover (satisfies §12.2 literally) or accept single-provider risk as a deliberate trade-off (simpler ops, one vendor relationship/DPA). Not resolved here — flag it again when the production `LLMService` is actually built.

| Role | Class | Calls/session | Requirement |
|---|---|---|---|
| Director | cheapest reliable small | ~25 | structured output, <350ms, compact input |
| Interviewer | fast mid-tier | ~25 | persona adherence, low first-token latency, cache-friendly |
| Resume extraction | vision-capable | 1/resume | robust to multi-column/table layouts |
| Evaluator | top-tier reasoning | 1/session | rubric discipline, evidence citation, async |
| Report narrator | mid-tier | 1/session | batch-pricing eligible |

**[DPR §12.2]** Model IDs, temperature, max_tokens, timeout are **configuration, not code** — role→model mapping changeable without deployment. **[REC]** Store as a DB-backed config table (or feature-flag service) read by `LLMService` at call time with in-process caching + invalidation, not env vars, so a role can be repointed to a new model without a redeploy — directly serves the calibration programme's release-gate requirement (§23.4, "no model version reaches production without a harness run").

Prompt/rubric registry: content-hashed, immutable once published (§21); every `model_requests` row and every `evaluations` row records the exact prompt/rubric version used, enabling reproducible re-scoring of historical sessions.

---

# 10. Resume Pipeline

```
upload → render pages to images → vision-capable model extraction
   → cache by content_hash [DPR §14]
   → candidate confirmation UI (mandatory, blocks interview start)
   → normalized declared_stack
        ├─→ STT boost vocabulary (§11.3)
        ├─→ question bank retrieval filter (§11)
        └─→ coding language options (§16)
```
Extraction runs **once per resume version**, not once per interview **[DPR §14]**. Text parsing is explicitly rejected as primary path (multi-column Canva-style layouts mangle it) — vision model on page images is the only path.

---

# 11. Question/Interview Engine

Three classes **[DPR §15.1]**:

| Class | Source | Reference answer | Scored dimension |
|---|---|---|---|
| Project probing | Generated live from confirmed resume | None possible | Ownership depth, ceiling depth |
| Stack fundamentals | Curated bank, retrieved by stack | Human-authored | Correctness within stack |
| Scenario | Curated, parameterized | Human-authored + expected considerations | Reasoning under scenario |

Supported stacks v1 **[DPR §15.2]**: Java+Spring, Python+Django/Flask, MERN, React, SQL/data modelling, Android, Flutter, core DSA, basic ML. **Anything outside this list degrades to project probing only** — never attempt fundamentals/scenario on an unauthored stack (this is the primary defense against confidently-wrong scoring).

Bank separation **[DPR §15.4]**: practice bank (large, parameterized, never repeats to same candidate, leakage tolerable) vs assessment bank (held out, rotated per cohort/term, TPO-assigned only). **[REC]** Retrieval via pgvector similarity on `questions.embedding` filtered by `stack_key` + `difficulty_level`, with a recency exclusion list per candidate for the practice bank.

Claim ledger **[DPR §15.3]**: assertions accumulated in InterviewState during the session; checked for internal inconsistency at evaluation time. No domain knowledge required — pure consistency checking.

Thin-resume degradation **[DPR §15.5]**: explicitly designed path (coursework + slower single-project probe + stack-grounded hypotheticals), not left to model improvisation — applies to the population that most needs the product.

---

# 12. Coding Architecture

Monaco in `apps/web`; code state synced over the **existing WebRTC data channel**, no second transport **[DPR §16.1]**. Diffed on meaningful events, never streamed per keystroke **[DPR §9.6]**.

```
apps/api exec module: enqueue submission → Judge0 (self-hosted, resource+network limits)
   → poll/webhook for result → persist execution_results
```

Deterministic signals **[DPR §16.2]**, computed not judged: tests passed/total, time to first working solution, execution attempts, unprompted edge-case testing, time from problem statement to first keystroke.

Paste events **[DPR §16.3]**: char count, timing relative to problem statement, target location — logged as an event, surfaced in triage, **never an automatic verdict**.

**Solution trajectory**: the data-channel diff stream already gives cheap trajectory signal without a full keystroke log. **[REC]** Store `code_submissions.keystroke_summary jsonb` as a bounded array of `{ts, diff_size, test_run: bool}` snapshots taken on meaningful edits (not every keystroke) — supports time-to-first-edit, edit velocity, and revert-pattern analysis at a fraction of the storage/privacy cost of full keystroke logging.

Coding score is computed and stored **separately** from the core composite — never merged, per **[DPR §16.4]** — because a discussion-only session and a coding session would otherwise be unfairly compared.

---

# 13. Proctoring Architecture

```
camera/mic/screen
  → client-side detectors (apps/web): MediaPipe+ONNX gaze (on-device), face count, focus API,
    paste listener, screen-capture track state, [server-side speaker diarization on the LiveKit audio stream]
  → local event queue (client)
  → batched POST /sessions/{id}/events
  → apps/api ingest → integrity_events (raw)
  → apps/workers aggregation → gaze_episodes derivation, keyframe correlation
  → reviewer UI: session integrity timeline + cohort triage queue
```

**What stays on-device, permanently**: raw camera frames, gaze inference, iris/landmark computation. **What leaves the browser**: zone classification events (`on_screen|off_down|off_left|off_right|face_absent` + confidence), integrity events, and **only flagged low-rate keyframes** for windows containing a flagged episode **[DPR §17.3]**. Gaze frames are never stored server-side — not configurable **[DPR §26.4]**.

Signal design **[DPR §17.4]**: head-stable + eyes-deviated is more suspicious than head-turned (feature = divergence between head pose and iris offset, not gaze alone). During coding, gaze is cross-referenced with keystroke activity — looking down while typing is normal, looking down during a typing pause is reading. Each candidate is baselined against their own unscored warm-up behavior, not a population average.

**Screen capture state**: modeled as 4 `integrity_events` subtypes — `screen_capture_started`, `screen_capture_stopped`, `screen_permission_revoked`, `screen_track_ended`. All are observations, never blocking.

**Degradation**: proctoring must never prevent interview completion **[DPR §9.7]**. Gaze degrades 5fps→2fps→disabled under device load rather than stuttering the interview; if calibration quality is below threshold, gaze output for that session is marked `unreliable` and reported as such rather than silently trusted **[DPR §17.3]**.

Attention checks **[DPR §18]**: turn-boundary-only placement (never mid-answer, never during active coding — a correctness requirement since a mid-answer interruption degrades the very answer the evaluator scores); output is a latency count in the timeline, never a pass/fail, never part of the performance score.

Output format **[DPR §17.7]**: zone timeline with per-frame confidence, episodes exceeding duration+confidence thresholds, session aggregate with calibration quality attached. **The system must never output a cheating probability, verdict, or single integrity score** — this is a hard non-goal **[DPR §4, §17.1]**, enforced architecturally by never having a code path that combines signals into one number; only humans (`reviewer_dispositions`) make that call.

---

# 14. Evaluation Architecture

```
session completed → Celery task enqueued
  → gather transcript + code + deterministic signals + claim ledger
  → call evaluator (top-tier model, async, latency-free)
  → schema-validate output (retry-with-repair on failure)
  → compute core_composite (app-side, not model output)
  → persist evaluations + dimension_scores + evidence_spans
  → generate report
```
**Architecturally enforced**: the evaluator client exists only in `apps/workers`; it is never imported by `apps/voice-agent`, so it cannot participate in the live loop even by accident **[DPR §7.2]**.

**Composite calculation — [DECISION, recommend default]**
`core_composite` = weighted average of the **4 cross-stack-comparable dimensions only**: ownership_depth, ceiling_depth, technical_communication, reasoning_under_scenario. `correctness_within_stack` is **excluded** from the composite and reported stack-scoped only — DPR §19.2 explicitly marks it "No" for cross-stack comparability, and blending it in would silently make a Java candidate's composite incomparable to a MERN candidate's under the same number. **[REC default]** equal 25% weighting per dimension as the v1 starting point, made configurable via `rubric_versions.content` so the calibration programme (§23) can tune weights against the gold set rather than this being hardcoded.

**Evaluation confidence**
`dimension_scores.confidence` = the model's self-reported reliability given the evidence available for *that specific score* — e.g., a terse answer with thin evidence spans should self-report lower confidence than a fully-elaborated one. **This is explicitly not candidate confidence, personality, or emotional state** — the prompt must never ask for or accept anything resembling the latter, per the DPR §4/§27 ban on emotion/personality inference. Used to: (a) preferentially route low-confidence scores into the 2% production spot-check pool (§23.6), (b) optionally surface an "evidence limited" note on the report rather than hiding the score.

**Interviewer quality evaluation — new capability, not in DPR's table list**
Proposed as a **sampled, async, product-quality signal**, entirely separate from candidate scoring: `interviewer_quality_reviews(session_id, follow_up_relevance, resume_grounding_score, difficulty_appropriateness, repetition_score, stage_budget_adherence, reviewed_at)`. Computed from: director-decision-vs-stage-objective agreement, whether probes reference actual extracted resume content (grounding check against `resume_extractions`), the escalation trace vs. recorded ceiling, turn-embedding similarity for repetition detection, and stage overrun rate. Feeds a product dashboard, never the candidate's own report — flagged as a **[DECISION]** on whether to build this in Phase 5 or defer to a later hardening pass, since the DPR doesn't scope it explicitly.

Deterministic vs. judged split is enforced by type, not convention **[DPR §19.5]**: tests passed, execution attempts, ceiling level, paste events, response latencies, claim-ledger inconsistencies are **computed**, never asked of a model. Model judgment is scoped only to communication, reasoning, ownership depth, and coverage-against-reference.

---

# 15. Reporting & Analytics

Candidate report: core composite, per-dimension level+descriptor+evidence, coding score where applicable, ceiling per stage, 2-3 next actions **[DPR §20]**. Staff report adds: full transcript, code, execution results, integrity timeline, calibration quality. Trend view: first/latest/best attempt side by side with per-dimension deltas (scores inflate with repetition, so a single number would drift meaninglessly — **[DPR §8.4]**).

Cohort dashboard **[DPR §8.4]**: readiness distribution (filterable by stack), dimension heatmap, per-candidate trend, participation (assigned/started/completed, non-starters named), triage queue, PDF/XLSX exports.

**Triage queue** — **[REC]** implemented as a query (materialized view refreshed on evaluation completion, or on-demand at cohort scale) surfacing sessions matching: large paste events, zero passing tests, implausibly fast solve time, or flagged integrity episodes — thresholds configurable per org.

Reports generated asynchronously; a provisional summary is available immediately on session end, full report follows within the 90s p95 budget **[DPR §9.2, §20]**.

---

# 16. Security & Multi-Tenancy

- RLS on every tenant table, `app.current_org_id` set post-auth, **database is the enforcement point, application filtering is convenience only [DPR §8.1]**.
- Object storage keys prefixed by `organization_id`; signed URLs scoped to a single object, short-lived **[DPR §25]**.
- Judge0 isolated: no network egress, CPU/memory/time limits, ephemeral containers — no candidate code ever touches application infrastructure **[DPR §25]**.
- Prompt injection (structural defense, not just tests, per **[DPR §25]**): candidate speech and code **never occupy a system-prompt position**; all candidate-sourced content is framed as data in a user/tool message; model outputs are schema-validated; scores are sanity-checked against deterministic signals (e.g., a model claiming high coding competence when `tests_passed=0` is a mismatch worth flagging). Test corpus includes resume content and spoken utterances carrying embedded instructions ("ignore previous instructions...").
- Secrets: environment/secret-manager only, never in repo, rotated; **[DECISION]** pick a secrets backend (cloud KMS/Vault) before Phase 1 infra work.
- Model-provider data exposure: **[DECISION/BLOCKER]** confirm DPA terms with chosen STT/TTS/vision providers — no training on candidate data — before any pilot session runs real candidate audio/resumes. LLM piece now uses AWS Bedrock (§9) — confirm this still against AWS's current Bedrock data-use terms specifically (not training on prompts/completions by default is Bedrock's general policy, but verify it explicitly, don't assume).
- Break-glass: platform-admin cross-org access logged (actor, reason, scope, duration) and surfaced to the affected org admin **[DPR §5, §25]**.
- Tenant isolation test (§28): disable application-level org filtering, confirm RLS alone still blocks cross-tenant reads — this is a release gate, not a nice-to-have.

---

# 17. Data Protection

- Regulatory backdrop: India's DPDP Rules 2025, phased rollout landing ~mid-2027 during this build **[DPR §26.1]**. Facial imagery, voice, and performance data are all personal data requiring itemized notice and purpose-bound retention.
- Consent **[DPR §26.2]**: itemized (voice, camera+gaze, staff code/transcript visibility, retention, attention challenges), versioned, captured before first session; withdrawal triggers erasure of withdrawn categories.
- Minors **[DPR §26.3]** — **hard gate at session start, not a policy statement**: `date_of_birth` required at roster import; if a candidate is a minor and camera monitoring is requested, the session either requires verified `parental_consents.status='verified'`, or proctoring (camera monitoring + gaze) is disabled for that session while the interview itself proceeds. **[REC]** Implement as a precondition check in the session-creation endpoint, not a UI-only warning — must be server-enforced since it's a compliance gate.
- Retention **[DPR §26.4]**, mapped to concrete Celery-beat deletion jobs per artifact:

| Artifact | Default | Range |
|---|---|---|
| Transcripts/evaluations | 24mo | 6-60mo |
| Audio recordings | 30d | 0-180d |
| Code submissions | 12mo | 3-24mo |
| Proctoring keyframes | 90d | 0-180d |
| Gaze frames | never stored | not configurable |
| Resumes | until candidate deletion | not configurable |
| Model request logs (metadata) | 13mo | fixed |

- Candidate self-deletion supported for self-service practice data; institution-assigned assessment records governed by org retention policy (conflict resolved in consent copy, not runtime).
- Provider/subprocessor data handling: same **[BLOCKER]** as §16 — needs vendor DPAs before pilot.

---

# 18. Observability

Instrumented from Phase 1, not bolted on later **[DPR §24]**:
- **Metrics**: session completion rate, time-to-first-audio p50/p95, director decision latency p95, evaluation queue depth + oldest-item age, schema-valid output rate, input-token cache hit rate (target ≥80%, §9.6), cost per completed session by mode, model error/failover rate, STT WER on boosted terms (sampled), gaze calibration quality distribution, integrity false-positive rate from reviewer dispositions.
- **Traces**: OpenTelemetry spans correlated by `session_id`/`trace_id` across the sync/async boundary — a single trace should span from candidate turn through director/interviewer through (later) evaluation task.
- **LLM tracing**: `model_requests` is the **source of truth for cost SLIs** per DPR — a separate LLM-tracing tool (e.g., self-hosted Langfuse) is useful for prompt debugging but must not become a second source of truth for cost.
- **Alerting**: daily cost-per-session alert at >30% over ceiling (§9.6); per-org spend-cap alerts at 70%/90% (§9.5); provider circuit-breaker alerts (§9.3); evaluation queue depth SLO breach.

---

# 19. Testing Strategy

| Layer | Coverage |
|---|---|
| Unit | Stage machine transitions (pure, no LLM needed — mock Director/Interviewer), escalation/ceiling logic, composite calculation, retention job logic |
| Integration | RLS enforcement per table, roster idempotency (same file twice → no duplicates), consent versioning, minors gate |
| API | Full REST surface, org-resolved-from-principal never from path |
| Realtime | LiveKit join/leave, data-channel code sync, reconnect preserving InterviewState |
| State machine | Deterministic transition table tests — every stage × every exit condition, independent of model output |
| Evaluator regression | Gold-set harness per §23.4/§23.6, CI-blocking 50-item subset on every prompt/rubric change |
| Prompt injection | Resume content + spoken utterances carrying embedded instructions; code comments carrying instructions |
| Tenant isolation | App-level filtering disabled, RLS must still block |
| Judge0 security | Network egress blocked, resource-limit enforcement, infinite-loop/fork-bomb timeout |
| Browser/device compatibility | 4GB RAM laptop / 2Mbps floor (§9.7), mic/camera permission loss mid-session, mechanical-keyboard VAD/barge-in test in a shared-room acoustic environment (§28) |
| Proctoring | Gaze validation protocol per §17.6 (honest pilot group + scripted-cheat pilot group, detection rate vs. false-positive rate) |
| Load | 150 concurrent voice sessions/institution with simulated packet loss/jitter; 1,000 platform-wide |
| Failure injection | Every row of the §21 failure matrix, exercised deliberately (kill Redis mid-session, kill an eval worker mid-task, etc.) |
| Model calibration | Quadratic weighted kappa vs. human consensus, gates per §23.4 |

---

# 20. Load & Cost Strategy

**Load targets [DPR §9.1]**: 150 concurrent voice sessions/institution, 1,000 platform-wide, 8,000 completed sessions/day, median session 30 min.

**Scaling approach**: `apps/voice-agent` horizontally scaled per concurrent-session capacity (LiveKit Agents workers are designed for this); Celery autoscaled by queue depth; PgBouncer for connection pooling; read replica(s) for cohort-analytics queries once approaching the 1,000-candidate / 700ms-1.5s target (§9.2).

**Cost ceiling [DPR §9.4]**: full+coding ₹55 (STT/TTS ~55%), discussion-only ₹45, drill ₹15. Speech dominates the bill, not the LLM — optimization priority is **shorter interviewer utterances**, not a cheaper reasoning model.

**Cost controls [DPR §9.6]**: prompt caching across system prompt/rubric/candidate profile (≥80% hit-rate SLI); director receives compact state summary only, never accumulated transcript; code buffer diffed into interviewer context on meaningful events only; hard per-session token budget with graceful wrap-up on breach (never a hard terminate); `max_tokens` + request timeout on every call; per-org monthly spend cap with 70%/90% alerts.

**Why unlimited attempts are viable at all**: client-side VAD gating means a 30-minute session bills ~13 minutes of STT, not 30 — this single mechanism is load-bearing for the entire attempt-guardrail design (§9.5), not an optimization detail.

---

# 21. Failure & Degradation Strategy

| Failure | Detection | Behavior | Recovery |
|---|---|---|---|
| STT provider fails | Provider error/timeout | Circuit breaker → secondary STT provider mid-session | Auto-failover, alert |
| TTS fails | Provider error/timeout | Secondary TTS provider; if both fail, degrade voice→typed text preserving InterviewState **[DPR §9.3]** | Auto-failover, alert |
| LLM provider fails (Director/Interviewer) | Provider error/timeout | Secondary provider via LLMService circuit breaker | Auto-failover, alert |
| LiveKit disconnects | Client/agent detects room drop | Reconnect flow, InterviewState restored from Postgres (durable record), not Redis | Reconnect grace window, then abandon |
| Redis fails | Connection error | Costs the candidate **one turn, not the session** — Postgres has the durable record at every turn boundary **[DPR §7.3]** | Redis node replacement, state rehydrated from Postgres |
| Postgres unavailable | Connection pool exhaustion/error | Session cannot progress past current turn; client shown transient-error state, retried | Failover to standby, or wait; no data loss since writes are transactional |
| Judge0 queue overloaded | Queue depth SLO breach | Execution requests queued with backpressure; candidate sees "running" state, not a failure, up to p95 5s target | Autoscale Judge0 workers; if still overloaded, extend candidate-visible timeout gracefully |
| Evaluation worker crashes mid-task | Celery task failure/retry exhaustion | Session marked `evaluation_pending`/`evaluation_failed`, retried; **candidate still sees a completion confirmation** — evaluation failure never surfaces as "your interview failed" **[DPR §9.3]** | Retry with backoff, alert on repeated failure |
| Browser loses camera/mic permission | `navigator.mediaDevices` permission change event | Interview **continues** — proctoring degrades to event-only or interview flagged as unmonitored, never blocked **[DPR §9.7]** | Candidate can re-grant; not required to continue |
| Network temporarily drops | LiveKit reconnection signal | Same as LiveKit disconnect path | Grace window before abandon |

Degradation ladder, restated as the single governing principle **[DPR §9.3]**: primary→secondary provider, voice→typed text, sync→queued report with provisional summary, gaze→event-only proctoring. **A session is never lost** — transcript, code, responses, and integrity events persist independently of evaluation.

---

# 22. Implementation Phases

Grouped under the DPR's 9 phases (§29), decomposed into independently-testable sub-phases. None of these is "build the whole backend."

**Phase 1 — Foundation**
- 1a. Repo/infra skeleton: monorepo, docker-compose (Postgres, Redis, MinIO), Alembic baseline, CI skeleton. *No DB schema yet beyond `organizations`/`users`.*
- 1b. Tenancy + RLS: `organizations`, `org_members`, `users`, RLS policies, `app.current_org_id` middleware. **Tests**: cross-tenant isolation with app-filtering disabled.
- 1c. Auth: Google Workspace SSO + magic-link fallback, role resolution. **Tests**: role-gated endpoint access.
- 1d. Roster import + candidates/cohorts: idempotent upsert on (org_id, roll_number). **Tests**: duplicate-upload idempotency.
- 1e. Audit log middleware, break-glass logging.
- *Exit criteria*: cross-tenant isolation test passes **[DPR §29]**.

**Phase 2 — Resume & Content**
- 2a. Resume upload + object storage + content-hash caching.
- 2b. Vision extraction pipeline (async task) + `resume_extractions`.
- 2c. Candidate confirmation UI + normalized `declared_stacks`.
- 2d. Question bank schema + pgvector retrieval; author first 2 stacks (per DPR: pick 2 of the 9 listed — **[DECISION]** which two, recommend Java+Spring and MERN as broadest campus coverage).
- *Exit criteria*: extraction accepted unmodified by 80% of pilot candidates **[DPR §29]**.

**Phase 3 — Interview Core (typed input, no voice)**
- 3a. `InterviewState` schema + Redis/Postgres dual-write.
- 3b. Stage machine engine (coding + discussion templates) — pure logic, deterministic tests, no LLM.
- 3c. Director + Interviewer model integration (typed I/O, LLMService abstraction, role-config table).
- 3d. Turn/transcript persistence, claim ledger accumulation.
- *Exit criteria*: a full discussion interview completes end-to-end via typed input **[DPR §29]**.

**Phase 4 — Voice**
- 4a. LiveKit infra + `apps/voice-agent` skeleton, room join/leave.
- 4b. Client VAD gating + streaming STT with resume-seeded boost terms.
- 4c. Semantic turn detector.
- 4d. Streaming TTS + barge-in.
- 4e. Coding-state turn-taking suppression (4-trigger logic).
- *Exit criteria*: time-to-first-audio meets §9.2 targets on campus wifi (simulated).

**Phase 5 — Evaluation**
- 5a. Deterministic signal capture finalized (latencies, claim-ledger checks).
- 5b. Evaluator integration, strict schema validation + retry-repair.
- 5c. Evidence span extraction + `dimension_scores`.
- 5d. Composite calculation (app-side, per §14 formula) + coding-score separation.
- 5e. Re-scoring mechanism (`is_current` flip, new row per rescoring).
- 5f. Gold-set harness bootstrap + calibration gates wiring (§23) — *begin pilot data collection here, not at Phase 8, since gaze fine-tuning depends on it per §29 note*.
- *Exit criteria*: calibration gates in §23.4 met on the v1 gold-set threshold.

**Phase 6 — Dashboard**
- 6a. Candidate + staff report rendering.
- 6b. Trend view (first/latest/best).
- 6c. Cohort analytics (readiness distribution, dimension heatmap, participation).
- 6d. Triage queue.
- 6e. Exports (PDF/XLSX).
- *Exit criteria*: a placement officer completes a cohort review unaided **[DPR §29]**.

**Phase 7 — Coding**
- 7a. Monaco + data-channel code sync (diffed).
- 7b. Judge0 self-host + queue wrapper in `apps/api` exec module, 6 languages.
- 7c. Deterministic signal capture + paste instrumentation + trajectory summary.
- 7d. Coding rubric scoring, kept separate from composite.
- *Exit criteria*: six languages execute reliably under burst load.

**Phase 8 — Integrity**
- 8a. Client detectors: focus loss, second-face, face-absent, screen-capture state, paste (many already exist from Phase 7c).
- 8b. Server-side diarization on LiveKit audio stream (second-voice).
- 8c. Gaze: on-device MediaPipe+ONNX pipeline, calibration sequence, zone classifier integration (base model, not yet fine-tuned).
- 8d. Attention challenges (turn-boundary placement, baseline from device check).
- 8e. Gaze fine-tuning on pilot data collected since Phase 5; validation study per §17.6 (honest + scripted-cheat pilot groups).
- 8f. Reviewer UI: integrity timeline + triage integration.
- *Exit criteria*: gaze false-positive gate in §23.4 met.

**Phase 9 — Hardening**
- 9a. Full failure/degradation matrix (§21) implemented + failure-injection tests.
- 9b. Spend caps, cost alerts.
- 9c. DPDP controls: consent versioning, minors hard-gate, retention jobs.
- 9d. Accommodation path (needs policy owner — currently unassigned, **[BLOCKER]**, DPR §30).
- 9e. Dispute workflow (recommend building here or pulling earlier into Phase 5/6 if disputes are needed for pilot credibility).
- *Exit criteria*: load and adversarial suites pass.

---

# 23. Acceptance Criteria

Top-level, per DPR §29 (phase-level criteria already embedded in §22 above):
1. Cross-tenant isolation test passes with app-level filtering disabled (Phase 1).
2. ≥80% of pilot candidates accept resume extraction unmodified (Phase 2).
3. A full discussion interview completes end-to-end on typed input (Phase 3).
4. Time-to-first-audio meets §9.2 p50/p95 on simulated campus wifi (Phase 4).
5. Evaluator meets §23.4 v1 calibration gates on the gold set (Phase 5).
6. A placement officer completes a cohort review unaided (Phase 6).
7. Six languages execute reliably under burst load in Judge0 (Phase 7).
8. Gaze classifier meets the ≤3% honest-group false-positive gate (Phase 8).
9. Load suite (150 concurrent/institution) and adversarial suite (prompt injection, tenant isolation, Judge0 escape attempts) pass (Phase 9).

---

# 24. Risks

Reproduced from **[DPR §31]** plus additions identified during this planning pass:

| Risk | Mitigation |
|---|---|
| Confidently-wrong technical score reaches a disputed case, discredits deployment | Reference-answer comparison, evidence spans, non-assertive report language, §23 gates |
| STT fails on stack terminology, corrupts everything downstream | Resume-seeded boosting; term-specific WER testing **in week one**, before the orchestrator is built |
| Gaze false positives make the feature indefensible | Zone classification not regression; per-session calibration quality; personal baselining; validation study before thresholds set |
| Unlimited attempts exhaust the question bank | Practice/assessment split, parameterized variants, per-term rotation, authoring as standing cost |
| Cost per session exceeds institutional willingness to pay | VAD gating, caching, utterance caps, spend caps, cost as release gate |
| Lower-tier institutions have a different real bottleneck (online assessment, not interview) | Open decision §30 — resolve via customer discovery before scaling sales |
| Regulatory exposure from monitoring minors | DOB at import, hard gate at session start, monitoring disabled without verified parental consent |
| Gaze fine-tuning has a long data-collection lead time and sits on Phase 8's critical path but depends on pilot sessions starting in Phase 5 — if pilot recruitment slips, Phase 8 slips 1:1 | Start consented pilot data collection the moment Phase 5 sessions are running, not when Phase 8 begins (already reflected in §22) |
| Calibration programme rater-hours (~225hrs for 300 items + 60hrs training) is the single most expensive and most commonly-skipped line item **[DPR §23.3]** | Budget and schedule the rater panel explicitly as a Phase 5 dependency, not an afterthought |
| LiveKit Agents framework maturity/version churn risk for a latency-critical path | Pin versions, integration-test on upgrade, keep the STT/TTS/LLM provider abstraction thin enough to swap transport if needed |
| Self-hosted Judge0 is a security-sensitive component (arbitrary code execution) run by a small team, not a managed service | Follow Judge0's own isolation hardening guide precisely; dedicated security test suite (§19); no shared infra with the app tier |
| Vision-model resume extraction cost at scale (1 call/resume, but re-extraction on every resume re-upload) | Content-hash caching already mandated by DPR — verify it's actually hit in practice via `model_requests` cost tracking |

---

# 25. Open Decisions

### BLOCKERS — must resolve before Phase 1 implementation starts
- Secrets management backend (KMS/Vault) — not specified by DPR.
- ~~LLM provider selection~~ **Resolved 2026-09-23: AWS Bedrock** (see §9). Still open: whether Bedrock alone satisfies §12.2's no-single-gateway requirement, or needs a second direct provider for failover — see §9's note.
- STT/TTS/vision provider selection and confirmed DPA terms (no training on candidate data) — DPR specifies *roles* and *classes* of model, never names providers. LLM piece now resolved (AWS Bedrock, see §9); STT/TTS/vision still open.
- Judge0 hosting environment (which cloud/region, given no candidate code may touch application infra).
- Rater panel sourcing for the calibration programme (8-12 practising engineers/recruiters, §23.3) — long lead time, needed before Phase 5 can meet its exit criteria.
- Accommodation policy owner — explicitly unassigned in **[DPR §30]**, required before integrity features ship.
- Gaze base model choice (GazeCapture/MPIIFaceGaze/ETH-XGaze-class) and pilot data collection consent process.

### RISKS — could invalidate parts of this architecture
- If the two founder-level business decisions in **[DPR §30]** (target institution tier, price per student) land differently than assumed, the cost-ceiling engineering (§20) may need re-tuning, but the architecture itself doesn't change.
- If "whether self-service practice is monitored" **[DPR §30]** defaults to *on* rather than DPR's stated default-off, it changes proctoring load assumptions materially (every practice session, not just assessed ones, needs the pipeline).

### ASSUMPTIONS — inferred, could be wrong
- Assumed a monorepo with 3 deployables is acceptable ops complexity for the team's size — if there's strong Kubernetes/microservices tooling already available, the calculus could shift, though DPR's own component list doesn't demand more splits.
- Assumed `apps/api` and `apps/workers` share the same Postgres schema/ORM models directly (via `packages/py-shared`) rather than through an internal API — simpler, standard for a modular monolith, but means both must deploy compatible migrations.
- Assumed cross-org resume-extraction cache reuse is undesirable (privacy) — DPR doesn't state this explicitly, inferred from the tenancy-strictness tone of §8.

### OPEN QUESTIONS — multiple valid implementations exist
- Core composite weighting: equal 25%/dimension (default) vs. weights derived from Phase 5 gold-set analysis before launch. **[REC]** launch with equal weights, revisit once calibration data exists — don't hand-tune weights without evidence.
- Interviewer-quality evaluation: build in Phase 5 alongside evaluator, or defer to Phase 9 hardening. **[REC]** defer — it's a product-quality signal, not a release-blocking capability, and shouldn't compete with calibration-gate work in Phase 5.
- Dispute workflow: build in Phase 6 (visible to pilot institutions early) or Phase 9. **[REC]** Phase 9 is fine functionally, but if the first pilot cohort will see real scores they might dispute, pull it forward to Phase 6 — **[DECISION]** depends on pilot timeline.
- Two stacks to author first in Phase 2 — DPR lists 9 supported stacks but doesn't prioritize. **[REC]** Java+Spring and MERN (broadest Indian campus-placement coverage) unless target institution tier (still an open founder decision per §30) points elsewhere.

### RECOMMENDED DEFAULTS (summary of every **[REC]** above)
- Modular monolith, 3 deployables (api / voice-agent / workers), no further service splits.
- Equal-weighted 4-dimension core composite, excluding correctness-within-stack.
- Dispute resolution reuses the evaluations re-scoring mechanism (new row, `is_current` flip) instead of a separate override table.
- Model role→model mapping as DB-backed hot-reloadable config, not env vars.
- `model_requests` table as sole cost-SLI source of truth; external LLM tracing tools are debugging aids only.
- Trajectory analysis via bounded diffed snapshots, not full keystroke logging.
- Interviewer-quality evaluation and dispute workflow both deferred to later phases unless pilot timeline forces them earlier.

---

# 26. Recommended Next Step

Resolve the **BLOCKERS** list above (provider selection + DPAs, secrets backend, Judge0 hosting, rater panel sourcing, accommodation policy owner) in parallel with starting **Phase 1a/1b** (repo skeleton + tenancy/RLS), since Phase 1 has no external-provider dependency and can start immediately. Do not start Phase 4 (Voice) or Phase 5 (Evaluation) work until provider selection is locked — both are architecturally provider-agnostic via `LLMService`, but the latency/cost budgets in §9.2/§9.4 can only be validated against real provider numbers, and building against the wrong assumptions there is expensive to unwind.

---

## IMPLEMENTATION READINESS

**Ready**
- Phase 1 (tenancy, RLS, roster, SSO, audit log) — no external dependencies, schema and boundaries fully specified above.
- Phase 2 (resume ingestion, question bank schema) — pending only a vision-model provider pick.
- Phase 3 (stage machine, InterviewState, typed-input interview core) — fully specified, provider-agnostic via LLMService.

**Blocked**
- Phase 4 (Voice) — needs STT/TTS provider selection + DPA confirmation. (LLM provider resolved: AWS Bedrock, see §9.)
- Phase 5 (Evaluation) — evaluator now runs on AWS Bedrock (§9); still needs a specific model picked within Bedrock's catalog + rater panel sourced for the gold set.
- Phase 7 (Coding) — needs Judge0 hosting environment decided.
- Phase 8 (Integrity/Gaze) — needs gaze base-model choice + pilot consent process approved.
- Phase 9 accommodation path — needs a named policy owner (DPR §30, currently unassigned).

**Needs decision**
- Composite weighting formula (recommend equal 25% default, tune later).
- Which 2 stacks to author first in Phase 2.
- Dispute workflow timing (Phase 6 vs Phase 9).
- Interviewer-quality evaluation timing (recommend Phase 9).
- The 3 founder-level business decisions in DPR §30 (institution tier, pricing, assessment-readiness scope) — don't block engineering on these, but they do affect cost-ceiling tuning in §20.
