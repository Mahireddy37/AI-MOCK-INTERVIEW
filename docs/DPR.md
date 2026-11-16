# Technical DPR — AI Technical Interview Platform

**Resume-driven voice interviews for campus placement readiness**
Version 2.0 · September 2026 · Prepared for Product, CTO and Engineering Planning

> This is a markdown transcription of `AI_Technical_Interview_Platform_DPR_v2_0.docx`, kept in the repo as the durable source-of-truth reference for product and architecture decisions. See [`../PLAN.md`](../PLAN.md) for the engineering plan derived from it.

---

## 1. Document control

This document supersedes Technical DPR v1.0 and the v1.1 addendum in full. It is not a patch. The product definition narrowed materially during review, and patching v1.0 would have left contradictions between the scope, the model assignments and the evaluation design.

### 1.1 What changed from v1.0

| Area | v1.0 | v2.0 |
|---|---|---|
| Scope | All interview types: technical, behavioural, HR, aptitude | Technical round only. Behavioural, HR and aptitude removed |
| Modality | Text first, voice in a later phase | Voice only, English only |
| Customer | Undefined | Institutions. Organization, cohort and candidate scoping throughout |
| Follow-up decision | Handled by the evaluation model in the interview loop | Separate cheap director model; evaluation runs asynchronously after the session |
| Score scale | 1 to 10 integers per dimension | Anchored 1 to 5 levels with behavioural descriptors |
| Evidence | Free-text strengths and weaknesses | Transcript span references required per score |
| Provider strategy | OpenRouter as the sole gateway | Model router over at least two direct providers |
| Code execution | Phase 8, sandbox unspecified | Core. Judge0 behind a queue, six languages |
| Proctoring | Focus and face presence events | Full subsystem including a trained gaze zone classifier and attention checks |
| Calibration | One-time model bake-off | Standing calibration programme with release gates |

## 2. Executive summary

The platform conducts a spoken technical interview, generated from the candidate's own resume, and returns a rubric-scored report with transcript evidence. It is sold to colleges and training institutes, where the Training and Placement Officer is the buyer and the primary reader of the output.

The interview runs 30 minutes by default, extendable to 40. It opens with a short project discussion, moves through an optional live coding block, a spoken walkthrough of the code, a deep dive into the candidate's projects, and a closing scenario grounded in their declared stack. Questions are personalised to each candidate; the rubric is universal, which is what keeps results comparable across a cohort.

The commercial claim is readiness visibility. A placement cell can see, months before recruiters arrive, which students can defend their own resumes and which cannot.

## 3. Product definition

### 3.1 What the product is

A resume-driven technical interview conducted by voice, in English, by an AI interviewer that probes from basic to advanced until the candidate's depth runs out.

An optional live coding block with real execution, followed by a spoken walkthrough of what the candidate wrote.

A scored report with transcript evidence, delivered to the candidate and to institutional staff.

A cohort dashboard giving placement staff readiness visibility across a batch.

A proctoring subsystem producing an integrity event timeline for human review.

### 3.2 Interview modes

| Mode | Duration | Contents | Availability |
|---|---|---|---|
| Full interview with coding | 30 min default, 40 max | Warm-up, coding, code walkthrough, project deep dive, scenario | Candidate choice in self-service; TPO may mandate on assigned sessions |
| Full interview, discussion only | 30 min default, 40 max | Warm-up, project deep dive, stack fundamentals, scenario | Candidate choice in self-service; TPO may mandate |
| Drill | 8 to 10 min | One project probe or one scenario. No coding | Self-service only |

Attempts are unlimited, subject to a cooldown between full interviews and a requirement that the previous report has been opened. Drills are unrestricted. Rationale is in §9.4.

## 4. Non-goals

The platform does not conduct behavioural, HR or aptitude rounds. These were in v1.0 and are removed.

It does not infer emotion, sentiment, personality or truthfulness from face, voice or language. This is scientifically unsupported and prohibited in education contexts under the EU AI Act.

It does not produce a cheating verdict. The integrity subsystem produces observations for human review and nothing more.

It does not state that a candidate answer was wrong. It states what the answer did not cover, against a reference.

It does not rank candidates across different technology stacks on technical score.

It does not replace human mock interviews. It provides repeatable practice and readiness visibility at a volume humans cannot reach.

It does not execute candidate code on the application server.

It does not depend on a single model provider or a single model gateway.

## 5. Users and roles

| Role | Scope | Can see | Can do |
|---|---|---|---|
| Candidate | Self | Own interviews, reports, code and integrity timeline | Take assigned and self-service interviews; run drills |
| Faculty reviewer | Assigned cohorts | Reports, code and integrity timelines for assigned candidates | Add review notes; dispose of integrity events |
| Placement officer | Whole organization | Cohort analytics, all reports and all code in the organization | Create cohorts, assign interviews, set mode, export |
| Org admin | Whole organization | All of the above plus billing, settings and audit log | Manage roster and members; set retention and proctoring policy |
| Platform admin | Cross-org, audited | Operational metadata; candidate content only under logged break-glass | Support and incident response |

Every cross-organization access by a platform admin is recorded with actor, reason, scope and duration, and is visible to the affected org admin.

## 6. Interview format and flow

### 6.1 Pre-interview

Resume upload. Page images are sent to a vision model rather than parsed as text, because Indian fresher resumes are typically multi-column Canva-style layouts that text parsers mangle.

Extraction confirmation. The candidate sees the extracted projects, skills and stack and corrects them before starting. This step is mandatory; it costs thirty seconds and protects every downstream question.

Device check. Microphone, speaker, camera, network. Includes the gaze calibration sequence (§17.3) and one untimed practice attention click used as that candidate's baseline (§18).

