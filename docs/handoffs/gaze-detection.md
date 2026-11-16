# Handoff: Gaze detection

Read this before touching gaze-related code — it points at exactly what exists, what's tested
against what, and what the original requirements ask for that isn't built yet. Same read-first
convention as the repo's own `HANDOVER.md`: don't re-derive this from scratch, the file paths and
line-level pointers below are the actual current state, not a plan.

## Where the code lives

| Piece | File | Key functions |
|---|---|---|
| Live face/gaze detection loop | `prototype/voice-agent-livekit/server/static/proctoring.js` | `loadFaceLandmarker()`, `classifyZone()`, `detectLoop()` |
| Gaze calibration sequence | same file | `computeCalibrationQuality()` (pure), `runGazeCalibration()` (camera/timing wiring), `sampleAtPoint()` |
| Episode aggregation (turns the raw event log into start/end/duration episodes) | `prototype/voice-agent-livekit/server/gaze_aggregation.py` | `derive_gaze_episodes()` (pure) |
| Event ingestion + read-back endpoints | `prototype/voice-agent-livekit/server/main.py` | `POST /api/proctoring/events`, `GET /api/proctoring/gaze-episodes` |
| Candidate-facing UI (calibration button, zone badge, log) | `prototype/voice-agent-livekit/server/static/index.html` | sections "2. Video proctoring", "2a2. Gaze calibration" |

The module docstring at the top of `proctoring.js` and the docstring at the top of
`gaze_aggregation.py` are both current and accurate — read them, they list the same simplifications
this doc summarizes below plus a few line-level details this doc doesn't repeat.

## What actually exists today

- **Detection runs entirely client-side** (MediaPipe FaceLandmarker, WASM, in-browser) — raw video
  frames never leave the browser. Only discrete events are POSTed to the server, batched every 4s
  (`FLUSH_INTERVAL_MS`). This is a hard architectural constraint carried through from DPR §17/§4:
  **no combined "cheating score" anywhere, ever** — proctoring produces observations for human
  review, never a verdict. Don't add one.
- **Zone classification is head-pose only** (`classifyZone()`, `proctoring.js:109`): reads yaw/pitch
  out of MediaPipe's facial transformation matrix and buckets into `on_screen` / `off_left` /
  `off_right` / `off_down` via two hardcoded angle thresholds (18°/12°). This is explicitly the
  **lower-reliability** signal per the DPR's own reasoning ("normal while thinking") — it is NOT the
  real iris-based classifier the original design calls for. Thresholds are unturned guesses, never
  calibrated against real recordings.
- **Calibration** (`runGazeCalibration()`): 5-point sequence (center + 4 corners), 4s/point, samples
  the SAME head-pose classifier above at each point, and reports a quality fraction
  (`computeCalibrationQuality()` — pure, unit-tested) with a 0.7 reliability threshold. This is what
  the screenshot you attached is showing conceptually (a calibration flow with a quality/reliability
  result) — this repo's own calibration UI is simpler (a single result badge in `index.html`, not the
  richer per-point stats panel in your screenshot), but the underlying mechanism is the same idea.
- **Episode aggregation** (`derive_gaze_episodes()`): turns the flat `gaze_zone_change` event log
  into start/end/duration episodes, flags ones in a distraction zone lasting ≥3s
  (`FLAG_DURATION_THRESHOLD_MS`). `mean_confidence` is a hardcoded placeholder `1.0` for every
  episode — there's no real per-frame confidence to report yet, since the head-pose heuristic
  doesn't produce one the way a trained classifier would.

## What's verified, and against what (don't blur these together)

- `computeCalibrationQuality()` and `derive_gaze_episodes()` are **pure functions, directly unit
  tested** with synthetic inputs (no camera, no real detection) — confirmed correct arithmetic/
  threshold logic, nothing about real gaze accuracy.
- The full calibration UI flow (button → 5-point sequence → quality badge) was **loaded and clicked
  in a real browser** — confirmed it doesn't crash and the UI updates, NOT confirmed against a real
  human's real gaze (no ground truth was ever established).
- **Nothing about REAL gaze accuracy has ever been measured.** There is no pilot data, no honest
  group vs. scripted-cheat group, nothing — DPR's own §17.6 validation study is explicitly excluded
  from this prototype's scope (needs real consented participants this sandbox has no access to).
  Don't treat anything currently working as "accurate," only as "runs without crashing."

## What the original requirements ask for that is NOT built at all

From the most recent requirements meeting, verbatim: **"eye scanning for people with glasses
(reflections handling)."** This is a real, named requirement with zero implementation anywhere in
this codebase — `classifyZone()`'s head-pose approach doesn't even look at eyes/irises at all, so it
happens to be somewhat glasses-agnostic by accident (it never tries to see through a lens in the
first place), but that also means it isn't doing real gaze tracking, just head orientation. If you
build real iris-based gaze detection, glasses reflections (glare obscuring the iris, lens
distortion at wide angles) become a real problem you'll need to solve — likely either a
lighting-normalization pass before landmark detection, or leaning on MediaPipe's iris landmarks
(already available in `FaceLandmarker`'s output, not currently read at all — see below) with a
confidence/quality signal that can fall back to head-pose when iris detection is unreliable, rather
than silently guessing.

## Realistic next steps, roughly in order of value

1. **Switch from head-pose to iris-based classification.** MediaPipe's FaceLandmarker (already
   loaded, already running) outputs full facial landmarks including iris points — `classifyZone()`
   currently only reads `facialTransformationMatrixes`, ignoring the landmark array entirely. This is
   the single highest-value change: it's the actual signal DPR's design calls for, and the model is
   already loaded, so this is a classification-logic change, not a new dependency.
2. **Real per-frame confidence**, replacing `gaze_aggregation.py`'s `mean_confidence: 1.0` placeholder
   — once a real classifier exists, thread its actual confidence through; the aggregation logic
   itself doesn't need to change (see that file's own docstring, it already says this).
3. **Glasses/reflection handling** — see above; likely needs real test recordings with glasses-
   wearing subjects to even evaluate, which this sandbox doesn't have. Flag to whoever owns pilot
   recruitment (DPR §17.6/§23 both need real participants anyway).
4. **Personal baselining against the candidate's own warmup** (DPR §17.4) — not built at all;
   `runGazeCalibration()` calibrates against fixed screen points, not the candidate's own natural
   gaze pattern while genuinely thinking/answering.
5. **Tune the angle thresholds** (currently 18°/12°, unturned guesses) against real recordings once
   any are available — same recording-access dependency as #3.

## Don't duplicate this

`proctoring.js`'s `wireDeterministicListeners()` already handles `focus_loss`/`focus_regained`/
`window_blur` (tab-switch / window-blur detection) and `paste_event` — these are a DIFFERENT feature
(browser-level focus, not camera-based gaze) that happens to live in the same file. If you're also
picking up the "lockdown" feature (fullscreen lock, keyboard shortcut blocking), see
`docs/handoffs/interview-lockdown.md` instead — it explicitly builds on top of this same
focus-detection code rather than reimplementing it.
