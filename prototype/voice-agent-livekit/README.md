# Voice Interview Prototype — Real Stack

Same goal as `prototype/voice-demo` (prove the voice round-trip works), but built on the actual
planned production stack from `PLAN.md` §7/§9/§10 instead of browser-only shortcuts:

| Piece | Prototype | Matches production? |
|---|---|---|
| Transport | Self-hosted LiveKit server (`--dev` mode, Docker) | Yes — same LiveKit, just self-hosted vs. managed |
| Voice agent runtime | LiveKit Agents (Python), separate process | Yes |
| VAD | Silero (local, free) | Yes |
| STT | Deepgram streaming (`nova-2`, `en-IN`), resume-seeded keyword boosting | Yes (Deepgram-class provider) |
| TTS | Deepgram Aura | Close — production would likely pair Deepgram STT with a dedicated Indian-English TTS voice (e.g. ElevenLabs); Aura used here to keep it a single, cheap provider |
| Turn detection | LiveKit's local semantic turn-detector model | Yes |
| LLM | Provider-switchable (`shared/llm_client.py`): OpenRouter free tier or AWS Bedrock, one env var | Yes — this **is** `LLMService` from `PLAN.md` §9, just scaled down (see the "Provider switch" section below) |
| Director/Interviewer | Two separate model calls, separate roles/models (`agent/director.py` vs the Interviewer's session LLM) | Yes — matches `PLAN.md` §9/§13's split; see "Director" section below |
| VAD gate | Client-side mic mute/unmute on an energy-threshold VAD (`vad-gate.js`) | Partial — real mechanism (mute during silence), simplified detector (energy threshold, not a trained model) |
| Resume ingestion | Text extraction (pypdf/python-docx) + LLM structuring | Close — production renders pages to images for a vision model instead (§10/§14) |
| Video proctoring | On-device MediaPipe face detection + head-pose heuristic, events-only upload, gaze episode aggregation, attention checks, screen capture state, gaze calibration, server-side pitch-based second-voice detection | Partial — real signal shape (events, not frames, no verdict) matches §13/§18/§22.1; the gaze zone itself is a rough head-pose proxy, not the trained iris-based classifier in §17.3, calibration is reinterpreted for that coarser classifier, and second-voice detection is a pitch heuristic, not real diarization |
| Persistence | Postgres (`shared/db.py`) — interview_sessions + turns only | Partial — real schema shape for what exists; single-session, no tenancy, unverified against a live DB (no Docker in this sandbox) |
| Evaluation | Standalone evaluator process (`evaluator/`), transcript -> LLM scoring -> app-side composite -> Postgres | Yes — matches PLAN.md §14's shape (evaluator excluded from the live loop by process boundary, not just convention); deterministic signals limited to what exists (no claim-ledger yet), no reference-answer bank behind correctness_within_stack |
| Coding | 🚧 **Backend only**: stage machine coding mode, self-hosted Judge0 (Python/JS, 1 hardcoded problem), separate coding_score. **Not built**: agent↔browser data channel, Monaco UI — see "Coding" section's "Still to do" | Partial — see the dedicated section below before assuming this works end to end |

## Stage machine (`agent/stage_machine.py`)

The interview moves through the **full DPR §6.2 discussion-only sequence**: warmup →
stack_fundamentals → deep_dive → scenario → wrap, instead of one open-ended conversation. Each
stage has its own objective and a time budget; transitions are driven by the Director (see below),
with the time budget as a ceiling/safety-net underneath it.

Stage lengths are env-configurable in `agent/.env` (`WARMUP_SECONDS`, `STACK_FUNDAMENTALS_SECONDS`,
`DEEP_DIVE_SECONDS`, `SCENARIO_SECONDS`, `WRAP_SECONDS`) and default to short values for fast manual
testing. Their DPR real-target values (120/900/540/180/60) sum to exactly 1800s — DPR §6.2's own
30-minute total — since discussion-only mode only replaces coding+walkthrough with stack_fundamentals
"of the same combined length"; every other stage keeps its coding-mode figure unchanged. Verified
directly: setting the env vars to those five DPR numbers and summing the resulting stages' budgets
gives exactly 1800.

**Deviation from `PLAN.md` §11, documented in `stage_machine.py`'s header:** `stack_fundamentals` and
`scenario` have no curated question bank behind them (that's a separate future module, PLAN.md §11's
"Question/Interview Engine") — their objectives instruct the interviewer to improvise generic,
stack-appropriate questions rather than retrieve resume-grounded or reference-answer-backed ones.
This is exactly the "confidently-wrong" failure mode DPR §15.2 warns about for unsupported stacks,
just applying more broadly here since there's no reference bank at all yet for any stack.

**A real correctness bug caught while designing this, not while testing it:** with three `scored`
stages now (stack_fundamentals, deep_dive, scenario) instead of one, the escalation state
(`difficulty_level`, `consecutive_failures_at_level`, `ceiling_reached`) needed to reset on every
stage transition — otherwise a ceiling recorded in `stack_fundamentals` would permanently block
`deep_dive` and `scenario` from ever escalating at all, since `record_answer_quality()`'s guard
checks `ceiling_reached` globally, not per-stage. Added `_reset_escalation()`, called from both
`advance()` and `jump_to_wrap()`.

**Verified:**
- The full 5-stage transition sequence, refusing to advance past `wrap`.
- The escalation-reset fix specifically, and not just that it runs: drove `stack_fundamentals` to a
  recorded ceiling, advanced into `deep_dive`, confirmed `difficulty_level`/`ceiling_reached` reset,
  then confirmed escalation **actually re-activates** (a strong answer increments the level again) —
  the exact failure this fix prevents, not just "no exception was raised." Repeated across a second
  transition (`deep_dive` → `scenario`) to confirm it's not a one-time fluke.
- A full end-to-end run through the **real default 5-stage list** (not hand-rolled test stages):
  warmup → stack_fundamentals (escalating to level 4) → deep_dive (confirmed reset to level 1) →
  scenario → wrap → full session completion, all through the actual `on_user_turn_completed` hook.

## Director (`agent/director.py`)

Stage transitions are no longer time-only. On every candidate turn, a separate, cheap LLM call (a
different, smaller free OpenRouter model than the interviewer's — `DIRECTOR_MODEL` vs
`OPENROUTER_MODEL`) decides `probe | advance | clarify | wrap`, per DPR §12.1/§13.2:

- **`advance`** moves to the next stage immediately, regardless of remaining time budget.
- **`wrap`** jumps straight to the final `wrap` stage, skipping anything in between (candidate
  seems done or distressed).
- **`probe`** / **`clarify`** keep the current stage, but the decision is fed back into the
  interviewer's instructions for its next reply (`DIRECTOR_GUIDANCE` in `agent.py`) — so the
  Director doesn't just gate transitions, it actually shapes what the interviewer does next turn.
- The **time budget still applies as a ceiling**: if it elapses, the stage advances anyway even if
  the Director wants to keep probing — a stage can never run forever regardless of what the
  Director decides.
- The Director call **never blocks the turn loop** — any failure (missing key, timeout, malformed
  JSON, an invalid decision value) falls back to `probe`, logged, not raised.

**Verified without a real API key:**
- Missing-key fallback returns `probe` with `fallback=True`, doesn't raise.
- JSON parsing tested via a mocked HTTP transport against 5 cases: clean JSON, markdown-fenced JSON
  (free models routinely ignore "no fences" instructions), an invalid `decision` value, malformed
  JSON, and an HTTP 500 — all five resolve to a safe decision, none raise.
- Full wiring tested by mocking `get_director_decision` itself and driving `on_user_turn_completed`
  through 5 scenarios: a normal `advance`, a `probe` that correctly injects guidance text without
  changing stage, a `wrap` from `warmup` that correctly skips `deep_dive` entirely, the time-budget
  ceiling firing even when the Director says `probe`, and an `advance` requested while already on
  the last stage (confirmed it doesn't crash or double-advance past the end).

**Not verified:** real model output quality (does a real free model actually return sensible
`probe`/`advance` decisions for a real answer?), and the DPR §12.1 <350ms latency target —
`DirectorDecision.latency_ms` is measured and logged specifically so this can be checked honestly
once you have a real API key, rather than assumed.

## Escalation (`InterviewState.record_answer_quality`, DPR §6.3)

Within any `scored` stage (`stack_fundamentals`, `deep_dive`, `scenario` — originally just
`deep_dive` before the full stage set landed), the Director's decision carries a second field,
`answer_quality` (`strong | weak | n/a`, meaningful only when `decision="probe"`), and it actually
drives difficulty. Escalation state resets fresh at the start of each of these three stages — see
the Stage machine section above for why that reset is load-bearing, not just tidy.

- A **strong** answer escalates `difficulty_level` by 1 and resets the failure counter.
- A **weak** answer holds the level and increments `consecutive_failures_at_level`.
- **Two consecutive weak answers at the same level** records `ceiling_reached` (one level below
  where they started failing) and **ends the stage's probing immediately** — the stage advances to
  `wrap` on the spot, regardless of what the Director's raw `decision` field said.

**Deviation from DPR §6.3, documented in `record_answer_quality()`'s docstring:** the DPR describes
stepping back down and closing the stage *on one more question they can answer* before moving on.
This phase skips that softening step and ends the stage immediately once the ceiling is recorded —
directionally correct (stops escalating, records the ceiling, ends the probing) but doesn't insert
that one extra answerable question first.

**Verified:**
- Direct unit test of `record_answer_quality()` against a `strong, strong, strong, weak, weak`
  sequence: escalates 1→2→3→4 on the three strong answers, holds at 4 through the first weak
  answer, and on the second consecutive weak answer correctly records `ceiling_reached=3` (one
  level below 4) and returns the ceiling-hit signal — exactly once, with further calls confirmed
  as no-ops. Also confirmed it's a no-op in unscored stages (warmup/wrap).
- `answer_quality` JSON parsing: valid `strong`/`weak`, a missing field (defaults to `n/a`), and an
  invalid value (also defaults to `n/a`, doesn't crash or propagate garbage into the state machine).
- The full sequence run through the **actual `on_user_turn_completed` hook** (not a bypass): three
  mocked "strong" turns escalate to level 4 while staying in `deep_dive` with "ask HARDER" guidance
  injected each time; a mocked "weak" turn holds at level 4 with "SAME level" guidance; a second
  consecutive "weak" turn correctly records the ceiling and the stage **automatically advances to
  `wrap`** without the Director needing to separately say `advance`.

## Session completion (`InterviewerAgent._complete_interview`)

Before this phase, reaching `wrap` didn't actually end anything — the agent sat there indefinitely
waiting for a candidate turn that would never meaningfully arrive, since nothing disconnected the
room or marked the session done. Now, once in `wrap`, either its own time budget elapsing OR the
Director deciding the candidate is finished (`decision in ("advance", "wrap")`) triggers real
completion: the interviewer generates a brief goodbye, **waits for it to actually finish playing**
(`SpeechHandle.wait_for_playout()` — not just start), then calls `JobContext.shutdown()` to end the
LiveKit job cleanly. A `self._completed` guard stops any stray extra turn from re-triggering it.

**Known limitation, stated plainly:** completion doesn't write anything anywhere — there's no
database in this prototype, so "complete" currently means only "the LiveKit job ends, observable in
logs." No `interview_sessions` row, no status field, nothing for another system to query.

**Verified with 4 scenarios**, all through the real `on_user_turn_completed` hook with a fake
session/context (no real LiveKit room needed):
1. Director says `advance` while already in `wrap` → completes, the closing line's playout is
   actually awaited (not just fired-and-forgot), and `ctx.shutdown(reason="interview_completed")`
   is called with the right reason.
2. A second turn after completion does **not** re-invoke the Director at all — confirmed by
   asserting the mocked Director function was never called, not just that state didn't change.
3. `wrap`'s own time budget elapsing forces completion even when the Director says `probe` — a
   candidate can't talk their way past the session's actual end.
4. The negative case: still in `wrap`, time not elapsed, Director says `probe` → correctly stays
   open, `shutdown` is never called.

Also re-ran the escalation regression suite from the previous phase against the new
`InterviewerAgent(state, ctx)` signature (it now takes the job context) and caught my own test setup
mistake along the way: the first regression run "failed" because I forgot to start the state in
`deep_dive` — escalation correctly no-ops in the unscored `warmup` stage, exactly as designed, so
nothing had actually broken. Fixed the test, and added one more check while at it: arriving at `wrap`
via a ceiling-hit does **not** itself trigger completion in the same turn — completion needs its own
independent advance/wrap/timeout signal once already there, so the interviewer always gets to say
something in `wrap` before the session can end.

## Client-side VAD gate (`server/static/vad-gate.js`, DPR §9.4/§11.2)

The candidate's microphone now **mutes during silence** and unmutes the instant speech resumes —
DPR's own words: this is "the mechanism that makes unlimited attempts affordable," turning a
30-minute session into ~13 minutes of billed STT. A muted LiveKit track stops sending real audio
over the wire, so nothing reaches the agent's Deepgram STT during silence — that's what makes it
free, not just quieter. A live badge next to "Join Interview" shows 🎤 live / 🔇 muted so you can
watch it react in real time.

**Deviation, documented in the file's header:** this is a simple RMS-energy threshold with a
hangover window (bridges brief pauses mid-sentence so a sentence doesn't choppily mute/unmute
between words), **not** a trained VAD model. The agent-side pipeline already runs Silero VAD
server-side for turn detection — this client gate is deliberately simpler and cheaper, since its
only job is "is there enough signal to be worth sending," not "is this precisely speech vs. noise."
DPR §11.6 explicitly requires VAD tuned against mechanical keyboards in a shared lab — a bare energy
threshold **will** mistrigger on loud typing. Treat this as proof that gating saves the intended
cost, not a production-grade detector.

**Verified:**
- The decision logic (`EnergyVadGate`, `rmsOf`) is split out as pure functions with zero audio/DOM
  APIs, specifically so it's fully unit-testable — 14 assertions across 4 scenarios (basic RMS math,
  start/end transitions, no-repeat-firing across many sustained frames, and the important one: a
  simulated sentence with brief natural pauses stays gated "speaking" throughout instead of flapping
  mute/unmute between every word).
- The wiring function (`attachVadGate`, which touches `AudioContext`/`MediaStream`/LiveKit's track
  `mute()`/`unmute()`) is **not** unit-tested — it can't be without a real mic and LiveKit connection
  — but every API call it makes was individually confirmed against the actual loaded `livekit-client`
  library in a real browser: `Track.Source.Microphone` resolves correctly,
  `localParticipant.getTrackPublication` exists, and `LocalAudioTrack.prototype` has both `mute()`
  and `unmute()`. That's the difference between "I assume this API exists" and "I checked" — the
  riskiest assumptions in the untestable path are the ones actually confirmed.
- The page loads with zero console errors after adding the new import/wiring.

**Not verified:** the gate actually muting/unmuting a real track during a real conversation — that
needs Docker + a live LiveKit room + an actual microphone, none of which exist in this sandbox.

## Resume-seeded STT vocabulary boosting (`agent/stt_vocab.py`, DPR §11.3)

The candidate's declared stack, skills, and every project's listed technologies are now passed to
Deepgram as keyword-boost terms (`deepgram.STT(keywords=build_stt_keywords(resume))`), layered over
a small static CS-fundamentals list every session needs regardless of stack. DPR calls this "the
highest-value item in the voice design" — its own example of the failure it targets: "Redis becomes
readies, Kubernetes becomes cubernetties, NumPy becomes numb pie."

**Compatibility, verified not assumed:** Deepgram's `keywords` boosting only works with
Nova-1/Nova-2/Enhanced models — NOT Nova-3, which uses a different `keyterm` prompting mechanism.
Confirmed by reading the installed `livekit-plugins-deepgram` package's own validation function
(`_validate_keyterm` raises `ValueError` if `model.startswith("nova-3")` and `keywords` is given).
This agent's STT already uses `model="nova-2"`, so no conflict.

**A real bug caught by testing, not review:** the first version just concatenated resume terms and
the static list, so a term appearing in both (e.g. "Kubernetes," on both the candidate's skill list
*and* the static CS-fundamentals list) ended up duplicated — once at the high resume-priority
intensity, once at the low static intensity. Fixed to build one dict where resume terms are
inserted first and static terms are only added if the candidate didn't already claim that term
themselves. My first fixed-up test then hid a *second* instance of the same overlap ("Docker," also
in both lists) by accident — an assertion loop that skipped Kubernetes specifically didn't
generalize to any other overlapping term. Rewrote the test to check the overlap rule generically
rather than list specific terms to skip.

**Verified:**
- Term extraction and deduplication logic, directly: stack-phrase splitting (`"Python/Django"` →
  `["Python", "Django"]`, `"MERN"` stays one term), skills, and every project's technologies are
  collected, deduplicated across all three sources, and every resume-claimed term ends up at the
  high intensity even when it also appears in the static list — with zero duplicate entries in the
  final list.
- `deepgram.STT(keywords=...)` actually accepts the constructed list without raising, for both a
  populated resume and the empty-resume (static-only) case.
- Full escalation/session-completion regression suite re-run clean after this wiring.

**Not verified:** whether boosting these specific terms actually reduces word-error-rate on real
audio — that needs the WER test DPR §28 describes ("with and without resume seeding"), which needs
a real audio pipeline this sandbox doesn't have.

## Provider switch (`shared/llm_client.py`)

Every LLM call in this prototype — Director, Interviewer, and resume extraction — now goes through
one shared module. Switching from testing to production is **one env var**:

```
LLM_PROVIDER=openrouter   # default — free, testing, no AWS account needed
LLM_PROVIDER=bedrock      # production — AWS Bedrock, per PLAN.md §9 / project memory
```

Nothing in `agent.py`, `director.py`, or `server/main.py` changes either way — they all call
`llm_client.complete(role, prompt)` (Director, resume extraction) or `llm_client.build_chat_llm(role)`
(Interviewer, which needs a LiveKit streaming LLM object, not raw text). Per-role model IDs resolve
independently of provider (`DIRECTOR_MODEL`, `INTERVIEWER_MODEL`, `RESUME_EXTRACTION_MODEL` — see
`.env.example`), so Director stays "cheapest reliable small model" and Interviewer stays "fast
mid-tier" on *either* provider, matching the DPR §12.1 role table rather than just swapping one model
ID everywhere.

**Bedrock uses `aiobotocore` (not plain `boto3`)** — deliberately, to reuse the exact dependency
`livekit-plugins-aws` already needs for the Interviewer's streaming LLM, rather than adding a second
AWS SDK. This was a real bug caught during testing: an initial version used plain `boto3` for the
Director/resume-extraction calls, which pinned a `botocore` version that conflicted with
`aiobotocore`'s pin and broke the install. Switched to `aiobotocore`'s async `create_client` +
`converse()` (Bedrock's model-agnostic API — works across Anthropic/Meta/Amazon/etc. on Bedrock,
same "swap the model ID, not the code" property as the OpenRouter path) and the conflict disappeared.

**Verified without real AWS credentials:**
- Flipping `LLM_PROVIDER` between `openrouter`/`bedrock` correctly resolves different model IDs per
  role, *and* correctly returns a different LiveKit plugin class for the Interviewer
  (`livekit.plugins.openai.llm.LLM` vs `livekit.plugins.aws.llm.LLM`) — confirmed by actually
  constructing both and checking their types, not just reading the branch logic.
- The Bedrock Converse API request/response shape (`_complete_bedrock`) tested against a mocked
  `aiobotocore` client — confirmed the request matches AWS's documented shape and the response
  parsing extracts the right field.
- The Director's full decision flow (prompt → call → JSON parse → `DirectorDecision`) re-run
  end-to-end on the mocked Bedrock path, not just OpenRouter.
- Selecting `LLM_PROVIDER=bedrock` before `aiobotocore`/`livekit-plugins-aws` are installed fails
  gracefully (falls back to `probe`, logged) rather than crashing — same non-blocking principle as
  every other failure mode in this prototype.
- Fixed a real usability bug caught in testing: an empty `OPENROUTER_API_KEY` used to surface as an
  opaque httpx header error ("Illegal header value b'Bearer '") instead of a clear message — added
  an explicit upfront check.

**Not verified:** an actual Bedrock account/model invocation (no AWS credentials in this environment)
— what's confirmed is that the code path is reachable, correctly shaped, and fails safely if
misconfigured, not that a real Claude-on-Bedrock response round-trips correctly.

## Resume-grounded questions

Upload a **.pdf or .docx** resume on the landing page before joining. The server extracts raw text
(`pypdf` for PDF, `python-docx` for DOCX), sends it to the LLM with an extraction prompt to pull out
projects/skills/declared stack as JSON, and shows you that extraction before you join. The voice
agent fetches this context at session start and grounds its opening question — and is instructed to
keep grounding follow-ups — in the candidate's actual projects, per `PLAN.md` §10/§11.

**Deviation from `PLAN.md` §10/§14, on purpose, documented in `agent/agent.py` and `server/main.py`:**
production renders resume pages to *images* and sends them to a vision-capable model specifically
because multi-column/Canva-style resumes break text extraction. This prototype extracts *text*
instead — much faster to stand up, no vision-model dependency, but it will mangle exactly the resume
layouts the DPR calls out. Good enough to prove "the interviewer asks about your real projects";
not a stand-in for the real pipeline's accuracy claim. Also: no candidate-confirmation step (§14
makes that mandatory in production), single in-memory resume slot (one candidate at a time, lost on
restart), and no `.pdf`/`.docx` content-hash caching.

Other accepted-format note: anything other than `.pdf`/`.docx` is rejected with a 400 before any
extraction is attempted (checked by both filename and a byte-signature sniff, so a mislabeled file
still gets caught).

## Video proctoring

Click "Start Monitoring" before joining to turn on camera-based proctoring (`server/static/proctoring.js`).
Everything runs client-side — camera frames never leave the browser, only discrete events do:

| Event | How it's detected | Reliability (per DPR §17.2) |
|---|---|---|
| `focus_loss` / `focus_regained` | `visibilitychange` | High, deterministic |
| `paste_event` | `paste` listener, logs char count only | High, deterministic |
| `face_absent` / `face_reacquired` | MediaPipe face count == 0 | High |
| `second_face_detected` | MediaPipe face count >= 2 | High |
| `gaze_zone_change` | Head-pose heuristic from MediaPipe's facial transformation matrix | **Approximated** — see below |

Events batch client-side and POST to `/api/proctoring/events` every 4s; the page also renders its
own live timeline so you can see what would be sent without waiting on the network tab. **No code
path anywhere combines these into a score or verdict** — that mirrors the DPR's hardest proctoring
non-goal (§4, §17.1), not a detail I trimmed for time.

**Deviation from `PLAN.md` §13/DPR §17.3, documented in `proctoring.js`'s header:** `gaze_zone_change`
is a yaw/pitch estimate from MediaPipe's head-pose output, not the trained iris-based zone classifier
the DPR specifies. The DPR itself rates head pose alone as a **low-to-medium reliability** signal
("normal while thinking," §17.2) — this prototype leans on it exclusively, with unturned thresholds,
so treat it as a proof that the event pipeline works, not as a working gaze detector. Also missing:
per-session calibration/quality scoring, personal baselining against the candidate's own warm-up,
second-voice diarization, and gaze-vs-keystroke cross-referencing during coding — none of which
exist in this prototype (there's no coding block here at all).

**Verified without a real camera:** loaded the page in a real browser and confirmed no console
errors from the MediaPipe module/WASM/model loads, confirmed `getUserMedia` failure is caught and
shown as "camera unavailable — interview can proceed unmonitored" rather than crashing or blocking
the join flow, and confirmed a synthetic paste event round-trips end-to-end: detected client-side →
rendered in the on-page log → flushed to the server → retrievable via `GET /api/proctoring/events`.
**Not verified: real face/gaze detection against an actual webcam feed** — the sandbox this was
built in has no camera. Try it with your camera and expect to tune the yaw/pitch thresholds in
`classifyZone()`.

### Gaze episode aggregation (`server/gaze_aggregation.py`, DPR §17.7)

The raw `gaze_zone_change` log is now aggregated into actual **episodes** — `GET
/api/proctoring/gaze-episodes` groups consecutive same-zone events into `{zone, start_ts, end_ts,
duration_ms, mean_confidence, ongoing, flagged}` blocks, flagging any off-screen/face-absent episode
lasting ≥3s, plus a session `aggregate` (flagged count, total flagged duration, breakdown by zone).
Pure function, no DB — production would compute this the same way, just async into a
`gaze_episodes` table (`PLAN.md` §5) instead of on-demand over an in-memory list.

**Deviation, documented in the module docstring:** `mean_confidence` is a placeholder `1.0` for
every episode — the current zone heuristic doesn't produce a real per-frame confidence the way a
trained classifier would. When that classifier exists, its confidence slots into this same field
unchanged; the aggregation logic doesn't need to change.

**Verified:**
- Direct unit test with synthetic events covering the exact edge cases that matter: a short 2s
  off-screen glance correctly stays unflagged, a 5s one correctly gets flagged, a non-gaze event
  (`paste_event`) in the same stream is correctly ignored, and the trailing episode with no
  subsequent zone-change event is correctly marked `ongoing` with `end_ts: null`.
- Re-verified through the **real HTTP endpoint** (not just the unit test) — including catching a
  transient startup-race issue in this environment (the first connection attempt right after
  `uvicorn` binds can fail here) that looked like a code bug (negative duration) but wasn't: it was
  fabricated test timestamps set hours ahead of the sandbox's real clock. Re-tested with timestamps
  anchored to the real clock and confirmed the `now`-dependent "ongoing episode" duration
  calculation is correct.

### Attention checks (`server/static/proctoring.js`, DPR §18)

A "Run Baseline Check" button records one untimed practice click (personal reaction-time
reference), then real checks schedule themselves automatically: 2-4 per session, randomized
intervals, never in the first two minutes, a small target at a random position, 3-5s window. One
miss gets a free retry at a longer window before anything is recorded — only a miss on *both*
attempts counts. Output is latency + a miss flag only, never pass/fail, never part of any score
(`GET /api/proctoring/attention-checks` for the summary).

**Deviation, documented in `proctoring.js`'s "Attention checks" section:** DPR §18 places challenges
at turn boundaries only, never mid-answer. This prototype's proctoring code runs independent of the
voice agent process with no live signal about turn boundaries, so challenges here fire on
randomized intervals only — directionally faithful but can in principle land mid-answer, which the
real design explicitly avoids.

**Verified live in a real browser** (not just unit tests) via a `?fast_attention_checks` URL flag
that shortens the timing for testing without changing production defaults:
- Baseline click correctly renders a target, measures latency, records the event, and updates the UI.
- The full miss→retry→miss tolerance rule fired for real: a challenge I let time out was NOT
  recorded as a miss on the first timeout — only after the retry window (extended by 2s) *also*
  elapsed did it log `missed: true`. Confirmed for 4 consecutive challenges.
- Scheduling correctly capped itself at the randomly-chosen total (4, within the 2-4 planned range)
  and did not present a 5th.
- The server-side aggregation correctly handled the all-missed edge case
  (`mean_latency_ms: null` instead of a division-by-zero) — not something I deliberately set out to
  test, it fell out of the real browser run and confirmed the code handles it.
- One coordinate-mapping quirk surfaced during testing: the browser automation tool's screenshot-based
  click coordinates didn't line up with the actual CSS pixel position of the target on this
  particular page (devicePixelRatio 1.25) — worked around by dispatching a real `MouseEvent`
  directly on the element for verification purposes. Not a bug in the attention-check code itself;
  flagged here in case it's relevant if you test with other automation tooling.

### Screen capture state (`server/static/proctoring.js`, DPR §22.1)

A "Share Screen" control now actually exists — previously the `screen_capture_*` event names were
just a design note, nothing in the code ever called `getDisplayMedia()`. Four event types, mapped
deliberately (browsers don't cleanly distinguish all of DPR's named cases, documented rather than
papered over): `screen_capture_denied` (permission prompt declined), `screen_capture_started`
(resolves), `screen_capture_stopped` (candidate clicks our own Stop control — deliberate),
`screen_capture_track_ended` (the track's native `ended` event fires *without* us having requested
the stop — the browser's own sharing indicator was used, or the shared window/tab closed; browsers
don't expose a separate "permission revoked mid-share" signal beyond this one).

**Verified live in a real browser:** clicked "Share Screen," the browser's actual permission gate
was reached (confirmed separately that `getDisplayMedia` exists and is callable in this browser, so
the result wasn't a missing-API fallback), the prompt was declined, and `screen_capture_denied` with
`{"error": "NotAllowedError"}` was logged, rendered in the timeline, flushed to the server, and
retrievable via `GET /api/proctoring/events` — full round-trip, same as the paste-event test earlier.
The button correctly re-enabled for retry, and the status message read exactly as written: "Screen
share declined — interview can proceed regardless," never blocking anything.

**Not verified:** the `started`/`stopped`/`track_ended` paths — this sandbox has no real screen to
share, so permission was never actually granted. The denial path is real evidence the wiring reaches
the browser API correctly; the success path is unverified until tried with a real screen-share grant.

### Gaze calibration (`server/static/proctoring.js`, DPR §17.3)

A "Run Calibration" control shows 5 points in sequence (center + 4 corners, ~4s each, ~20s total —
the low end of DPR's stated 20-30s window) and produces a per-session `calibration_quality` score.
Below a 0.7 threshold, every subsequent `gaze_zone_change` event is tagged `calibration_reliable:
false` instead of being trusted silently, per DPR §17.3.

**Reinterpreted for this prototype's classifier, documented rather than silently approximated:** DPR
describes calibrating a fine-grained gaze-to-screen-coordinate *regressor* — point-by-point spatial
accuracy. This prototype's zone classifier is a coarse head-pose heuristic that only distinguishes
on-screen vs. off-screen, not *where* on-screen — so a literal spatial-accuracy calibration doesn't
map onto it. What's measured instead, honestly: every one of the 5 points sits somewhere on the
visible screen, so a working setup should read `on_screen` with a face detected at all five.
`calibration_quality` = the fraction of sampled frames, across all 5 points, that actually did.
Low quality surfaces the real problems DPR cares about here (lighting, face-detection dropouts,
badly-tuned thresholds) without validating spatial precision the way a real regressor's calibration
would.

**Verified:**
- `computeCalibrationQuality()` — the pure aggregation function, split out the same way
  `EnergyVadGate` was — tested with 6 scenarios/12 assertions: perfect calibration, total failure,
  exactly at the 0.7 threshold (confirmed `>=` not `>`), just below it, mixed per-point quality
  aggregating correctly across all 5 points (not just one), and the zero-samples edge case
  returning `0` rather than `NaN` from a division by zero.
- One test-harness snag worth naming: `proctoring.js` reads `location.search` at module load time
  (for its test-mode flags), which doesn't exist in plain Node. Setting `globalThis.location`
  *before* the `import` line didn't work — static `import` statements are hoisted and evaluate
  before any other top-level code in the same file, regardless of source order. Fixed by using a
  dynamic `await import()` after the shim assignment instead. Noted here because it's a genuinely
  easy trap: the naive fix looks correct by source order and fails anyway.
- Live in a real browser (`?fast_calibration` shortens the ~20s to a few seconds for testing): the
  camera-denial path was exercised for real — `gaze_calibration_skipped` with the actual browser
  error name logged, rendered, and confirmed retrievable via `GET /api/proctoring/events`; the
  button correctly re-enabled for retry rather than getting stuck.

**Not verified:** the actual 5-point sampling loop against a real camera — same sandbox limitation
as every other camera-dependent feature here.

## Second-voice detection (`agent/diarization.py`, DPR §17.2)

DPR calls this "the realistic campus cheating method, and nearly free" — a background task in the
voice agent process now extracts pitch (F0) from the candidate's audio via a lightweight
autocorrelation estimator, and periodically checks whether the session's accumulated pitch samples
cluster into two well-separated registers. If they do, it POSTs `second_voice_suspected` to the
same proctoring events endpoint the browser already batches into — same event pipe, same "never a
verdict" principle, just sourced from the server side instead of the client.

**Deliberately not real diarization, stated plainly:** DPR's "nearly free" framing pointed toward
something lightweight rather than a heavy pretrained speaker-embedding model, so this uses a simple
gap-based bimodality check over pitch samples instead. **Explicit limitation:** it cannot distinguish
two speakers with similar vocal pitch (e.g. two people of the same sex/age register) from one
speaker with natural intonation variance — false negatives on a same-register second voice are the
expected failure mode, not a bug to chase down later.

**A real bug caught by checking the actual API, not assuming it:** the first draft of the VAD-event
handling loop skipped `START_OF_SPEECH` events and checked `hasattr(event, "frames")` — reading the
installed `livekit-agents` package's own `VADEvent`/`VADEventType` source showed `frames` is *always*
present (just sometimes empty), and that `INFERENCE_DONE` + `speaking=True` is the actual "here's a
periodic chunk of confirmed speech" signal, not something inferred from event type by exclusion.
Fixed before ever running it, the same way the escalation-reset bug was caught at design time in
the stage-machine phase — by reading real definitions, not by trial and error.

**Verified:**
- `estimate_pitch_autocorrelation()` against **synthetic sine waves at known frequencies** (110Hz,
  150Hz, 200Hz, 250Hz) — every one estimated within 0.3% error. Also confirmed silence returns
  `None` (not a garbage frequency) and white noise returns `None` (no false periodicity detected).
- `detect_bimodal_pitch()` against realistic scenarios: a single speaker's natural pitch variance
  (~140-165Hz) correctly stays **not** bimodal; two distinct registers (~110-130Hz and ~210-230Hz,
  15 samples each) correctly **are** flagged bimodal; a large gap with only 2 outlier samples on one
  side is correctly **not** flagged (avoids a false positive from stray noise); too few total
  samples correctly refuses to judge rather than guessing.
- `PitchWindow`'s rolling-window aging logic — samples older than the 60s window correctly drop off.
- `monitor_second_voice()`'s early-exit path — called with a room that has no remote participants,
  confirmed it returns cleanly (logged, no exception) rather than crashing, which is as much of this
  function as can be exercised without a real LiveKit room and real audio.
- Full 5-stage voice-module regression suite re-run clean after wiring this in as a background task.

**Not verified:** the live audio pipeline against a real room — subscribing to a real remote track,
feeding real frames through Silero VAD, and confirming a real second voice actually gets flagged.
That needs a live LiveKit connection and two real speakers, neither available in this sandbox.

## Persistence (`shared/db.py`, `shared/schema.sql`, PLAN.md §5 scoped way down)

Every turn — candidate and interviewer both — now gets written to Postgres, via a single
`conversation_item_added` session-event listener in `agent.py` rather than trying to reconstruct
the interviewer's replies from somewhere else. This exists for one reason: a transcript has to be
stored *somewhere* before anything can evaluate/score it, and until this phase, nothing was.

**Scoped deliberately tight, not a general "add a database" pass:** only `interview_sessions` and
`turns` exist (see `schema.sql`). No organizations/tenancy/RLS/candidates table — that's real,
separate "Foundation" work (PLAN.md §1) this phase is explicitly not doing. `server/main.py`'s
in-memory `resume_context` and `integrity_events` stores are **not** migrated here either; they
aren't blockers for evaluation, so migrating them isn't bundled in just because a database now
exists. `session_id` is generated locally by the agent (`uuid4`) — it is **not** threaded from the
browser's token request, since nothing in this prototype currently carries a session identity from
`POST /api/token` through to the agent process. One agent run = one session, same single-session
assumption the resume/proctoring stores already made.

**Verified without a live database** (no Docker daemon running in this sandbox, no local Postgres
binary either):
- Every query was checked against asyncpg's **actual installed API** (`create_pool`/`Pool.execute`/
  `Pool.fetch` signatures) before being written, not assumed from memory.
- The pool lifecycle (`get_pool()` reuses a singleton, `close_pool()` resets it) and every write
  function's argument count/order/serialization, tested against a mocked pool: `create_session`
  correctly JSON-serializes the resume snapshot, `insert_turn` passes all 9 fields in the right
  order, `complete_session` and `get_session_transcript` pass the right session_id.
- The turn-filtering logic (`extract_turn_text`) pulled out as a **pure function** specifically so
  it's testable without a running `AgentSession` — verified against real `llm.ChatMessage` objects
  covering all 4 roles: `user`→candidate, `assistant`→interviewer, `system`/`developer` (our own
  instruction updates) correctly skipped rather than persisted as fake turns, empty text skipped,
  and a non-`ChatMessage` item (the `AgentHandoff` case the event type allows) handled without
  crashing.
- Full 5-stage voice-module regression suite re-run clean, now also confirming `db.complete_session`
  is called with the correct `session_id` at completion.

**Not verified:** actual SQL execution against a live Postgres instance. The API shapes are
confirmed correct; whether the queries actually run and the data comes back right needs
`docker compose up` and a real connection, which this environment can't provide. Try it for real
before trusting this beyond "the code is structurally sound."

## Evaluation (`evaluator/evaluate_session.py`, DPR §19/§21, PLAN.md §14)

The single biggest gap this prototype had — a completed interview leaving nothing scored behind —
is closed. `evaluator/` is a **standalone script/process**, deliberately never imported by
`agent.py`: this makes DPR §7.2's hardest rule ("the evaluator must never participate in the live
interview loop") structurally true rather than a runtime convention someone could accidentally
violate — the evaluation code doesn't exist in the voice-agent process's dependency tree at all.

```bash
cd evaluator
pip install -r requirements.txt
cp .env.example .env   # same LLM_PROVIDER switch as agent/server, plus DATABASE_URL
python evaluate_session.py <session_id>       # evaluate one session and exit
python evaluate_session.py --watch            # poll for newly-completed sessions, evaluate as they land
```

Reads the transcript straight out of Postgres (`db.get_session_transcript`, built in the persistence
phase specifically for this), computes deterministic signals from the turns themselves (per-stage
ceiling level — everything DPR §19.5 calls "deterministic" that this prototype's schema can actually
supply), calls the evaluator LLM role for the judged dimensions, computes `core_composite`
**app-side** (equal-weighted mean of the 4 cross-stack dimensions, excluding
`correctness_within_stack` — PLAN.md §14's formula), and persists as a new `evaluations` row.
Re-running on the same session_id doesn't overwrite — it inserts a new row and flips `is_current`,
the exact mechanism DPR §21 re-scoring needs.

**Honestly limited, stated in the module docstring rather than glossed over:**
- Deterministic signals are only per-stage ceiling level — no coding-block signals (no coding module
  exists yet) and no claim-ledger inconsistency checks (no claim ledger exists yet either).
- No curated reference-answer bank exists for `stack_fundamentals`/`scenario` questions, so
  `correctness_within_stack` has nothing authoritative to compare against — the prompt explicitly
  tells the model to hold a lower confidence on that one dimension for exactly that reason, rather
  than silently producing a number that looks as trustworthy as the other four.
- Evidence spans point at `turn_index`, not character offsets within a turn — coarser than DPR
  §22.1's `start_char`/`end_char`, but still a real, checkable pointer into the transcript.
- No prompt/rubric *registry* — `prompt_version` is a content hash of the prompt template computed
  at import time. Real re-scoring support without a full versioned-artifact database table.
- The `--watch` loop is a crude polling stand-in for a real queue-based worker (PLAN.md §3's
  Celery-based `apps/workers`), good enough to demonstrate "a worker discovers completed sessions
  independently," not a production queue.

**Verified thoroughly — this is the most heavily unit-tested module in the prototype**, since its
correctness (a wrong composite formula, a validation gap letting bad data through) directly
undermines the DPR §2 commercial claim:
- `compute_deterministic_signals`: per-stage ceiling/turn-count aggregation, confirmed the unscored
  `warmup` stage is correctly excluded.
- `validate_evaluation_response`: **10 scenarios** — a complete valid response, every individual
  missing/malformed field (missing key, wrong type, unknown dimension name, a missing required
  dimension named in the error message), out-of-range levels (0, 6, `3.5`, `"3"`, `None`) and
  confidences (`-0.1`, `1.1`, `"high"`) all rejected, and critically, the **boundary values**
  (level 1, level 5, confidence 0.0, confidence 1.0) all correctly *accepted* — a schema gate that
  rejects too aggressively is as much of a bug as one that's too permissive.
- `compute_core_composite`: confirmed order-independence, the zero-cross-stack-dimensions edge case
  returns `0.0` (not a `ZeroDivisionError`), and most importantly — **`correctness_within_stack` is
  excluded even when its value would visibly change the result if it leaked in**, not just "the
  formula looks right by inspection."
- `build_evaluator_prompt`: confirmed the declared stack, transcript content, turn indices, all 5
  dimension names, and the non-assertive-language instruction all actually appear in the rendered
  prompt — and that a missing declared_stack degrades to `"unknown"` instead of crashing.
- **Full `evaluate_session()` flow**, mocked LLM + mocked DB, covering: the happy path (confirmed the
  persisted composite genuinely excludes `correctness_within_stack`, confirmed `db.create_evaluation`
  is called with the right session_id/composite/status, confirmed all 5 dimension_scores persisted);
  malformed JSON on both attempts (status=`failed`, `core_composite=None` — not a fake `0.0` —, zero
  scores persisted); schema-invalid on both attempts (same correct failure handling); and **recovery
  on retry** (first attempt garbage, second attempt valid → exactly 2 attempts made, ends
  `complete`) — confirming the retry logic doesn't just exist but actually recovers when it should.
- The two precondition guards (nonexistent `session_id`, a session with zero persisted turns) both
  raise a clear `ValueError` rather than silently calling the LLM on nothing or crashing obscurely.

**Not verified:** an actual LLM call and actual SQL execution against live infra — same sandbox
limitation as every other external-service integration in this prototype. Every scrap of *logic* is
tested; the wiring to real services is structurally sound but unconfirmed live.

## Coding (DPR §16, PLAN.md §12) — backend, data channel, and Monaco UI all built

The backend, the agent↔browser data channel, and the Monaco frontend are all now built and
structurally tested — see the dedicated "Data channel + Monaco frontend" section below for what
was added on top of the backend-only state this section used to describe, and for the one DPR
§11.5 trigger that's still deliberately not implemented.

### Stage machine: coding mode (`agent/stage_machine.py`)

`build_default_stages(mode=...)` now takes a `mode` param: `"discussion"` (default, unchanged from
every prior phase) or `"coding"`, which returns DPR §6.2's real 6-stage sequence: `warmup → coding →
code_walkthrough → deep_dive → scenario → wrap`. Every stage's DPR-real time budget (120/600/300/
540/180/60s) sums to exactly 1800s (30 min), same verification pattern as the discussion-mode budget
check in the "Stage machine" section above. `coding` itself is `scored=False` — its score is tracked
entirely separately (`coding_score`, see below), it's not part of the core-composite escalation
ladder — but carries a new `is_coding=True` flag other code uses to know "Monaco should be visible,
turn-taking should be suppressed." `code_walkthrough` is `scored=True` and was added to the
evaluator's `SCORED_STAGES` set so escalation applies there too, same mechanism as every other
scored stage.

`InterviewState` gained `last_code_submission: dict | None` — set by the (not-yet-built) data-channel
handler when the browser reports the candidate's final code + test result, consumed by
`code_walkthrough`'s stage summary so the interviewer references the actual code instead of asking
generically. Verified this injection directly: a state with `last_code_submission` set renders the
code and pass/fail count in `summary()`; a state without one renders nothing fabricated.

`agent/agent.py`'s `entrypoint()` now reads `INTERVIEW_MODE` (`agent/.env` — `discussion` default,
`coding` for the 6-stage template) and calls `InterviewState(stages=build_default_stages(INTERVIEW_MODE), ...)`.

### Judge0 execution (`server/judge0_client.py`, `server/coding_problems.py`, `infra/`)

Self-hosted Judge0 added to `infra/docker-compose.yml` as the standard 4-service topology
(server/workers/db/redis — `infra/judge0.conf` holds its config), **isolated from the app's own
Postgres** — Judge0 gets its own db+redis, never shares the app database. `privileged: true` is
required by Judge0's own isolate-based sandboxing (cgroups), a real property of Judge0 itself, not a
corner cut here.

One hardcoded problem exists — `coding_problems.TWO_SUM_PROBLEM` — since no curated question bank
exists yet (PLAN.md §11's "Question/Interview Engine" is separate future work), in **Python and
JavaScript only** of DPR §16.1's 6 listed languages (Java/C/C++/SQL each need their own starter
code + test harness — a real per-language authoring cost DPR itself treats as "a standing cost
line," §15.1, applied here to code instead of questions).

`build_test_harness(language, candidate_code, test_cases)` wraps the candidate's function with a
runner that prints `RESULT:<passed>/<total>`; `parse_test_result(stdout)` extracts it.
`judge0_client.execute()` submits to Judge0 in synchronous `wait=true` mode (Judge0 already queues
internally via its own redis+workers — no second queue layer needed on top).

Server endpoints: `GET /api/coding/problem` (statement + starter code only — **test cases never
reach the browser**, checked explicitly) and `POST /api/coding/execute` (stateless — no session_id,
matching the established single-session prototype pattern; the browser is responsible for reporting
the final result to the agent, which does own session_id — see "Still to do").

**A real bug caught by actually running the generated code, not just reading it:** the hardcoded
`TWO_SUM_PROBLEM` fixture had a WRONG expected answer on one of its own 5 test cases
(`{nums:[1,5,3,8], target:11, expected:[1,3]}` — the actual correct pair is indices `[2,3]`, i.e.
`nums[2]+nums[3]=3+8=11`; `[1,3]` would need `nums[1]+nums[3]=5+8=13≠11`). This was caught by
generating the Python harness and *actually executing it* with a correct reference solution, which
scored 4/5 instead of the expected 5/5 — a genuinely correct candidate solution would have been
unfairly marked wrong by this bug. Fixed, then every one of the 5 test cases was independently
brute-force-verified programmatically (not just re-eyeballed) before moving on.

**Verified:**
- `parse_test_result`: exact match, noise around the result line, empty/`None`/no-match input.
- The corrected fixture: all 5 test cases brute-force-verified against an independent reference
  implementation, not just visually re-checked.
- **Both language harnesses actually executed locally** (real `python`/`node`, not Judge0, but the
  identical source Judge0 would run) against three solutions each: correct (5/5), deliberately wrong
  (0/5), and one that raises an exception (0/5, confirming the harness's own try/except catches a
  candidate's crash per-test-case rather than crashing the whole harness).
- The FastAPI endpoints, with Judge0 mocked: `GET /api/coding/problem` confirmed to never leak test
  cases; `POST /api/coding/execute` happy path, unsupported-language rejection (400, before ever
  calling Judge0), Judge0-unreachable (clean 502, not a raw 500), and missing/malformed stdout (e.g.
  a time-limit-exceeded submission) falling back to `0/total` rather than crashing on a `None`.

**Update (2026-09-23), after actually running `docker compose up` for the first time:** the HTTP
plumbing to a real Judge0 instance is now confirmed correct (after fixing a real bug this run
caught — `infra/judge0.conf` had `REDIS_HOST=redis` instead of the actual docker-compose service
name `judge0-redis`, so Judge0 couldn't reach its own queue at all). Actual code **execution** is
still blocked, but by a diagnosed Judge0/Docker-Desktop-for-Windows platform limitation, not this
repo's code: `judge0/judge0:1.13.0`'s `isolate` sandbox requires cgroup v1, Docker Desktop's WSL2 VM
only ever mounts cgroup v2 (`privileged: true` doesn't help), confirmed against an exact-match
upstream issue ([judge0/judge0#583](https://github.com/judge0/judge0/issues/583)). A newer image tag
doesn't fix it (nothing newer than `1.13.1` exists, same era/dependency), and forcing WSL2 to cgroup
v1 via `.wslconfig` didn't either (the kernel picked up the parameter but Docker Desktop's own
non-systemd VM init ignores it). A Linux Docker host wouldn't hit this. See `HANDOVER.md`'s
"Live-infra verification" section for the full trail. The exact source code sent to Judge0 was
already independently proven correct by running it directly — see above.

### Coding score (`evaluator/evaluate_session.py`, DPR §16.4)

`compute_coding_score(submissions)` — pure, DPR §16.4: computed **entirely from deterministic
signals**, **never blended into `core_composite`**. Takes the best test-pass ratio across all
`is_final` submissions and maps it linearly onto the same 1-5 scale the other dimensions use (0%→1,
100%→5). Wired into `evaluate_session()`: reads `db.get_code_submissions(session_id)`, computes the
score, passes it to `db.create_evaluation(..., coding_score=...)` — a new, separate column, never
touching the `core_composite` computation.

New DB layer: `schema.sql` gained `code_submissions`/`execution_results` tables and an
`evaluations.coding_score` column; `db.py` gained `insert_code_submission`,
`insert_execution_result`, `get_code_submissions`, and `create_evaluation` now accepts an optional
`coding_score` kwarg.

**A second real bug, caught by testing before it ever ran:** the first edit to `create_evaluation`
added `coding_score` to the SQL `INSERT` column list and `VALUES ($1..$7)` placeholders, but the
Python argument list still only passed 6 values — a silent positional mismatch that `asyncpg` would
have rejected at the first real call. Caught by a mocked-pool test that asserts the SQL's `$`
placeholder count equals the argument count, not just that the call didn't raise a Python-level
`TypeError` (which it wouldn't have, since `execute(query, *args)` doesn't validate arity against the
query string itself). Fixed, then the test suite extended specifically to keep asserting this
equality going forward.

**Verified:** `compute_coding_score` — perfect/zero/partial scores, multiple submissions (best ratio
wins, not first/last/average), no submissions → `None` (not a fake `0`, which would misleadingly
look like "attempted and failed" rather than "never happened"), non-final submissions ignored,
`tests_total=0` ignored rather than a `ZeroDivisionError`. Full `evaluate_session()` flow re-tested
with fake submissions confirming `core_composite` and `coding_score` really are two independent
numbers — changing one's inputs doesn't move the other. Every new `db.py` function tested against a
mocked pool with the placeholder-count-matches-arg-count check described above.

### Data channel + Monaco frontend (`agent/agent.py`, `server/static/monaco-coding.js`, `server/static/index.html`)

The wiring described as "not built at all" in earlier revisions of this section is now in place, in
the same order this section used to lay out as a plan:

- **`INTERVIEW_MODE` env var** (`agent/.env` — `discussion` default, `coding`) selects the stage
  template at `entrypoint()` startup — see the "Stage machine: coding mode" section above.
- **Agent → browser `stage_changed`**: `agent.py`'s `publish_stage_changed()` publishes
  `{"type": "stage_changed", "stage": ..., "is_coding": ...}` over the LiveKit data channel
  (`topic="interview"`) once at session start and again on every transition — called from
  `InterviewerAgent.on_user_turn_completed` (checking `state.just_advanced` *before*
  `build_instructions()` consumes that same flag for the interviewer's own prompt — order matters
  there) and from the watchdog below.
- **Browser → agent `code_submission`**: `agent.py`'s `on_data_received` (registered via
  `ctx.room.on("data_received", ...)`) parses `{"type": "code_submission", "language", "code",
  "tests_passed", "tests_total", "attempt_number"}`, ignoring anything on a different topic or that
  isn't valid JSON, sets `state.last_code_submission` (feeds `code_walkthrough`'s prompt, already
  built), and persists via the existing `db.insert_code_submission` + `db.insert_execution_result`.
- **`coding_stage_watchdog`** (`agent.py`): a background `asyncio` task, started alongside
  `monitor_second_voice`, that polls `state.is_stage_budget_elapsed()` every 5s while
  `state.current_stage.is_coding` and forces the same advance-and-announce sequence
  `on_user_turn_completed` uses once the budget runs out with no candidate speech. A true no-op in
  discussion mode (no stage there ever has `is_coding=True`). **Deliberately still not implemented**:
  DPR §11.5's "90s of keystroke inactivity" trigger — that needs a `keystroke_heartbeat` message from
  the browser this phase still doesn't add; flagged here, not hidden.
- **`server/static/monaco-coding.js`** (new file, same pattern as `vad-gate.js`/`proctoring.js` —
  pure/testable payload-building split from DOM+Monaco+LiveKit wiring): loads Monaco from
  `cdn.jsdelivr.net` via its classic AMD loader (not an ESM import — Monaco has never shipped a
  bundler-free ESM build), fetches `GET /api/coding/problem` on mount, shows/hides the editor
  container on `stage_changed`, runs tests via `POST /api/coding/execute`, logs paste events as
  `code_paste_event` (deliberately distinct from `proctoring.js`'s document-wide `paste_event` — DPR
  §16.3 vs. §17.2 are different signals), and publishes `code_submission` on an explicit Submit click
  or automatically the moment `stage_changed` reports the coding→non-coding edge. Only Python and
  JavaScript are offered, matching `coding_problems.py`'s existing two-language scope.
- **`server/static/index.html`**: a "4. Coding" section (hidden by default via CSS, shown/hidden by
  `monaco-coding.js`), a `RoomEvent.DataReceived` listener routing `stage_changed` messages to
  `handleStageChanged()`, and `setRoom(room)` called right after `room.connect()` so the module can
  publish data.

**Verified:** every Python addition above with a scratch mocked-`ctx`/mocked-`asyncpg` test (deleted
after passing, per this repo's convention) — `publish_stage_changed`'s exact payload shape and that a
publish failure never raises; `on_data_received` correctly stashes a valid `code_submission`, ignores
a wrong topic, and tolerates malformed JSON; `coding_stage_watchdog` actually advances the stage and
calls `generate_reply` once the (mocked) budget is elapsed, and is confirmed to be a true no-op for a
discussion-mode `InterviewState`. `monaco-coding.js`'s pure functions (`buildSubmissionPayload`,
`shouldAutoSubmit`) were run directly under Node, not just read. The full frontend was loaded in a
real browser (a bare static server, no backend) to confirm: no JS import/console errors, Monaco
actually renders and is editable, the language selector really does switch the editor's model
language, `handleStageChanged({is_coding: true})` really does reveal the container,
`submitCode()` with a mocked `room.localParticipant.publishData` produces the exact
`code_submission` JSON `on_data_received` expects with `topic: "interview"`, `submitCode()` with no
room attached is a safe no-op (never throws), and pasting into the editor fires a `code_paste_event`
POST distinct from `proctoring.js`'s own listener.

**Not verified:** an actual agent↔browser round-trip over a live LiveKit room. Every check above
mocks the `ctx`/`room`/data-channel layer directly — the exact `publish_data`/`RoomEvent.DataReceived`
signatures were confirmed against the actually-installed `livekit-agents`/`livekit` Python packages
(`inspect.signature`) and the pinned `livekit-client@2.22.3` JS SDK's own `.d.ts` files, not assumed
from memory, but no real session has run yet. Update (2026-09-23): the LiveKit *server* itself is now
confirmed reachable (`docker compose up` in `infra/`, `HTTP 200` on `:7880`) — the remaining gap is
specifically "run a real interview through it," which needs a real Deepgram key + LLM provider key +
microphone, none of which were available for this pass. See `HANDOVER.md`'s "Live-infra verification"
section.

## Tenancy, auth, roster, audit (`shared/schema.sql`, `shared/db.py`, `shared/auth.py`, `shared/audit.py`, `server/main.py`, DPR §5/§8)

Added in the 2026-09-24 DPR gap-closure phase — this prototype started single-session/no-tenancy;
everything below is new. `organizations`/`users`/`org_members`/`cohorts`/`cohort_memberships`/
`interview_assignments`/`roster_imports`/`audit_log` tables, Row-Level Security on every tenant-owned
table via a new `app_org_visible()` policy function keyed off the `app.current_org_id` session GUC
(`shared/db.py`'s `org_scope()`/`session_scope()` context managers). `shared/auth.py`: Google
Workspace OIDC id_token verification (`PyJWKClient`) + email magic-link fallback + role resolution
(`candidate`/`faculty_reviewer`/`placement_officer`/`org_admin`/`platform_admin`, DPR §5's table).
`shared/audit.py`: `break_glass()` logs a platform-admin cross-org access BEFORE granting it, never
after. `server/main.py` gained `/api/auth/*`, `/api/roster` (idempotent CSV upsert on
`(organization_id, roll_number)`, `date_of_birth` mandatory — see "Minors gate" below for why), and
every endpoint now resolves `organization_id` from the authenticated principal, never the path/body.

**Two real, serious bugs found only by actually running the isolation test against live Postgres**
(not by writing the policies and assuming they worked): (1) the docker-compose `POSTGRES_USER` is a
Postgres **superuser** by default — superusers bypass RLS unconditionally regardless of `FORCE ROW
LEVEL SECURITY`, so the first version of this silently did nothing. Fixed with a new, deliberately
unprivileged `interview_app_rls` role that every regular query now runs as; `interview_app` is now
ONLY for schema DDL. (2) A recycled pooled connection reads a transaction-local GUC back as `''`
(empty string), not `NULL`, once its transaction ends — crashed `app_org_visible()`'s `::uuid` cast
instead of safely denying access. Fixed with a `NULLIF(..., '')` guard.

**Verified live** against real Postgres — see `tests/test_tenancy_isolation.py` (a permanent
regression test, formalized from this same ad hoc check, Batch 10): org A cannot read or write ANY of
org B's rows through an org-A-scoped connection, an unscoped connection sees NEITHER tenant's data,
and the restricted role is confirmed non-superuser. `tests/test_roster_idempotency.py`: the same CSV
row uploaded 3x creates exactly one user row; a corrected re-upload updates in place.

**Not built**: a real login UI in `server/static/index.html` — the candidate-facing frontend still
uses today's anonymous fallback flow (no `Authorization` header sent anywhere from it yet); the
dashboard (`server/static/dashboard/`, see below) has a paste-a-token field instead of a real sign-in
page, for the same reason. Every auth endpoint is real and tested, just not yet wired to a login page.

## Consent + mandatory resume confirmation (`server/main.py`, `server/static/index.html`, DPR §6.1/§26.2)

Also from the 2026-09-24 phase. Itemized consent screen (`CONSENT_ITEMS`, explicitly flagged as draft
copy needing legal review, not final language) gates `/api/token` via a `consents` table + opaque
`consent_token`. Resume upload now requires an explicit, editable confirmation step
(`/api/resume/confirm`) before a join token will be minted — closes DPR §6.1's "this step is
mandatory," previously auto-accepted with no confirmation at all. **Verified live in a real browser**:
consent → resume upload unlocks the confirm box → confirm/skip → join button enables, not just
unit-tested.

## Hot InterviewState in Redis + cost/token tracking (`agent/redis_state.py`, `shared/llm_client.py`, DPR §7.3/§9.6/§24)

`agent/redis_state.py`: checkpoints `InterviewState` to Redis on every turn/stage transition
(`serialize_state`/`deserialize_state` are pure — `dataclasses.asdict()` minus `stage_started_at`,
which becomes a stored elapsed-seconds figure reconstructed via `time.monotonic() - elapsed` on load,
since a wall-clock epoch doesn't survive a process restart meaningfully). Builds the WRITE side and
the full serialize/deserialize contract only — does NOT build session resumption (reconnecting a
crashed process to the same room), which needs a job-dispatch-level mechanism this phase doesn't add.
**Verified against a real Redis container** — round-tripped a real `InterviewState` through
save/load and confirmed elapsed time survives a simulated process restart.

`shared/llm_client.py`'s `complete()` now logs every direct-completion call to a new `model_requests`
table (tokens, latency, cost estimate) — DPR §24 calls this table "the source of truth for the §9.4
ceilings," and it didn't exist before this phase. `evaluator/evaluate_session.py` gained
`compute_core_composite_100()` — the `/100` headline figure the 2026-09-24 requirements review asked
for ("grade them on multiple aspects all adding up to 100"), derived FROM the same rigorous anchored
1-5 dimensions, never replacing them (DPR §19.3's reasoning for moving off a granular scale still
holds — this is a display convenience). **Second bug this table's own rollout would have introduced,
caught before shipping**: `core_composite_100` was computed and returned in `evaluate_session()`'s
in-memory result dict but the `evaluations` table had no column for it — discarded on process exit,
same shape as the `next_actions` bug below. Both fixed by adding the columns (see "Reporting" below).

## Object storage (`shared/object_storage.py`, `infra/docker-compose.yml`'s `minio` service, DPR §10/§22.1)

Self-hosted MinIO, genuinely S3-compatible (pointing this at real AWS S3 later is an endpoint/
credential change only, same single-switch principle as `llm_client.py`'s provider split). Keys are
always prefixed `{organization_id}/...` (DPR §25), `None` becomes the literal `anonymous` segment.
Moves resumes (raw uploaded file bytes, cached by content hash — a byte-identical re-upload by the
same org/candidate skips re-running the extraction LLM call, new `resumes`/`resume_extractions`
tables) and code submissions (`code_submissions.object_key`, nullable `code` kept as an inline
fallback if the object-storage write fails — "nothing should ever crash the interview" extends to
"never silently drop a candidate's submitted code") into object storage; DB rows keep the key, not
the payload. **Proctoring keyframes and audio are explicitly N/A, not a gap**: this prototype has
never captured any image/frame data (proctoring.js is discrete-events-only) or recorded audio at all
— there's nothing to migrate for either, see `object_storage.py`'s own module docstring.

**Verified against a real MinIO container**: put/get/delete/presigned-URL/bucket-auto-create, the
resume content-hash cache hit/miss path, and the code-submission object-key round-trip (write in
`agent.py`, read back in `evaluator`/`server/reports.py`) all actually run against `localhost:9000`.
One real bug found running this live: `generate_presigned_url` defaulted to SigV2 signing against
this endpoint (real AWS S3 only accepts SigV4) — fixed by pinning `Config(signature_version="s3v4")`.

## Degradation ladder, provider circuit breaker, attempt guardrails, observability (`agent/agent.py`, `shared/llm_client.py`, `shared/attempt_guardrails.py`, `shared/observability.py`, DPR §9.3/§9.5/§12.2/§24)

**Voice→text degradation** (DPR §9.3: "the session is never lost"): `agent.py` registers a real
`AgentSession.on("error", ...)` listener (livekit-agents' own `ErrorEvent`/`STTError`/`TTSError` —
verified via `inspect.getsource`/`inspect.signature` against the installed package before use, this
repo's own convention). `InterviewState.record_component_error("stt"|"tts")` (pure, unit-tested)
tracks a consecutive-failure streak per direction; at 3 in a row (`DEGRADATION_ERROR_THRESHOLD`), that
direction degrades to text for the REST of the session (never reverts mid-interview — less confusing
than flapping) via `session.input.set_audio_enabled(False)` / `session.output.set_audio_enabled(False)`
(both real, verified public `io.AgentInput`/`io.AgentOutput` methods). The browser is told via a new
`degradation_changed` data-channel message; a degraded-input candidate types into a new panel in
`index.html` ("5. Text fallback"), which sends `text_turn` messages the agent injects via
`session.generate_reply(user_input=..., input_modality="text")` — livekit-agents' real mechanism for
a turn that never went through STT at all. A degraded-output reply is published as
`interviewer_reply_text` over the same data channel (not LiveKit's built-in transcription-sync
channel, which this frontend has never consumed). **Verified**: the state-machine logic directly
(threshold/streak/one-time-trigger), the wiring with a mocked `ErrorEvent`/`AgentSession`/`ctx`, and
the frontend panel structurally in a real browser (elements render hidden-by-default, no console
errors) — no real STT/TTS failure has ever been forced in this sandbox (no live keys), so the
end-to-end failure-to-recovery path is verified per-component, not as one live incident.

**Provider circuit breaker** (DPR §12.2, `shared/llm_client.py`): an optional `LLM_FALLBACK_PROVIDER`
env var — if the primary provider's call raises, `complete()` retries ONCE against the fallback
(resolving the fallback's OWN model id, never reusing the primary's `*_MODEL` override, which could be
a model slug the other provider doesn't recognize) and logs `fallback=true` on the `model_requests`
row. **Verified** with both providers mocked: primary-succeeds (no fallback attempted), primary-fails-
fallback-succeeds (result reflects the fallback provider/model), and both-fail (the fallback's own
exception propagates).

**Attempt guardrails** (DPR §9.5, `shared/attempt_guardrails.py`): a pure `check_attempt_eligibility()`
enforces a 12h cooldown after a candidate's last completed session AND that its report has been opened
(new `interview_sessions.report_opened_at` column, set once by `server/reports.py` — see below — the
FIRST time the owning candidate actually views it, never on generation). Both gates are enforced live
at `/api/token` (for an authenticated candidate) and exposed read-only at `/api/attempt-eligibility`.
**Verified live** against real Postgres: a fresh completed session blocks on cooldown; past cooldown
with an unopened report blocks on `report_not_opened`; after `mark_report_opened` (idempotent —
doesn't move the timestamp forward on a second call), eligible again.

**Observability** (DPR §24, `shared/observability.py`): structured JSON log lines (`log_event`), NOT a
full APM — no metrics backend, no dashboards here, a real log-shipping pipeline would tail these.
Wired into: every `model_requests`-logged call (role/provider/latency/cost/fallback), session
completion (duration, whether either direction ever degraded), a blocked attempt, a degradation
trigger. Honestly reconciled against DPR §24's full metric list in the module's own docstring — some
(time-to-first-audio, evaluation queue depth, schema-valid rate as its own event) are NOT logged yet,
named explicitly rather than silently claimed done.

## Minors gate + retention jobs + candidate-initiated deletion (`shared/minors_gate.py`, `shared/retention.py`, `server/main.py`, DPR §26.3/§26.4)

**Minors gate** (DPR §26.3): a pure `check_camera_monitoring_eligibility(date_of_birth,
parental_consent_recorded, today)` blocks camera monitoring/gaze analysis — never the interview
itself — for a candidate under 18 without recorded parental consent; an unknown DOB is treated the
same conservative way (not eligible), never "assume adult." Exposed at
`/api/proctoring/eligibility`, checked by `index.html` before offering the "Start Monitoring" button.
**A real gap found and fixed while wiring this**: `/api/roster`'s CSV upload treated `date_of_birth`
as OPTIONAL despite `schema.sql`'s own comment claiming it was required for candidates — silently
defeating this whole gate for any row missing it. Now hard-required per row (with a per-row error, not
a whole-file rejection). Only reachable once a real login flow authenticates a `candidate` principal
— same standing anonymous-frontend caveat as the tenancy section above.

**Retention sweep** (DPR §26.4, `shared/retention.py`): one async function, `run_retention_sweep()` —
"a simple scheduled script, not a job framework," run however the deployment already runs scheduled
scripts (cron, Task Scheduler, etc. — not this prototype's decision to make). Deletes transcripts+
evaluations older than 24 months (default), code submissions (+ their object-storage blobs, deleted
BEFORE the DB row that referenced them) older than 12 months, `model_requests` older than 13 months —
all DPR §26.4 defaults. Audio/keyframes/gaze-frames rows are N/A, same reasoning as the object storage
section above; resumes are explicitly NOT swept on a timer (DPR: "until candidate deletion" — see
next). **Candidate-initiated deletion** (`DELETE /api/candidate/data`): scoped to the calling
principal only (never a body/path id, DPR §22.2), deletes their own resumes + all interview sessions
(cascades transcripts/evaluations/code) — leaves their roster/`users` row alone (institution-owned
enrollment data, not something a candidate unilaterally removes).

**Verified live** against real Postgres + MinIO: a candidate-deletion run confirmed both the object-
storage blobs AND the DB rows are gone, the roster row survives, and a different org's data is
untouched; a retention sweep run with deliberately backdated rows confirmed exactly the old rows (not
newer ones) get deleted, the parent `interview_sessions` row survives (only its children are purged),
and the referenced code-submission blob is gone from MinIO too.

## Reporting + cohort dashboard (`server/reports.py`, `server/cohort_analytics.py`, `server/static/dashboard/`, DPR §20/§8.4)

**Candidate report** (`GET /api/reports/candidate/{session_id}`): composite (both the 1-5 and the
`/100` figures), per-dimension level/descriptor/confidence/evidence-spans, coding score, next_actions,
and a per-stage "ceiling" figure DERIVED from the transcript's own `difficulty_level` column (there is
no separately-persisted ceiling value anywhere — `InterviewState.ceiling_reached` lives only in the
live agent process's memory, per DPR §7.2 never talking to Postgres about it directly; documented as
an approximation, not invented silently). **Provisional report** (DPR §9.3): if no complete evaluation
exists yet, returns a summary from deterministic signals alone (turn count, coding test-pass ratio)
instead of an error — closes the "queued report on evaluation failure" gap. **Staff report** adds the
full transcript + resolved code text (object-storage lookup when `object_key` is set) — does NOT
include an integrity timeline, because proctoring events have no `session_id` at all anywhere in this
prototype's persistence (server/main.py's own long-standing documented gap); flagged, not faked.
**Trend view** (`GET /api/reports/trend/{candidate_id}`): first/latest/best completed+evaluated
sessions side by side. Exports: `GET .../export.xlsx` (openpyxl) and cohort `GET
/api/cohorts/{id}/analytics/export.pdf` (reportlab).

**Two real gaps found and fixed while building this** (same shape both times — a value computed and
returned in an in-memory result dict, never given a column to persist to, so it evaporated the moment
the standalone `evaluator` process exited): `next_actions` (the evaluator LLM has always returned it)
and `core_composite_100` (the meeting's own headline "/100" score) now both persist on `evaluations`.

**Cohort analytics** (`GET /api/cohorts/{id}/analytics`, `server/cohort_analytics.py`): readiness
distribution (0-40/40-70/70-100 bands on `core_composite_100` — a PRODUCT decision this module had to
make something to ship a distribution at all, flagged the same way `CONSENT_ITEMS` flags its own
draft-not-reviewed copy, not silently presented as DPR-specified), dimension heatmap (cohort-average
level per dimension), triage queue. Triage covers only "zero-passing-tests" and "implausibly-fast
full-pass solutions" — both derivable from what's already persisted; "large paste events" and
"flagged integrity episodes" are explicitly `"not_available"` in the response, for the same
no-session-scoped-proctoring-persistence reason the staff report's integrity timeline is `None`.

**Dashboard frontend** (`server/static/dashboard/index.html`): vanilla JS, same pattern as the
candidate page — NOT a separate Next.js app (DPR §10 names Next.js/React; this prototype's whole
frontend is static files served by FastAPI, and a second deployable/build pipeline isn't worth it at
this scale — a scope decision to revisit when the real monorepo, PLAN.md §3, exists). Session token
pasted into a field (same standing "no login UI yet" caveat) rather than a real sign-in flow.

**Verified live**, not just unit-tested: every endpoint (candidate/staff/trend reports, cohort
analytics, both exports) hit over real HTTP against a running server backed by real Postgres/MinIO,
including the role-gates (owning candidate vs. a different candidate vs. staff, all correctly
200/403), `report_opened_at` actually getting set by the HTTP request, and the exports' file
signatures (`PK\x03\x04` for the xlsx zip, `%PDF` for the PDF) confirmed byte-for-byte. The dashboard
page itself was loaded in a real browser, seeded with real cohort data, and both the analytics view
and the candidate-report view were confirmed to render the real numbers — including clicking both
export buttons and confirming the downloads actually returned 200.

## Question banks, drill mode, claim ledger (`shared/question_bank.py`, `shared/claim_ledger.py`, `agent/stage_machine.py`, DPR §15)

**Question bank** (DPR §15.1/§15.2/§15.4): curated `stack_fundamentals`/`scenario` content for the two
stacks PLAN.md §11 recommends first — Java+Spring and MERN, 16 questions total (medium+hard only, no
basic tier), each with a human-authored-by-me reference answer, flagged as needing subject-matter
review before real use (same honesty convention as `CONSENT_ITEMS`). `question_banks`/`questions` are
platform-wide, unscoped tables (shared reference content, not tenant data — same shape as
`coding_problems.py`'s registry). `resolve_stack_key()` is a pure keyword match against the resume's
free-text declared stack — NOT vector similarity; a reserved-but-unused `pgvector` `embedding` column
exists for future real semantic retrieval (needs a live embedding-model API call this sandbox has no
key for). Practice/assessment separation (DPR §15.4) exists in the schema (`question_banks.kind`) —
only 'assessment' is seeded/served; there's no self-service practice UI yet to serve 'practice' to.
`agent.py`'s `entrypoint()` does the one async DB lookup per bank-eligible stage BEFORE constructing
`InterviewState`, passing the result into `build_default_stages()` (kept sync/pure/testable) — an
unresolved or unseeded stack falls back to today's improvised objective text, explicitly, not
silently.

**Drill mode** (DPR §3.2's third session template, `INTERVIEW_MODE=drill`): `warmup` (60s) + `drill`
(480s: ONE project probe or ONE scenario question, medium→hard, no coding — reuses the same
bank-or-improvised scenario content) + `wrap` (30s) ≈ 9.5 min, inside DPR's stated 8-10 min target.

**Claim ledger** (DPR §15.3): `extract_claims()` runs on every CANDIDATE turn in the live loop
(`agent.py`'s `on_conversation_item_added`, fire-and-forget — never raises into the interview),
pulling short checkable assertions via a cheap LLM call, persisted to a new `claims` table (RLS-scoped
same as `turns`). `check_internal_consistency()` runs ONCE, in the SEPARATE `evaluator` process
(DPR §7.2's invariant intact both directions: the live loop never does evaluation-time judgment, the
evaluator never touches live state) — reads back a session's claims and folds any found
inconsistencies into `compute_deterministic_signals`' output, which the existing evaluator prompt
already surfaces as context.

**Verified**: `question_bank.py`'s seeding/retrieval/idempotent-re-seed and `stage_machine.py`'s
bank-aware-vs-improvised objective text and drill-mode stage list all run live against real Postgres
(including the `pgvector` extension actually installing). `claim_ledger.py`'s prompt builders and
both LLM-call wrappers' parsing/fallback behavior are unit-tested against a mocked `complete()` — no
real LLM call in this sandbox, same caveat as Director/Interviewer/Evaluator. The full claim-ledger →
evaluator integration (claims persisted live, read back in a separate call, folded into the real
evaluator prompt) is verified end-to-end with the LLM call itself mocked.

## End-to-end buildout phase (2026-09-25) — login, AI-generated content, voice chain, real infra

Closes the product flow's remaining gaps against every prior phase's own documented list, and — for
the first time in this project — runs against REAL infrastructure found/brought up on the actual dev
machine this phase ran on (a native Postgres 18, a local Ollama server, and later a real
`docker compose up`), not just mocks. Per-module detail below follows this repo's usual
Verified/Not-verified convention.

### Login + student dashboard (`server/static/login.html`, `server/static/student/index.html`)

Magic-link sign-in (dev-mode: the token is shown directly in the page instead of emailed, since this
prototype has no email infra) storing `{session_token, role, user_id}` in `localStorage`, redirecting
candidates to a new dashboard and everyone else to the existing staff dashboard. The dashboard shows
past attempts (`GET /api/candidate/sessions`, a thin wrapper around the already-existing
`db.get_candidate_sessions`) and two entry points: "Start Interview" (reveals a Discussion/Coding
radio picker) and "Start Assignment" (skips the picker entirely — the product decision that
assignment mode has no mode-choice step at all). Both navigate to the existing `index.html?mode=...`,
whose internals are otherwise completely unchanged.

**Verified:** loaded in a real browser via a real running `uvicorn` server — zero console errors, the
auth guard on `student/index.html` correctly redirects to `login.html` when no token is present
(confirmed live, not assumed from reading the code). **Not verified:** an actual magic-link sign-in
round-trip (needs a roster row for a real org+email, not yet seeded in this pass) or the staff
dashboard picking up a stored token automatically (it still has the original paste-a-token box).

### Session mode threading — `interview_mode` and a 4th template, "assignment"

`interview_sessions` gained an `interview_mode` column (`discussion|coding|drill|assignment`),
threaded from the dashboard's mode picker through `GET /api/token`'s new `mode` query param, into
LiveKit participant metadata, and read back by `agent.py`'s `entrypoint()` via `get_session_context()`
(renamed/extended from `get_candidate_org_context` — same anonymous-fallback-safe shape, `mode` just
added alongside `organization_id`/`candidate_id`). Falls back to the `INTERVIEW_MODE` env var when
metadata carries no mode at all, so the existing manual-testing workflow (`INTERVIEW_MODE=coding
python agent.py dev`) is unchanged.

`stage_machine.build_default_stages(mode="assignment", ...)` is a new, 4th template: `warmup ->
assignment_qa -> wrap`, where `assignment_qa` draws a random, difficulty-ascending sample from the
generated question pool (`_build_assignment_block`, seedable via an `rng` param for deterministic
tests) — no coding, no mode-choice screen, matching the product decision exactly.

**Verified:** `_build_assignment_block`'s sampling/ordering/count-clamping and the full generated >
bank > improvise priority chain for `stack_fundamentals`/`scenario` are directly unit-tested
(synthetic question sets, deterministic seeded RNG). The `mode` threading through `/api/token` ->
LiveKit metadata -> `entrypoint()` is code-reviewed and the individual links tested, not run through
an actual LiveKit room end-to-end (needs a live voice round-trip, see Sandbox limitations).

### Resume-grounded question generation — the "AI brain" (`shared/question_generator.py`)

The literal product ask: an LLM reads the candidate's OWN resume (declared stack, skills, project
descriptions) and produces a genuine simple->hardest question ladder — `{"stack_fundamentals": [...],
"scenario": [...], "assignment_pool": [...]}`, each entry `{difficulty: "easy"|"medium"|"hard", tags,
prompt, reference_answer}` — a real 3-tier scale, deliberately separate from the curated
`question_bank.py` table's existing medium/hard-only CHECK constraint (that constraint was a
deliberate earlier-phase product decision for CURATED platform-wide content; this is new, per-resume
LLM content in its own JSONB table, no conflict). Cached by resume `content_hash` in a new
`generated_question_sets` table (one row per resume, not per mode — the content itself isn't
mode-specific, only which stage CONSUMES it varies).

Layered into `stage_machine.build_default_stages()` on top of the existing bank-or-improvise logic,
never replacing the live Director/escalation machinery: generated content wins over the curated bank
wins over plain improvisation, for `stack_fundamentals`/`scenario`. The Director still decides
probe/advance/wrap/clarify in real time — it just has better material to work from.

**Verified:** prompt-building and `validate_question_set_response`'s validator are directly
unit-tested against synthetic responses covering every rejection case (missing top-level key, wrong
type, an out-of-set difficulty value, a missing required field) and the accepting case, mirroring
`evaluate_session.py`'s own validation style. The full `get_or_generate_question_set()` flow
(cache-hit skip, cache-miss generate-and-persist, a malformed-attempt-1-recovers-on-attempt-2 retry,
and a total-failure-returns-{}-never-raises case) is tested with `llm_client.complete` mocked. **Also
confirmed against a REAL local LLM** (Ollama) in this sandbox specifically — a real generation call
was made and its response validated, not just mocked (see `shared/llm_client.py`'s Ollama section
below for why this sandbox could do this when earlier phases couldn't).

### AI-generated coding problems, self-verified (`server/coding_problem_generator.py`)

Same idea applied to coding problems: an LLM generates an ORIGINAL problem (title, statement,
function signature, test cases, starter code) grounded in the candidate's stack, at a requested
difficulty — but ALSO a `reference_solution` per language, used ONLY server-side. Before ever being
cached as `verified=true` (new `generated_coding_problems` table, keyed by `resume_content_hash` +
`difficulty`), that reference solution is run through the EXISTING `coding_problems.build_test_harness()`
locally via a real `subprocess.run(["python3"/"node"], ...)` call — the exact same harness Judge0
would run — and only accepted if it passes every one of its own generated test cases. This is this
repo's single strongest working convention ("actually execute the generated code, don't just assert
its shape" — see `HANDOVER.md`'s working conventions), applied here to LLM-generated content
specifically, where the failure mode that bit the hardcoded Two Sum fixture earlier in this project is
if anything MORE likely, not less.

`server/main.py`'s `GET /api/coding/problem`/`POST /api/coding/execute` now accept an optional
`resume_hash` param — when given, resolves a cached-or-freshly-generated verified problem via
`_resolve_coding_problem()`, falling back to the static `CODING_PROBLEMS` registry on ANY failure
(generation error, validation failure, local-verification failure) — never blocks the interview.

**Verified — the most thoroughly executed-not-just-read module this phase**: `validate_generated_problem`
tested against every rejection case (same style as the question-set validator above);
`verify_problem_locally` tested with BOTH a genuinely correct reference solution (accepted) and a
deliberately wrong one (correctly rejected, naming which language failed) — real subprocess
execution, not mocked; `get_problem()`'s merge-preference logic. **Also confirmed against a real local
Ollama call** in this sandbox: a real problem was generated, its reference solution actually executed
locally, and the whole flow completed successfully end-to-end. All of the above is now a permanent
regression test — see `tests/test_generated_content_verification.py`.

### Resume vision-model extraction (`shared/resume_vision.py`)

Closes the PLAN.md §10/§14 deviation every earlier phase's docs flagged ("production renders resume
pages to images... this prototype extracts text instead"). `.pdf` uploads now try a vision-model pass
FIRST — real PDF-to-PNG rendering via `pymupdf` (the modern import name for `fitz`, confirmed via a
real in-memory PDF round-trip: page count, a real `Page.get_pixmap()` call, a real decodable PNG
stream), sent to `llm_client.complete(role="resume_extraction", images=[...])` (Batch 1's new
multimodal param) — falling back to the EXISTING pypdf text path on any failure (no vision model
configured, a rendering error, malformed JSON), never raising into the upload endpoint. `.docx` stays
text-only — rasterizing DOCX reliably needs a conversion step out of scope this phase, a documented
scope line, not an oversight.

**Verified:** PDF rendering itself, real, against a real in-memory PDF. The extraction contract
(`validate_extraction_response`) and the full `extract_via_vision()` flow (successful extraction,
rendering failure, malformed LLM response) tested with `llm_client.complete` mocked. **Attempted
against a real vision call this phase** (a real local Ollama `gemma4:latest`, which IS vision-capable)
— the call succeeded mechanically (real request, real response, no crash) but the model's actual
answer was poor quality on the specific test image used (misread a plain text resume image as
"abstract art") and took ~196s. This is genuine, valuable evidence FOR the fallback design (a vision
model can be unreliable; falling back to text extraction is the correct behavior, not a corner cut) —
not a claim that vision extraction works well in practice yet; a real cloud vision model would very
likely do much better and much faster, untested here (no such key available).

### A THIRD LLM provider: local Ollama, zero cloud API key (`shared/llm_client.py`)

`LLM_PROVIDER=ollama` — confirmed with REAL calls against this dev machine's actual installed models
(`ollama list`: `gemma4:latest` [vision-capable], `llama3.2:3b`, `mistral:latest`), both Ollama's
native `/api/chat` endpoint (used by `complete()`) and its OpenAI-compatible `/v1/chat/completions`
endpoint (used by `build_chat_llm()` for the Interviewer's streaming LLM, via
`livekit.plugins.openai.LLM` pointed at `OLLAMA_BASE_URL/v1` — a real, documented pattern for
OpenAI-compatible local servers). `resume_extraction` uses `gemma4` specifically for its vision
capability; every other role (`director`/`interviewer`/`evaluator`/`claim_*`/`question_generator`)
uses `mistral`/`llama3.2:3b` — NOT `gemma4` — after `gemma4`'s real measured latency (a single vision
call took ~196s on this machine, apparently due to its own extended "thinking" reasoning mode running
by default) made it impractical even for the non-latency-critical roles.

Multimodal support (`images: list[bytes] | None` on `complete()`) was added to ALL THREE providers
this phase, not just Ollama: OpenRouter (OpenAI-style `image_url` content blocks) and Bedrock
(Converse API's `image`/`source.bytes` content blocks) too, structurally correct per each provider's
documented contract, not live-verified for those two (no cloud vision key available).

**Verified live, real calls, this sandbox specifically** (a genuine step beyond "structurally
correct" for this one provider): a real text completion (`director` role, real "PONG" response, real
token counts back), a real `build_chat_llm()` construction producing a real `openai.LLM` plugin
object, and the multimodal message-building pure functions unit-tested directly.

### Voice provider chain (`shared/voice_client.py`, substantially rewritten)

No longer a single primary+one-fallback pair — an ORDERED CHAIN per modality
(`STT_FALLBACK_CHAIN`/`TTS_FALLBACK_CHAIN`, configurable), tried in order at construction time.
Defaults: **STT** sarvam -> deepgram -> local faster-whisper -> local Vosk; **TTS** sarvam ->
deepgram -> local Piper. Every attempt (success or failure, and why) is recorded and published to the
browser as a `voice_provider_status` data-channel message — directly answering the product ask
("mention which tool failed and mention which we are falling back to"); `index.html` renders this as
a visible note ONLY when a fallback actually happened (silent on the common case where the first
engine just worked).

Sarvam AI (STT: `saaras:v3`, TTS: `bulbul:v3`) is the new default primary provider, built against
Sarvam's REAL documented REST API (fetched from `docs.sarvam.ai` while building this, not assumed
from training data) — no official `livekit-plugins-sarvam` package exists, so `SarvamSTT`/`SarvamTTS`
wrap the REST API directly, subclassing `livekit.agents.stt.STT`/`tts.TTS` (both base-class
interfaces confirmed via `inspect.signature` against the actually-installed `livekit-agents` package
first, this repo's own established convention) and wrapped in `stt.StreamAdapter`/`tts.StreamAdapter`
— the documented mechanism for a non-streaming provider, the same shape `livekit-plugins-openai`'s
own non-realtime STT and `livekit-plugins-deepgram`'s own chunked TTS already use internally (read
directly from the installed packages while writing this).

Three LOCAL, zero-API-key engines were added and GENUINELY VERIFIED with real model downloads + real
inference on this dev machine — not stubs, not assumed:
  - **faster-whisper** (STT, MIT): a real "tiny" model download + a real `transcribe()` call against
    synthetic audio, confirming the `Segment`/`TranscriptionInfo` response shape.
  - **Vosk** (STT, Apache-2.0): a real small `en-us` model download + a real `KaldiRecognizer`
    round-trip.
  - **Piper** (TTS, MIT-licensed bindings over an OSS voice model): a real voice download
    (`en_US-lessac-medium`) + a real `synthesize()` call producing real PCM bytes.

A basic linear-interpolation resampler (`resample_linear`, no scipy dependency) feeds the local STT
engines 16kHz audio regardless of the LiveKit buffer's actual sample rate — a reasonable stopgap, not
a claim of audiophile-grade resampling quality.

**Deliberately NOT wired**, stated plainly rather than silently included: Kokoro-TTS was installed
but its import proved too slow/heavy to practically verify in this environment (still consuming CPU
after 70+ seconds, killed rather than waited out) — a real practicality constraint, not a rejection of
the engine itself. NVIDIA NeMo and Kyutai STT were not attempted at all (heavy, GPU-oriented toolkits
impractical to install in this pass). Chatterbox, F5-TTS, and Coqui XTTS-v2 were not attempted either
— their own model weights carry non-commercial license restrictions (explicit for XTTS-v2; less clear
for the others) that conflict with this being a SaaS product, flagged rather than silently ignored.

**Verified:** every chain-selection pure function (`_chain_from_env`'s custom-order/VOICE_PROVIDER-
promotion/unknown-engine-filtering/all-unknown-fallback logic, `build_sarvam_keyterms`'s cap,
`resample_linear`'s same-rate/upsample/empty cases) directly unit-tested. **The full chain construction
was run for real, end to end, in this sandbox**: with no Sarvam/Deepgram keys set, `build_stt()`
genuinely fell through sarvam (failed, no key) -> deepgram (failed, no key) -> **whisper (succeeded)**,
and `build_tts()` fell through the same two failures to **piper (succeeded)** — confirmed via
`LAST_STT_CHAIN_RESULT`/`LAST_TTS_CHAIN_RESULT`, not assumed. **Not verified:** Sarvam/Deepgram's own
REST calls against a live key, or a real audio round-trip through any engine in a live LiveKit room
(needs a real mic — see Sandbox limitations).

### Session-scoped proctoring events — replacing the old global in-memory list

The single architectural gap `docs/handoffs/proctoring.md` named as blocking the staff report's
integrity timeline (previously hardcoded `None`) and the cohort triage queue's integrity rows
(previously hardcoded `"not_available"`) — both are now real. New `proctoring_events` table
(`session_id` FK, RLS via the same EXISTS-back-to-`interview_sessions` pattern `turns`/`claims`
already use). `POST /api/proctoring/events` now requires `session_id` at the batch level;
`server/static/proctoring.js`/`monaco-coding.js`/`lockdown.js` all queue events client-side until
`agent.py`'s new `publish_session_started` data-channel message tells the browser its session_id
(the ONLY channel the browser has for learning it — session identity is minted inside the agent
process, per this project's own "session_id lives in exactly one place" convention).

**A real, serious bug found only by running the new permanent test
(`tests/test_session_scoped_proctoring.py`) against live Postgres**: `client_timestamp` arrives from
the browser as a JSON string (`new Date().toISOString()`), but asyncpg flatly rejects a raw string for
a `TIMESTAMPTZ` column (`DataError: expected a datetime.date or datetime.datetime instance, got
'str'`) — and `server/main.py`'s own "proctoring must never crash the interview" try/except around
every event insert was silently swallowing that error. **No proctoring event had actually been
persisting at all** since this table was introduced, until this was found and fixed —
`ProctoringEvent.client_timestamp` is now typed `datetime` (Pydantic parses the ISO string correctly
at the API boundary) instead of `str`. Confirmed fixed with a real end-to-end round trip: a real
`ProctoringEventBatch` through the real `ingest_proctoring_events()` handler, against real Postgres,
read back via `db.get_proctoring_events()` and confirmed present.

**Verified — live, real Postgres**: cross-tenant isolation for this specific new table (same class of
check `test_tenancy_isolation.py` already does for other tables); cross-SESSION isolation WITHIN the
same tenant (a new risk class this table specifically introduces — two sessions in one organization
must not see each other's events, confirmed live, not assumed from the WHERE clause);
`payload`/`client_timestamp` come back as usable Python types (dict, ISO string), not raw JSONB
text/asyncpg datetime objects. `server/reports.py`'s integrity timeline and
`server/cohort_analytics.py`'s triage queue's `large_paste_events`/`flagged_integrity_episodes` (both
previously `"not_available"`) now read real data via `db.get_proctoring_events_for_candidates`.

### Deeper gaze integration (`server/static/proctoring.js`, `server/gaze_aggregation.py`)

Building on the existing head-pose heuristic, not replacing it (a trained iris-tracking model remains
out of realistic scope — no camera, no training data in this sandbox):

- **Personal baselining** (DPR §17.4): the gaze calibration screen's CENTER point now ALSO samples
  the candidate's own resting yaw/pitch angle (`computeYawPitch`, extracted as its own pure function
  so calibration can reuse the exact trig `classifyZone()` uses, not a drifted copy) and
  `computePersonalOffset()` averages those samples into a per-session `yawOffset`/`pitchOffset`,
  subtracted from every live reading before the fixed 12°/18° thresholds apply. Only applied when
  calibration was itself reliable (`calibration_quality >= 0.7`) — an unreliable run's own angle
  samples are just as untrustworthy as its on/off-screen classification. Zero (no correction) for
  anyone who skips calibration — not a silent behavior change from before this phase.
- **Gaze×keystroke cross-referencing** (DPR §17.2): `monaco-coding.js`'s existing (throttled)
  `keystroke_heartbeat` is now ALSO logged as a session-scoped proctoring event — previously it only
  reached the live agent's watchdog, never persisted anywhere `gaze_aggregation.py` (a different
  process) could read it back from. `flag_gaze_during_active_typing()` adds a `flagged_during_typing`
  bool to each gaze episode that overlaps a nearby keystroke (within `KEYSTROKE_PROXIMITY_MS=5000`) —
  a candidate whose gaze leaves the screen for an extended stretch WHILE keystrokes keep arriving is a
  materially different signal than simply looking away while idle. Still just an additional flag,
  never a verdict — same DPR §4/§17.1 principle every other signal in this codebase follows.

**Verified:** `computeYawPitch`/`computePersonalOffset` directly unit-tested under Node (round-trip
angle recovery, mean-of-samples, empty/null -> zero offset never NaN).
`flag_gaze_during_active_typing` directly unit-tested: a keystroke landing inside an episode's window
correctly flags it, an episode with no nearby keystroke correctly doesn't, `on_screen` episodes are
never flagged regardless of keystrokes (not a `FLAGGED_ZONES` member), the input episode list is not
mutated, and a completely keystroke-free event list produces an all-`False` result without crashing.

### Proctored lockdown, fully wired (`server/static/lockdown.js` into `index.html`)

`initLockdown()` now actually runs from the Join button's click handler (a real user gesture, required
for the Fullscreen API) — requests fullscreen, listens for exit, and shows a real "click to resume"
overlay (`resumeFullscreen()`, a fresh user gesture as the API requires). Keyboard-shortcut blocking
(copy/paste/cut/print/devtools/view-source) and right-click-menu blocking were already scaffolded;
new this phase: REAL `copy`/`cut` DOM event listeners with `preventDefault()`, catching the case where
copy/cut is triggered via the browser's own context menu rather than a keyboard shortcut (which the
keydown classifier alone can't see). All lockdown events now flow through the same session-scoped
`/api/proctoring/events` pipe as everything else (`setSessionId`, same queue-until-known pattern as
`proctoring.js`).

**Still permanently impossible from a web page, unchanged, stated plainly rather than silently
attempted**: browser-extension detection/disabling, true fullscreen force-lock (Esc always works, a
deliberate browser safety guarantee), OS-level shortcut interception (Alt+Tab etc. never reach a web
page), and screenshot/screen-recording prevention. See `docs/handoffs/interview-lockdown.md`'s own
"what's not possible" section — unchanged, still accurate.

**Verified:** `classifyKeydownEvent` unit-tested (unchanged from before this phase). The page loads
clean in a real browser with `lockdown.js` imported and wired (zero console errors). **Not verified:**
actual fullscreen-exit/re-entry behavior or cross-browser keyboard-shortcut-blocking consistency (this
sandbox's one available browser only, not a Chrome/Firefox/Safari matrix).

### Device pre-flight check (`server/static/device-check.js`)

A new gating screen before consent/resume/proctoring: browser-support feature-detection
(`getUserMedia`/`RTCPeerConnection`/`AudioContext`), a real round-trip-latency measurement against a
new no-auth `GET /api/ping` (median of 3 samples, informational only, never blocks), and mic/camera
PRESENCE checks (an RMS-energy level meter for the mic, a live `<video>` preview for the camera — no
face-detection model here, deliberately kept out of this screen's scope, that stays gaze work's
territory) plus a built-in oscillator test tone the candidate confirms hearing. Deliberately NO
background-noise-quality gate — that's audio-integrity monitoring, the same family as second-voice
detection, explicitly excluded from this screen's scope per the approved plan.

**Verified — live, in a real browser, via a real running server**: the browser-support check reports
"supported"; the latency check returned a REAL measurement (116ms) against the real `/api/ping`
endpoint; camera/mic denial (`NotAllowedError`, since this specific sandboxed browser has no device
access) is caught and rendered exactly as designed, not a crash. The pure functions
(`classifyBrowserSupport`, `rmsOf`, `classifyMicLevel`, `medianLatencyMs`) are also directly
unit-tested under Node. **Not verified:** the success path for a real mic/camera grant (needs a real
device, see Sandbox limitations).

### Always-visible live transcript (agent.py + index.html)

`agent.py`'s existing `conversation_item_added` listener (already persisting every turn to Postgres)
now unconditionally publishes `{"type": "transcript_line", "role": "interviewer", "text": ...}` for
assistant-role turns — previously this only existed for the degraded-to-text fallback panel
(`interviewer_reply_text`). Never the candidate's own answers, matching the product ask exactly
("only give the transcript of the question"). `index.html` renders it in a new, always-visible panel.

### 90s keystroke-idle coding-stage trigger (DPR §11.5's previously-missing third trigger)

`InterviewState.is_keystroke_idle()` (pure, defaults `last_keystroke_at` to the coding stage's own
start time so "never typed at all" correctly counts as idle, not a `None`-guarded exemption) is now
checked alongside the existing time-budget check in `coding_stage_watchdog` — fed by the SAME
`keystroke_heartbeat` message the gaze cross-reference above also consumes. `monaco-coding.js`
publishes it (throttled to once per 10s) on every editor content change while the coding stage is
visible.

**Verified:** `is_keystroke_idle`/`record_keystroke`/the `advance()`/`jump_to_wrap()` reset-on-coding-
stage-entry logic all directly unit-tested (not idle outside a coding stage, idle immediately at
threshold=0, not idle at a very high threshold, resets correctly on `record_keystroke()`, `jump_to_wrap`
correctly leaves it unset since wrap is never a coding stage).

### Real infrastructure this phase — what changed for everyone running this locally

- **Postgres**: this phase's dev machine had a native Postgres 18 Windows service already running
  (port 5432, unrelated to this project's own docker-compose Postgres) — used directly for a large
  part of this phase's live verification. `docker compose up`'s own `postgres` service (port 55432,
  this project's existing port-conflict-override convention) was ALSO run for real later this phase
  and is what the permanent tests under `tests/` default to.
- **MinIO is effectively DEAD as a free Docker image** — confirmed live, not assumed: `minio/minio`
  on Docker Hub and `quay.io/minio/minio` both refuse anonymous pulls on every tag tried (401/access-
  denied), and MinIO's direct binary distribution (`dl.min.io`) returns `410 Gone`. `infra/docker-
  compose.yml`'s `minio` service is now `objectstore`, running `chrislusf/seaweedfs` (Apache-2.0,
  pulls freely) — every `shared/object_storage.py` operation was individually re-verified against a
  real, live SeaweedFS S3 gateway. Env var names (`MINIO_ENDPOINT_URL` etc.) intentionally unchanged.
- **LiveKit**: confirmed reachable (`HTTP 200` on `:7880`) once `docker compose up` actually ran this
  phase.
- **Judge0 execution is STILL blocked**, failure mode changed: previously a hang (the earlier
  Live-infra verification section below), now an immediate `"Internal Error" / "No such file or
  directory @ rb_sysopen - /box/script.py"` — `isolate`'s sandbox still can't set up its execution box
  under this host's cgroup v2-only WSL2 VM (same root cause, judge0/judge0#583, different symptom).
  Not a code bug; needs a real Linux Docker host.
- **A real static-files startup bug**, found only by actually launching the server through a
  non-standard wrapper: `StaticFiles(directory="static", ...)` used a bare relative path (resolves
  against process cwd, which depends entirely on launch method) — now
  `Path(__file__).resolve().parent / "static"`, always correct regardless of how/from-where the
  process is started.

## Prerequisites

- Docker Desktop running (now also starts Postgres AND self-hosted Judge0 — see
  `infra/docker-compose.yml` — no separate installs, no extra API keys for Judge0)
- A free Deepgram key: https://console.deepgram.com/signup
- A free OpenRouter key: https://openrouter.ai/keys
- Python 3.10+
- Node.js (only if you're testing the browser-side `.js` files' pure logic locally, e.g.
  `node server/static/vad-gate.js`-style syntax checks — not needed to actually run the app)

## Setup (3 processes, 3 terminals — 4th optional, for evaluation)

**1. LiveKit server + Postgres + Judge0 + Redis + MinIO**
```bash
cd infra
docker compose up
```
This now starts 8 containers: `livekit`, `postgres` (pgvector-enabled — Batch 5's question-bank
embedding column needs the extension available, even though it's unused today), Judge0's 4-service
topology (`judge0-server`, `judge0-workers`, `judge0-db`, `judge0-redis`), the app's own `redis`
(hot `InterviewState`, separate from Judge0's), and `minio` (object storage — resumes, code
submissions). First startup will take longer while Docker pulls all the images. `POSTGRES_HOST_PORT`/
`REDIS_HOST_PORT`/`MINIO_HOST_PORT`/`MINIO_CONSOLE_HOST_PORT` in `infra/.env` override the default
host ports if any conflict with something else already running (see `infra/.env.example`).
Leave this running. LiveKit uses fixed, well-known dev credentials (`devkey`/`secret`); Postgres/
Redis/MinIO all use hardcoded local-only passwords — never expose this configuration to the internet.

**Optional: seed the curated question banks** (Batch 5, DPR §15 — only needed to see the
Java+Spring/MERN `stack_fundamentals`/`scenario` stages draw from curated content instead of
improvising):
```bash
cd shared
python question_bank.py
```

**2. Voice agent worker**
```bash
cd agent
pip install -r requirements.txt
cp .env.example .env
# edit .env: fill in DEEPGRAM_API_KEY and OPENROUTER_API_KEY
python agent.py dev
```
This is the process that actually joins the LiveKit room and runs the STT→LLM→TTS pipeline. It
sits idle waiting for a room to appear.

**3. Resume/token server + frontend**
```bash
cd server
pip install -r requirements.txt
cp .env.example .env
# edit .env: fill in OPENROUTER_API_KEY (used for resume extraction; LiveKit defaults are fine as-is)
uvicorn main:app --reload --port 8000
```

Then open **http://localhost:8000**, upload a resume (or click "Skip"), then click "Join Interview"
and allow mic access. The agent worker (terminal 2) will log that it joined the room and start
speaking — its opening question will reference your resume if you uploaded one.

**4. Evaluator (optional — run after a session completes)**
```bash
cd evaluator
pip install -r requirements.txt
cp .env.example .env
# edit .env: fill in OPENROUTER_API_KEY (or use --watch to run continuously in the background)
python evaluate_session.py --watch
```
Or evaluate one specific session and exit: `python evaluate_session.py <session_id>` (find the
`session_id` in the agent's terminal 2 logs, logged at session start).

## Troubleshooting

- **Agent never speaks**: check terminal 2's logs — most likely a missing/invalid `DEEPGRAM_API_KEY`
  or `OPENROUTER_API_KEY`, or the free OpenRouter model you picked is rate-limited/unavailable
  (swap `OPENROUTER_MODEL` in `agent/.env` for another `:free` model from
  https://openrouter.ai/models?max_price=0).
- **Browser can't connect**: confirm `docker compose ps` shows the `livekit` container healthy,
  and that ports 7880-7882 aren't in use by anything else.
- **No audio in either direction**: check the browser mic permission prompt wasn't blocked, and
  that `agent-audio` element isn't muted by the browser's autoplay policy — click anywhere on the
  page once if audio doesn't start.
- **"turn-detector model unavailable" warning in agent logs**: harmless — it downloads on first
  use and falls back to VAD-only endpointing until it does. Confirmed working as designed.
- **"Could not initialize session persistence" warning in agent logs**: confirm `docker compose ps`
  shows the `postgres` container healthy, and that `DATABASE_URL` in `agent/.env` matches the
  compose file's credentials. The interview still runs fine without it — persistence failures are
  logged, never block the session — but no transcript will exist afterward.
- **Resume upload succeeds but questions are still generic**: the agent fetches resume context from
  the server (`RESUME_SERVER_URL`, default `http://localhost:8000`) *at the moment it joins the
  room* — upload the resume before clicking "Join Interview", not after.
- **Resume upload returns 422 "could not extract any text"**: you uploaded a scanned/image-only PDF.
  This prototype's text extraction can't read it — see the "Resume-grounded questions" section above.
- **"Camera unavailable" even though you have a webcam**: check your OS/browser didn't block the
  permission prompt outright (look for a blocked-icon in the address bar) — this is by design a
  non-blocking failure, so it won't stop you from clicking "Join Interview" either way.
- **`gaze_zone_change` fires constantly / never fires**: the yaw/pitch thresholds in
  `classifyZone()` (`proctoring.js`) are unturned guesses — adjust the `12`/`18` degree constants
  against your own camera and lighting.
- **`POST /api/coding/execute` returns a 502**: Judge0 isn't up yet or isn't reachable. Check
  `docker compose ps` for all four `judge0-*` containers, and that `JUDGE0_URL` in `server/.env`
  matches (default `http://localhost:2358`). Judge0's own containers take noticeably longer to
  become ready than LiveKit/Postgres on first `docker compose up` — give it a minute before testing.
- **There's no coding UI to test against at all**: expected right now — the Monaco editor and the
  agent↔browser data channel haven't been built yet. See the "Coding" section's "Still to do"
  subsection above; the backend (`/api/coding/*` endpoints, Judge0, `coding_score`) can still be
  exercised directly with `curl` even without a browser UI.

## Cost

Both Deepgram and OpenRouter's free model are effectively free at prototype/demo volume — Deepgram
gives free trial credit, the OpenRouter model costs nothing per the `:free` suffix (rate-limited,
not metered). This is not a cost estimate for production volume — see `PLAN.md` §20 for that.

**End-to-end buildout phase update**: the default provider for BOTH LLM (`LLM_PROVIDER=ollama`) and
voice (`VOICE_PROVIDER=sarvam`, falling back to local `whisper`/`piper` if unavailable) can now be
entirely $0 with no API key at all, if you run a local Ollama server — see `shared/llm_client.py`'s
`_OLLAMA_DEFAULTS` and `shared/voice_client.py`'s local-engine section above. Local inference is
CPU/GPU-bound on your own hardware instead of metered by a remote API — genuinely free, but "free"
here means your machine's own compute, not zero latency (see `voice_client.py`'s own note on real
measured local-inference timing, which can be much slower than a cloud API for a large model).