Consent. Itemised disclosure of recording, monitoring, staff visibility of code, and retention. Acknowledgement is stored against the session.

### 6.2 Stage sequence, 30-minute session with coding

| Stage | Budget | Purpose | Rubric dimensions evidenced |
|---|---|---|---|
| Warm-up | 2 min | Settle the candidate; one open question on a chosen project | None. Deliberately unscored |
| Coding | 10 min | One problem at array or string manipulation level, in a language from the declared stack | Coding block only |
| Code walkthrough | 5 min | Spoken explanation: why this approach, what breaks, what would change | Technical communication, reasoning under scenario |
| Project deep dive | 9 min | Probing on resume projects until depth runs out | Ownership depth, ceiling depth, technical communication |
| Scenario | 3 min | One applied scenario grounded in the declared stack | Reasoning under scenario, ceiling depth |
| Wrap | 1 min | Candidate questions, close | None |

The discussion-only mode replaces the coding and walkthrough stages with a stack fundamentals block of the same combined length. The 40-minute variant extends the project deep dive and adds a second scenario.

The warm-up is unscored on purpose. A candidate who freezes in the first minute stays frozen, and starting on a cold coding problem produces a measurement of anxiety rather than ability.

### 6.3 Escalation rule

Within each probing stage the interviewer escalates difficulty until the candidate can no longer answer, records that point as the ceiling, then steps back down and closes the stage on a question they can answer. Escalation stops after two consecutive failures at the same level. A student dismantled in minute four does not return, and repeat usage is the mechanism the product depends on.

## 7. High-level architecture

### 7.1 Tiers

| Tier | Components | Notes |
|---|---|---|
| Client surfaces | Candidate interview app; staff dashboard | Candidate app hosts Monaco, media capture and client-side gaze inference |
| Edge and transport | API gateway; WebRTC gateway | Separate transports. Media never traverses the API tier |
| Application core | Session orchestrator; async worker pool | Synchronous and asynchronous halves, strictly separated |
| External providers | Model router; STT and TTS; code sandbox | All behind internal abstractions |
| Data | PostgreSQL with pgvector; Redis; object storage | All tenant rows carry organization_id |

### 7.2 The synchronous and asynchronous split

The session orchestrator owns everything inside a live interview: the stage machine, InterviewState, and the in-loop decision about whether to probe further or advance. It never calls the evaluation model.

The async worker pool owns everything after the session: rubric scoring, report narration, resume extraction, proctoring aggregation, gaze episode derivation and cohort rollups. This boundary is what makes the 700 ms in-loop budget and the 90 second report budget independent numbers rather than one number that cannot be met.

### 7.3 State

Redis holds hot InterviewState for the turn loop. PostgreSQL holds the durable record, written at every turn boundary. Loss of a Redis node costs the candidate one turn, not the interview. Object storage holds audio, resumes, code submissions and proctoring keyframes, keyed by organization.

## 8. Tenancy and cohort model

### 8.1 Model

Shared-schema, row-level tenancy. One PostgreSQL database, organization_id on every tenant-owned table, enforced by PostgreSQL Row-Level Security. The API sets `app.current_org_id` as a session variable after authentication; RLS policies restrict visible rows to that value. Application filtering is a convenience. The database is the control, so that a missing WHERE clause returns nothing rather than another institution's students.

Database-per-tenant and schema-per-tenant were both rejected on migration overhead at the expected tenant count, and because cross-tenant benchmarking requires shared-schema queries.

### 8.2 Entities

| Table | Purpose |
|---|---|
| organizations | The institution. Tenancy root. Holds plan, contract dates, proctoring policy, retention policy |
| org_members | Staff accounts with role |
| cohorts | A batch: program, graduating year, date range |
| cohort_memberships | Candidate to cohort, many-to-many |
| interview_assignments | Staff assign a configuration to a cohort within a window, with mandated mode and attempt expectations |
| roster_imports | Audit of bulk provisioning with per-row error reporting |

### 8.3 Identity

Institutional roll number, scoped to the organization, is the stable candidate key. Email is mutable and reused across batches and must not carry identity.

Provisioning is by roster upload, idempotent upsert on (organization_id, roll_number). Re-uploading a corrected file creates no duplicates.

Google Workspace SSO is the primary authentication path, with email magic-link as fallback.

Date of birth is a required roster field. It drives the minor-handling path in §26.3.

Self-signup into an organization is not permitted.

### 8.4 Cohort analytics

The placement officer dashboard ships in the first customer-facing phase. Required views:

- Readiness distribution across the cohort, filterable by declared stack.
- Dimension heatmap: mean level per rubric dimension across the batch, identifying where intervention is needed.
- Per-candidate trend showing first attempt, latest attempt and best attempt side by side. Scores inflate with repetition, so a single number would drift upward and stop meaning anything.
- Participation: assigned, started, completed, with non-starters named.
- Triage queue: sessions with large paste events, zero passing tests, implausibly fast solutions or flagged integrity episodes. Nobody reads 300 submissions; the dashboard surfaces the ones worth reading.
- Exports: cohort summary as PDF, per-candidate detail as XLSX.

## 9. Non-functional requirements

### 9.1 Load profile

Usage is spiky. The design point is a placement drive: one institution putting 300 candidates through sessions in a three-hour lab window, on shared machines and campus wifi.

| Metric | Target |
|---|---|
| Peak concurrent voice sessions, single institution | 150 |
| Peak concurrent voice sessions, platform | 1,000 |
| Completed sessions per day, platform | 8,000 |
| Median session length | 30 minutes |

### 9.2 Latency budget

| Operation | p50 | p95 |
|---|---|---|
| Time to first audio after candidate turn ends | 1.2 s | 2.0 s |
| In-loop director decision | 350 ms | 700 ms |
| Code execution result returned | 2.0 s | 5.0 s |
| Evaluation and report after session end | 45 s | 90 s |
| Cohort analytics query, 1,000 candidates | 700 ms | 1.5 s |
| Gaze inference per frame, reference device | 60 ms | 120 ms |

Time-to-first-audio breakdown at p50, which must sum within budget: end-of-turn detection 200 ms, STT final transcript 150 ms, director decision 250 ms, interviewer first token 400 ms, TTS time-to-first-audio 150 ms. This is why the director and the evaluator are different models.

### 9.3 Availability and degradation

99.5% availability during institution-declared assessment windows, 99.0% otherwise.

Automatic degradation ladder: primary model provider to secondary; voice to typed text within the same session, preserving InterviewState; synchronous report to queued report with a provisional summary; gaze inference to event-only proctoring when the device cannot sustain the frame budget.

A session is never lost. Transcript, code, responses and integrity events persist independently of evaluation. On evaluation failure the session is marked pending and retried; the candidate sees a completion confirmation.

Per-provider circuit breaker with automatic failover and alert.

### 9.4 Cost ceiling

Cost per session is a design constraint, not a reporting metric.

| Session type | Ceiling | Dominant cost |
|---|---|---|
| Full interview with coding, 30 min | INR 55 | STT and TTS, roughly 55% of total |
| Full interview, discussion only, 30 min | INR 45 | STT and TTS |
| Drill, 8 to 10 min | INR 15 | TTS |

Speech, not the language model, is the majority of the bill. Optimisation effort follows accordingly: shorter interviewer utterances reduce cost more than a cheaper reasoning model does.

Unlimited attempts are viable only because of client-side VAD gating (§11.2), which means a 30-minute session bills roughly 13 minutes of STT rather than 30. The coding block, being mostly silence, costs almost nothing on the speech line. Without gating, unlimited attempts do not work at any realistic price point.

### 9.5 Attempt guardrails

No cap on attempts.

Twelve-hour cooldown between full interviews. Justified pedagogically: consecutive sessions without acting on feedback teach nothing.

The previous report must have been opened before a new full interview starts.

Drills are exempt from both.

Per-organization monthly spend cap with alerts at 70% and 90%, as the circuit breaker.

### 9.6 Cost controls in code

Prompt caching across system prompt, rubric and candidate profile. Input-token cache hit rate is an SLI with a target of at least 80%.

The director receives a compact InterviewState summary, never the accumulated transcript.

Code buffer is diffed into interviewer context on meaningful events, never streamed per keystroke.

Hard per-session token budget. On breach the interviewer moves to a graceful wrap-up rather than terminating.

max_tokens and a request timeout on every model call.

Daily alert when mean cost per completed session exceeds the ceiling by more than 30%.

### 9.7 Client and network floor

Sessions must complete on a 4 GB RAM laptop or equivalent lab desktop over a 2 Mbps connection.

Gaze inference has a frame-time budget on the reference device and degrades from 5 fps to 2 fps before it is disabled. The interview must never stutter because of the monitor.

A candidate is never prevented from completing a session by proctoring performance.

## 10. Technology stack

| Layer | Choice | Rationale |
|---|---|---|
| Frontend | Next.js, React, Monaco editor | Monaco for code; single app hosts media and inference |
| Client inference | MediaPipe face landmarker, ONNX Runtime Web | Gaze runs on device. Frames do not leave the browser |
| Realtime transport | LiveKit, WebRTC | Jitter buffering, echo cancellation, reconnection. Data channel carries code state |
| Backend | Python, FastAPI, LiveKit Agents | Agent framework matches the turn-loop shape |
| Workers | Celery over Redis | Queue-depth autoscaling, independent of the interview path |
| Database | PostgreSQL with pgvector, PgBouncer | Vector retrieval for question banks and resume matching |
| Code execution | Judge0, self-hosted, behind a queue | Cheap at burst scale; no arbitrary code near the app server |
| Object storage | S3-compatible | Audio, resumes, code, proctoring keyframes |
| Observability | LLM tracing plus standard APM | Most debugging time is spent on why the interviewer asked something |

## 11. Voice pipeline

### 11.1 Architecture decision

Cascaded pipeline: streaming STT, then language models, then streaming TTS. A realtime speech-to-speech model was rejected for three reasons specific to this product. It offers no control over turn-taking during a ten-minute coding silence, no way to gate what is billed, and no clean transcript for the evaluator. Any one of these would be sufficient.

### 11.2 Signal path

| Stage | Behaviour |
|---|---|
| Client VAD gate | Audio is uploaded only when speech is detected. Silence costs nothing and is never billed. This is the mechanism that makes unlimited attempts affordable |
| Streaming STT | Interim and final results. Keyword boosting seeded per session (§11.3) |
| Turn detector | Semantic endpointing with VAD as floor (§11.4) |
| Director | Cheap model: probe, advance, clarify or wrap |
| Interviewer | Fast model, cached prefix, utterance length capped |
| Streaming TTS | Speech begins on the first complete clause, not the full response |

### 11.3 Resume-seeded vocabulary

The candidate's stack is extracted at upload. Those exact terms are injected into the STT session as boost terms before the interview begins. This is the highest-value item in the voice design and is only possible because the interview is resume-driven.

Without it, transcripts of technical discussion degrade badly: Redis becomes readies, Kubernetes becomes cubernetties, NumPy becomes numb pie, useEffect splits into two words. The evaluator then scores that text. A static layer of CS fundamentals vocabulary sits underneath the per-session layer, covering complexity notation and common terms that every session needs.

### 11.4 Turn detection

Semantic endpointing, with voice activity detection as a floor. A fixed silence threshold is wrong for this population twice over: students pause mid-sentence while reasoning through technical content, and non-native English speakers pause longer than native speakers. At 700 ms the interviewer interrupts constantly; at 2.5 s every exchange drags.

An incomplete utterance waits regardless of pause length. A complete one advances. Thresholds are tuned on recordings of the target population, not on defaults.

### 11.5 Interview states

| State | STT | Turn-taking | Interviewer speaks |
|---|---|---|---|
| Discussion | Streaming, VAD-gated | Semantic endpointing | On detected turn end |
| Coding | Streaming, VAD-gated | Suppressed | Only on four triggers |
| Code walkthrough | Streaming, VAD-gated | Semantic endpointing | On turn end, code in context |

STT remains active during coding. Pausing it would discard think-aloud, which is the signal a technical interviewer values most. Turn-taking suppression, not transcription suppression, is what stops the interviewer interrupting. The four triggers during coding are: the candidate asks a question, keystrokes stop for 90 seconds, the block time limit approaches, or the candidate declares completion.

### 11.6 Barge-in and acoustics

Barge-in terminates playback within 100 ms and discards the queued audio buffer.

During coding, keyboard noise must not be treated as speech. VAD is tuned and tested against mechanical keyboards in a shared lab, not a quiet room.

Interviewer voice is Indian English. A student preparing for domestic campus recruiters is not interviewed by an American.

## 12. Model roles and routing

### 12.1 Roles

| Role | Class | Calls per session | Requirement |
|---|---|---|---|
| Director | Cheapest reliable small model | ~25 | Structured output, sub-350 ms, compact input |
| Interviewer | Fast mid-tier | ~25 | Persona adherence, low first-token latency, cache-friendly |
| Resume extraction | Vision-capable | 1 per resume | Robust to multi-column and table layouts |
| Evaluator | Top-tier reasoning | 1 | Rubric discipline, evidence citation. Async, latency-free |
| Report narrator | Mid-tier | 1 | Eligible for batch pricing |

### 12.2 Routing

An internal LLMService abstraction fronts at least two direct provider integrations. A single gateway was rejected: it contradicts the non-goal of provider independence, adds margin over direct rates, adds a network hop inside a latency budget that has none to spare, and introduces a single outage that would stop every session in a lab simultaneously. A gateway remains appropriate for bake-off experimentation, not for the production path.

Model identifiers, temperature, max_tokens and timeout are configuration, never code. Role-to-model assignment is changeable without deployment.

## 13. Session orchestration

### 13.1 Stage machine

An interview is an ordered list of stages, each carrying an objective, the rubric dimensions it is meant to evidence, a time budget, and exit criteria. Two templates exist, coding and discussion-only, driven from one engine by the mode field on the session.

A conversational loop over a system prompt was rejected. It produces interviewers that forget to probe, overrun, and cover a subset of the rubric.

### 13.2 Per-turn sequence

1. Candidate turn finalised by the turn detector
2. Turn persisted to Postgres; InterviewState updated in Redis
3. Director called with compact state: probe | advance | clarify | wrap
4. Stage exit criteria and time budget evaluated
5. Interviewer called with cached prefix, stage brief and recent context
6. Utterance streamed to TTS on first complete clause

### 13.3 InterviewState

Holds current stage and elapsed budget, declared stack, project inventory from the resume, per-dimension evidence coverage, current difficulty level per stage, ceiling reached, and the claim ledger (§15.3). The compact summary passed to the director is derived from this, never the transcript.

## 14. Resume ingestion

Page images are rendered and sent to a vision-capable model. Text parsing is not used as the primary path because the dominant resume format in the target population is a two-column template with tables and icons.

Extraction produces: projects with role and stack, skills with claimed proficiency, coursework, internships, and a normalised declared stack drawn from a controlled vocabulary.

Candidate confirmation is mandatory before the interview starts. Extraction errors otherwise propagate into every question asked.

Extraction runs once per resume version, not once per interview. Results are cached against a content hash.

The normalised stack drives question bank retrieval, coding language options and STT term boosting.

## 15. Question strategy

### 15.1 Two question classes

Questions are split by whether a reference answer can exist. This split is the central defence against the failure that would end a deployment: a model confidently marking a correct answer wrong.

| Class | Source | Reference answer | What is scored |
|---|---|---|---|
| Project probing | Generated live from the confirmed resume | None possible. The candidate is the only expert on their own work | Depth of ownership, coherence, whether they can defend a decision |
| Stack fundamentals | Curated bank, retrieved by declared stack | Human-authored, reviewed | Coverage against the reference |
| Scenario | Curated bank, parameterised | Human-authored model answer with expected considerations | Trade-off reasoning, constraint-seeking, failure anticipation |

Comparing a candidate answer to a known reference is a substantially easier and more reliable task for a model than judging correctness unaided. Content authoring is therefore a standing cost line in this plan, not a one-off.

### 15.2 Supported stacks

A fixed list is supported in v1 with authored banks: Java with Spring, Python with Django or Flask, MERN, React, SQL and data modelling, Android, Flutter, core DSA, and a basic ML stack. Anything outside the list degrades to project probing only. Allowing the model to interview on a framework it half-knows produces the confidently-wrong failure in its purest form.

### 15.3 Claim ledger

Assertions the candidate makes during the session are accumulated in InterviewState. At evaluation time the transcript is checked for internal inconsistency. Human interviewers do this instinctively; a model has the advantage of never forgetting what was said in minute two. This requires no domain knowledge and produces a strong signal.

### 15.4 Bank separation and leakage

Practice bank: large, parameterised into variants, never repeats an item to the same candidate. Leakage is tolerable.

Assessment bank: held out, rotated per cohort per term, used only for TPO-assigned sessions.

Unlimited attempts mean a motivated student can exhaust a small bank in a fortnight and a cohort will share items within weeks. Bank size and rotation are capacity planning, not content nicety.

### 15.5 Thin resumes

A large share of the target population has one academic project, no internship, and a skills list of technologies touched once. The interviewer must degrade gracefully: coursework, a single project probed more slowly, and hypotheticals grounded in the declared stack. This path is designed explicitly, not left to the model, because it applies to exactly the students who most need the product.

## 16. Coding module

### 16.1 Scope

One problem per session, at array or string manipulation level. Not DSA-hard. The objective is observing approach and explanation, not ranking algorithmic skill.

Languages: Java, Python, C++, C, JavaScript, SQL. Chosen from the candidate's declared stack. Reference solutions and test harnesses exist for each.

Monaco in the browser; code state synced over the existing WebRTC data channel. No second transport.

Execution via self-hosted Judge0 behind a queue, sized for burst load at the end of a lab slot.

### 16.2 Deterministic signals

The coding block is the only place in the product with hard ground truth. It is used in preference to model judgment wherever possible: tests passed and total, time to first working solution, number of execution attempts, whether edge cases were tested unprompted, and time from problem statement to first keystroke.

### 16.3 Paste events

Every paste is logged with character count, timing relative to problem statement, and target location. A forty-line insertion three seconds in is the strongest cheating signal available anywhere in the product, and it is deterministic. It is recorded as an event and surfaced in the triage queue. It is not a verdict; pasting boilerplate is normal behaviour.

### 16.4 Scoring separation

The coding block produces its own score. It is never merged into the core composite, because a discussion-only session and a coding session would otherwise be ranked against each other. Reports show the core composite and the coding score as two figures.

## 17. Integrity subsystem

### 17.1 Policy position

Proctoring is mandatory on TPO-assigned sessions and configurable per organization for self-service practice. The subsystem produces an event timeline for human review. It never produces a verdict, a probability of cheating, or a single integrity score derived from noisy signals.

Emotion, sentiment, personality and truthfulness inference are out of scope permanently (§4). This is both a scientific position and a legal one.

### 17.2 Signal inventory

| Signal | Method | Reliability |
|---|---|---|
| Paste events | Editor instrumentation | Very high, deterministic |
| Tab or window focus loss | Browser API | High |
| Second voice on audio channel | Speaker diarization on the existing stream | High. The realistic campus cheating method, and nearly free |
| Second face in frame | On-device face detection | High |
| Face absent | On-device face detection | High |
| Gaze zone | Trained classifier, on device (§17.3) | Medium, calibration-dependent |
| Attention check latency | Timed click challenge (§18) | Medium. Strong deterrent, noisy detector |
| Head pose sustained away | Landmark geometry | Low to medium. Normal while thinking |

### 17.3 Gaze subsystem

Gaze is a mandatory requirement and is specified here as its own workstream.

Zone classification, not point-of-gaze regression. The model outputs one of five classes: on-screen, off-down, off-left, off-right, face-absent. Coarse classes are far more separable under webcam noise than screen coordinates, and the product question is whether the candidate looked away, not which line they read.

| Component | Specification |
|---|---|
| Calibration | 20 to 30 second five-point sequence during the device check. Produces a per-session calibration quality score |
| Degraded handling | Where calibration quality is below threshold, gaze output is marked unreliable for the session rather than reported as fact |
| Base model | Appearance-based model pretrained on a public gaze corpus (GazeCapture, MPIIFaceGaze or ETH-XGaze class) |
| Fine-tuning | On consented pilot data collected in real lab conditions with scripted look sequences, sampled across the full device and lighting range |
| Runtime | MobileNet-class backbone, quantised, ONNX Runtime Web, fed by MediaPipe face and iris landmarks |
| Frame rate | 5 fps, degrading to 2 fps under load. Episodes last seconds; saccade resolution is unnecessary |
| Placement | On device. Frames never leave the browser. Only events and flagged keyframes are uploaded |
| Evidence capture | Low-rate keyframes uploaded only for windows containing a flagged episode |

### 17.4 Signal design

Head-stable with eyes deviated is materially more suspicious than head turned. A candidate reading a second monitor holds their head toward the camera and moves only their eyes; a candidate stretching turns their whole head. The divergence between head pose and iris offset is the feature, not gaze alone.

During the coding block, gaze is cross-referenced with keystroke activity. Looking down while typing is a keyboard and is normal. Looking down during a typing pause is reading. This turns the noisiest segment into one of the cleanest and uses two streams already being captured.

Each candidate is baselined against their own behaviour during the unscored warm-up, when there is no incentive to look away. Flags derive from deviation against that personal baseline, not a population average.

### 17.5 Fairness requirement

Iris and pupil segmentation is harder on dark irises at low webcam contrast, and public gaze corpora under-represent the target population. Error rates must be measured and reported separately by iris darkness and by spectacle wear. A model that flags one group more than another is a defect regardless of aggregate accuracy. This is measured under the programme in §23, not separately.

### 17.6 Validation protocol

Before any threshold is set, two consented pilot groups are run: one instructed to interview honestly, one paid and consented to cheat in scripted ways including phone below desk, second monitor, and a person feeding answers. Detection rate is measured against false-positive rate and the resulting curve sets the thresholds.

If the honest group triggers flags at more than a few percent, the design is wrong and no threshold choice rescues it. The resulting validation report is also the artifact shown to a placement officer who asks whether the system works.

### 17.7 Output format

Zone timeline with per-frame confidence; episodes exceeding both a duration and a confidence threshold; session aggregate with calibration quality attached. A report reads: nine off-screen episodes over five seconds, 94 seconds total, predominantly downward, concentrated in the fundamentals block. A human decides what that means.

## 18. Attention checks

| Parameter | Specification |
|---|---|
| Stimulus | A small target appearing at a random position within the interview viewport |
| Window | 3 to 5 seconds before the challenge closes and a miss is recorded |
| Position | Randomised every time. A fixed position lets candidates park the cursor and click on peripheral motion without looking |
| Measurement | Reaction latency, measured client-side between render and click. Not pass or fail |
| Baseline | One untimed practice challenge during the device check establishes the candidate's personal reference |
| Frequency | 2 to 4 per session, randomised intervals, never in the first two minutes |
| Placement | Turn boundaries only. Never mid-answer, never during active coding |
| Tolerance | One free miss, then a retry at the longer window before anything is recorded |
| Output | A count in the integrity timeline. Never a verdict, never part of the performance score |
| Disclosure | Described in the consent copy before the first session, including what happens on a miss |

A challenge firing mid-answer would degrade that answer, which the evaluator then scores. Turn-boundary placement is therefore a correctness requirement, not a courtesy. Any turn interrupted by an accidental challenge is excluded from scoring.

Note that disclosure converts this from a detector into a deterrent, since candidates stay tethered to the screen. That is the more valuable half, but it changes how the feature should be described to an institution: it sustains engagement and flags sustained inattention for review, rather than catching cheats.

## 19. Evaluation and rubric

### 19.1 Design principle

Questions are personalised; the rubric is universal. Because every candidate receives a different interview, scoring domain correctness would produce numbers that cannot be compared across a cohort. The core dimensions measure how a candidate answers, which is comparable across entirely different questions, and which is also where model evaluation is most reliable.

### 19.2 Core dimensions

| Dimension | What it measures | Comparable across stacks |
|---|---|---|
| Ownership depth | Whether the candidate can defend work claimed on their resume | Yes |
| Ceiling depth | How far up the difficulty ladder they reached before stopping, expressed as a level within their own stack | Yes, as a level |
| Technical communication | Whether they can explain something technical clearly to a listener | Yes |
| Reasoning under scenario | Trade-off seeking, constraint clarification, failure anticipation | Yes |
| Correctness within stack | Coverage against reference answers for their declared stack | No. Reported within stack only |

### 19.3 Scale

Anchored 1 to 5 levels per dimension. Each level carries a written behavioural descriptor and one worked example. The 1 to 10 integer scale in v1.0 is removed: unanchored ten-point scales cluster at 7 and 8 in both model and human output, which suppresses variance and makes agreement statistics meaningless.

### 19.4 Evidence requirement

Every dimension score carries references to transcript spans supporting it. Free-text strengths and weaknesses without span references are not acceptable output. A report that cannot point at what the candidate said cannot be defended when a score is disputed, and the evidence-backed claim in §2 would be unverifiable.

### 19.5 Deterministic and judged signals

Deterministic signals are never routed through a model. Tests passed, execution attempts, ceiling level reached, paste events, response latencies and claim-ledger inconsistencies are computed. Model judgment applies only to communication, reasoning, ownership depth and coverage against reference answers.

### 19.6 Language of the report

The report never states that an answer was incorrect. It states what the answer did not cover, against the reference. Same principle as the integrity subsystem: describe the observation, do not issue the verdict.

## 20. Reporting

Candidate report: core composite, per-dimension level with descriptor and cited evidence, coding score where applicable, ceiling reached per stage, and two or three specific next actions.

Staff report: everything in the candidate report, plus the full transcript, the code submission and execution results, and the integrity timeline with calibration quality.

Trend view: first attempt, latest and best shown together, with per-dimension deltas.

Cohort view as specified in §8.4.

Reports are generated asynchronously. A provisional summary is available immediately on session end; the full report follows within the §9.2 budget.

## 21. Prompt, rubric and model versioning

Prompts, rubrics and reference answers are versioned artifacts in a registry, not strings in code. Each is content-hashed and immutable once published.

Every evaluation row records the prompt version, rubric version and model identifier that produced it.

Transcripts, responses, code and integrity events are immutable once a session completes.

The evaluation service can re-score any historical session under a new rubric or prompt version without replaying the interview, writing a new evaluation row rather than overwriting. This is a functional requirement: without it the calibration programme in §23 cannot reuse its gold set and every improvement is unprovable.

## 22. Data and API

### 22.1 Core tables

All tenant tables carry organization_id NOT NULL as the leading column of every composite index used by list queries.

| Group | Tables |
|---|---|
| Tenancy | organizations, org_members, cohorts, cohort_memberships, interview_assignments, roster_imports |
| Candidate | candidates, resumes, resume_extractions, declared_stacks |
| Session | interview_sessions, stages, turns, transcripts, code_submissions, execution_results |
| Content | question_banks, questions, question_variants, reference_answers, coding_problems, test_cases |
| Evaluation | evaluations, dimension_scores, evidence_spans, claim_ledger_entries, reports |
| Integrity | integrity_events, gaze_episodes, attention_challenges, keyframes, reviewer_dispositions |
| Platform | prompt_versions, rubric_versions, model_requests, audit_log |

### 22.2 Representative endpoints

Organization is resolved from the authenticated principal, never from the path.

```
POST   /api/v1/resumes                       upload and trigger extraction
GET    /api/v1/resumes/{id}/extraction       for candidate confirmation
POST   /api/v1/sessions                      mode, duration, assignment reference
POST   /api/v1/sessions/{id}/calibration     gaze calibration result
GET    /api/v1/sessions/{id}/token           LiveKit join token
POST   /api/v1/sessions/{id}/execute         run code against tests
POST   /api/v1/sessions/{id}/events          batched integrity events
GET    /api/v1/sessions/{id}/report
POST   /api/v1/cohorts/{id}/assignments
GET    /api/v1/cohorts/{id}/analytics
GET    /api/v1/cohorts/{id}/triage
```

## 23. Calibration programme

### 23.1 Purpose

Agreement with experienced human interviewers is the platform's primary quality claim. This programme establishes whether evaluation output is good enough to sell and keeps it good as prompts, rubrics and models change. It covers the gaze classifier as well as the evaluator.

### 23.2 Gold set

300 rated responses for v1, 500 within two quarters.

Stratified deliberately across stack, stage type, difficulty and answer quality band. Random sampling under-represents the weak and exceptional answers where scoring is hardest.

Mandatory edge cases, minimum ten each: off-topic; confidently incorrect; partially correct with flawed reasoning; correct but terse; fluent but empty; heavily accented or code-switched; and an answer containing an instruction addressed to the evaluator.

Sourced from consented pilot sessions, anonymised before rating. Stored in a versioned repository alongside the prompt registry.

### 23.3 Rating protocol

Three independent raters per response, blind to model output and to each other. Consensus is the median of three.

Pool of eight to twelve practising engineers and technical recruiters.

All raters complete a twenty-item shared calibration exercise first. Raters below the agreement threshold are retrained or excluded.

Approximately 225 rater-hours for a 300-item set, plus 60 hours of training and coordination. This is the most expensive part of the plan and the most commonly skipped.

### 23.4 Gates

| Metric | v1 gate | Target |
|---|---|---|
| Quadratic weighted kappa, model against human consensus, per dimension | 0.65 or above | 0.75 or above |
| Model-human agreement as a ratio of human-human agreement | 0.85 or above | 0.95 or above |
| Scores within one level of consensus | 90% or above | 95% or above |
| Mean absolute error on the weighted composite | 0.6 or below | 0.4 or below |
| Standard deviation across five runs of the same response | 0.3 levels or below | 0.2 levels or below |
| Cited evidence spans that support the claim, hand-checked on 50 items | 90% or above | 95% or above |
| First-attempt schema-valid structured output | 99.5% or above | 99.9% or above |
| Gaze classifier false-positive rate on the honest pilot group | 3% or below | 1% or below |

Quadratic weighted kappa is used rather than accuracy because rubric levels are ordinal: being two levels wrong must cost more than being one level wrong. Human-human agreement is reported alongside model agreement because it is the ceiling of the task, and that framing belongs in customer-facing material.

### 23.5 Fairness

Score distributions are compared across groups for which consented attributes exist, at minimum first language and institution tier, plus iris darkness and spectacle wear for the gaze classifier. A gap present in the model but absent in human raters is a defect and blocks release. A gap present in both is a rubric or item-design problem and must be investigated before that dimension appears in any report.

### 23.6 Cadence

Release gate: no model, prompt or rubric version reaches production without a full harness run meeting the gates.

Continuous integration: a fifty-item regression subset runs on every prompt or rubric change and blocks merge on regression.

Quarterly: fifty new gold items added, stale items retired, human-human agreement re-measured on a thirty-item overlap.

Production: 2% of live evaluations spot-checked by the rater pool; dispute rate and dispute-upheld rate tracked as drift proxies.

Per release: an internal calibration report, with a summarised version as a sales asset.

## 24. Observability

Instrumented from the first phase: session completion rate; time to first audio at p50 and p95; director decision latency at p95; evaluation queue depth and oldest item age; schema-valid output rate; input-token cache hit rate; cost per completed session by mode; model error and failover rate; STT word error rate on boosted terms, sampled; gaze calibration quality distribution; integrity false-positive rate from reviewer dispositions.

Every model call is recorded in model_requests with role, model, prompt version, token counts, cached token counts, latency and cost. This table is the source of truth for the §9.4 ceilings.

## 25. Security

Row-level security on every tenant table, with the database as the enforcement point.

Object storage keys prefixed by organization_id; signed URLs scoped to a single object and short-lived.

Candidate speech and code never occupy a system-prompt position. Prompt injection is addressed structurally, not only by tests: inputs are framed as data, outputs are schema-validated, and scores are sanity-checked against deterministic signals.

Code execution is isolated in Judge0 with resource and network limits. No candidate code runs on application infrastructure.

Break-glass access to candidate content by platform staff is logged with actor, reason, scope and duration, and surfaced to the org admin.

## 26. Data protection

### 26.1 Regulatory position

India's Digital Personal Data Protection Rules, 2025 were notified on 14 November 2025 with a phased rollout; broader compliance obligations land approximately mid-2027, during this build. The platform processes facial imagery, voice recordings and student performance data, all of which are personal data requiring itemised notice and purpose-bound retention.

### 26.2 Consent

Itemised consent covering: voice recording, camera monitoring and gaze analysis, code and transcript visibility to institutional staff, retention periods, and the existence of attention challenges.

Consent is captured before the first session and stored with a version reference. Withdrawal is supported and triggers erasure of the withdrawn categories.

Candidate-initiated deletion of self-service practice data is supported. Deletion of institution-assigned assessment records is governed by the institution's retention policy; the conflict is resolved in the consent copy, not at runtime.

### 26.3 Minors

Indian engineering intakes routinely include students under 18. The Rules require verifiable parental consent before processing their data and separately restrict tracking, monitoring and profiling of children. Webcam monitoring of a minor falls within that restriction.

Date of birth is a required roster field and is validated at import.

Where a cohort contains minors, the organization must either obtain verifiable parental consent through an approved method, or the platform disables camera monitoring and gaze analysis for those candidates while allowing the interview itself to proceed.

This is a hard gate at session start, not a policy statement. A minor without recorded parental consent cannot start a monitored session.

### 26.4 Retention

| Artifact | Default | Configurable range |
|---|---|---|
| Transcripts and evaluations | 24 months | 6 to 60 months |
| Audio recordings | 30 days | 0 to 180 days |
| Code submissions | 12 months | 3 to 24 months |
| Proctoring keyframes | 90 days | 0 to 180 days |
| Gaze frames | Never stored | Not configurable. Inference is on device |
| Resumes | Until candidate deletion | Not configurable |
| Model request logs, metadata only | 13 months | Fixed |

### 26.5 Scale obligations

Designation as a Significant Data Fiduciary would bring annual data protection impact assessments, audits, algorithmic fairness assessments and a Data Protection Officer. The calibration programme in §23 already produces most of the fairness evidence required; the remaining obligations should be costed before committing to any institution.

## 27. Responsible AI

No emotion, sentiment, personality or truthfulness inference from any modality.

No cheating verdict. Integrity output is an observation timeline with confidence and calibration quality attached, reviewed by a person.

No claim that an answer was wrong; only what it did not cover, against a stated reference.

Every score carries transcript evidence a candidate can inspect and dispute.

A documented human review and appeal path, with dispute outcomes tracked as a quality signal.

Accommodation path for candidates declaring a visual, motor, speech or cognitive condition, covering gaze analysis, attention challenges and timing. Requires a named policy owner.

Published limitations: the platform does not evaluate deep domain expertise reliably and is a supplement to human interviewing, not a replacement.

## 28. Testing

Unit and integration coverage on the stage machine, the director decision surface, RLS enforcement and the scoring service.

Tenancy test: application-level filtering disabled, confirming RLS still blocks cross-tenant reads.

Roster idempotency: the same file uploaded twice produces no duplicates.

Voice load test at 150 concurrent sessions with simulated packet loss and jitter.

Acoustic test: VAD and barge-in against mechanical keyboards in a shared room, not a quiet office.

STT term test: word error rate measured on stack terms specifically, with and without resume seeding. Overall word error rate will look acceptable and hide the failure.

Adversarial: prompt injection through speech and through code comments; instruction-bearing resume content.

Evaluation regression harness per §23.6.

Gaze validation per §17.6.

## 29. Delivery phases

| Phase | Scope | Exit criteria |
|---|---|---|
| 1. Foundation | Tenancy, RLS, roster import, SSO, roles, audit log | Cross-tenant isolation test passes |
| 2. Resume and content | Vision extraction, confirmation flow, question bank schema, first two stacks authored | Extraction accepted unmodified by 80% of pilot candidates |
| 3. Interview core | Stage machine, director, interviewer, InterviewState, transcript persistence. Typed input only | A full discussion interview completes end to end |
| 4. Voice | LiveKit transport, VAD gating, STT with seeding, semantic turn detection, TTS, barge-in | Time to first audio meets §9.2 on campus wifi |
| 5. Evaluation | Rubric engine, evidence spans, claim ledger, report generation, re-scoring | Calibration gates in §23.4 met |
| 6. Dashboard | Cohort analytics, triage queue, trend views, exports | A placement officer completes a cohort review unaided |
| 7. Coding | Monaco, data channel sync, Judge0, paste instrumentation, coding rubric | Six languages execute reliably under burst load |
| 8. Integrity | Event pipeline, diarization, attention checks, gaze data collection and fine-tuning, validation study | Gaze false-positive gate in §23.4 met |
| 9. Hardening | Failover, degradation ladder, spend caps, DPDP controls, accommodation path | Load and adversarial suites pass |

The dashboard precedes coding and integrity deliberately. A placement officer cannot be sold without it, and can be sold without either of the others.

Phase 8 depends on pilot data collected during phases 5 and 6. The gaze fine-tuning workstream should begin data collection as soon as consented pilot sessions are running, not when phase 8 starts.

## 30. Open decisions

| Decision | Why it matters | Owner |
|---|---|---|
| Target institution tier for the first ten customers | Tier-2 and tier-3 students are largely filtered at the online assessment stage before any interview. The product may be addressing a later bottleneck than the one those colleges have | Founder |
| Price per student per year | The §9.4 ceilings are derived estimates. They should be set from what a placement cell will actually pay, established by asking three TPOs | Founder |
| Whether to extend into online assessment readiness | Would address the dominant funnel bottleneck but opens a much larger build against established competitors | Founder |
| Accommodation policy owner | Required before integrity features ship | Unassigned |
| Whether self-service practice is monitored | Currently configurable and off by default. Monitoring voluntary practice suppresses the repeat usage the model depends on | Product |

## 31. Principal risks

| Risk | Mitigation |
|---|---|
| A confidently wrong technical score reaches a disputed case and discredits the deployment | Reference-answer comparison rather than unaided judgment; evidence spans on every score; report language that never asserts incorrectness; §23 gates |
| Speech recognition fails on stack terminology, corrupting everything downstream | Resume-seeded boosting; term-specific word error rate testing in week one, before the orchestrator is built |
| Gaze produces false positives at a rate that makes the feature indefensible | Zone classification rather than regression; per-session calibration with quality scoring; personal baselining; validation study before thresholds are set |
| Unlimited attempts exhaust the question bank within a cohort | Separate practice and assessment banks; parameterised variants; per-term rotation; authoring as a standing cost line |
| Cost per session exceeds what an institution will pay | VAD gating; caching; utterance caps; per-organization spend caps; cost as a release gate rather than a report |
| Interview-stage focus misses the real bottleneck for lower-tier institutions | Open decision in §30. Resolve by customer discovery before scaling sales |
| Regulatory exposure from monitoring minors | Date of birth at import; hard gate at session start; monitoring disabled without verifiable parental consent |

*End of Technical DPR v2.0*
