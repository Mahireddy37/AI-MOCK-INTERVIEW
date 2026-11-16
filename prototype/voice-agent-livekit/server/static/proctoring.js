/*
 * Client-side video proctoring prototype.
 *
 * Mirrors PLAN.md §13 / DPR §17: detection runs entirely on-device, raw video
 * frames never leave the browser — only discrete EVENTS are POSTed to the
 * server, batched. There is no combined "cheating score" anywhere in this
 * file, on purpose: the DPR is explicit that proctoring produces observations
 * for human review, never a verdict (§4, §17.1).
 *
 * Documented simplifications vs. the real design:
 *   - Gaze zone is approximated from MediaPipe's head-pose (facial
 *     transformation matrix: yaw/pitch), not the trained iris-based zone
 *     classifier in DPR §17.3. Head pose is explicitly called out in DPR
 *     §17.2 as a *lower*-reliability signal on its own ("normal while
 *     thinking") — this prototype leans on it alone, so treat its
 *     "gaze_zone_change" events as a rough proxy, not the real signal.
 *   - No personal baselining against the candidate's own warm-up (§17.4),
 *     no calibration sequence/quality score (§17.3), no second-voice
 *     diarization, no paste-vs-typing cross-reference. Focus-loss and paste
 *     detection ARE real (browser APIs are reliable, deterministic signals
 *     per §17.2) and not simplified.
 *   - Yaw/pitch thresholds below are unturned guesses, not tuned on real
 *     recordings as DPR §11.4/§17.6 requires for the production thresholds.
 */

const FACE_LANDMARKER_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const WASM_BASE_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";

const DETECTION_INTERVAL_MS = 400; // ~2.5fps — generous for a JS/WASM loop on a laptop webcam
const FLUSH_INTERVAL_MS = 4000;
const MAX_LOG_LINES = 30;

let eventQueue = [];
let faceLandmarker = null;
let stream = null;
let running = false;
let lastFaceCount = null;
let lastZone = null;
let sessionId = null;

// End-to-end buildout phase: proctoring can start (camera/gaze calibration,
// baseline attention check) well BEFORE the LiveKit session exists — the
// agent picks session_id independently once it joins the room, after "Join
// Interview" is clicked (see agent.py's publish_session_started and
// index.html's handling of the `session_started` data-channel message).
// Events generated before that arrives simply accumulate in eventQueue
// (flushEvents below is a no-op without a sessionId) rather than being
// dropped — the very next flush tick after setSessionId() is called sends
// everything queued so far, batched together. Capped so a candidate who
// lingers a long time on the pre-join screens without ever joining doesn't
// grow this unboundedly.
const MAX_QUEUED_BEFORE_SESSION = 500;

export function setSessionId(id) {
  sessionId = id;
}

let els = {};
let calibrationQuality = null;
let calibrationReliable = null;

export function initProctoring({ videoEl, statusEl, logEl, zoneEl, toggleBtn }) {
  els = { videoEl, statusEl, logEl, zoneEl, toggleBtn };
  toggleBtn.addEventListener("click", () => (running ? stop() : start()));
  wireDeterministicListeners();
  setInterval(flushEvents, FLUSH_INTERVAL_MS);
}

function setStatus(text, kind) {
  els.statusEl.innerHTML = `<span class="dot ${kind || "idle"}"></span>${text}`;
}

function logEvent(event_type, payload = {}) {
  const evt = { event_type, client_timestamp: new Date().toISOString(), payload };
  eventQueue.push(evt);
  if (!sessionId && eventQueue.length > MAX_QUEUED_BEFORE_SESSION) {
    eventQueue.splice(0, eventQueue.length - MAX_QUEUED_BEFORE_SESSION);
  }
  const line = document.createElement("div");
  line.className = "proctor-log-line";
  line.textContent = `${new Date(evt.client_timestamp).toLocaleTimeString()} — ${event_type}${
    payload && Object.keys(payload).length ? " " + JSON.stringify(payload) : ""
  }`;
  els.logEl.prepend(line);
  while (els.logEl.children.length > MAX_LOG_LINES) els.logEl.removeChild(els.logEl.lastChild);
}

async function flushEvents() {
  if (eventQueue.length === 0 || !sessionId) return;
  const batch = eventQueue.splice(0, eventQueue.length);
  try {
    await fetch("/api/proctoring/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session_id: sessionId, events: batch }),
    });
  } catch (e) {
    // Proctoring must never block the interview (PLAN.md §13/§21) — a failed
    // flush just gets logged locally and dropped, not retried into a backlog.
    console.warn("proctoring event flush failed", e);
  }
}

// Deterministic, reliable signals — no ML involved (DPR §17.2 rates these "High").
function wireDeterministicListeners() {
  document.addEventListener("visibilitychange", () => {
    logEvent(document.hidden ? "focus_loss" : "focus_regained");
  });
  window.addEventListener("blur", () => logEvent("window_blur"));
  window.addEventListener("paste", (e) => {
    const text = (e.clipboardData || window.clipboardData)?.getData("text") || "";
    logEvent("paste_event", { char_count: text.length });
  });
}

async function loadFaceLandmarker() {
  const vision = await import(
    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs"
  );
  const filesetResolver = await vision.FilesetResolver.forVisionTasks(WASM_BASE_URL);
  return vision.FaceLandmarker.createFromOptions(filesetResolver, {
    baseOptions: { modelAssetPath: FACE_LANDMARKER_MODEL_URL, delegate: "GPU" },
    outputFacialTransformationMatrixes: true,
    runningMode: "VIDEO",
    numFaces: 2, // detect up to 2 so "second face in frame" is distinguishable from "no face"
  });
}

/**
 * Pure — extracted from classifyZone() below so gaze calibration can reuse
 * the exact same yaw/pitch math to sample a candidate's own resting head
 * angle (end-to-end buildout phase's personal-baselining addition), not a
 * second, drifted copy of the trig.
 */
export function computeYawPitch(matrixData) {
  const yaw = Math.asin(clamp(-matrixData[2], -1, 1)) * (180 / Math.PI);
  const pitch = Math.asin(clamp(matrixData[6], -1, 1)) * (180 / Math.PI);
  return { yaw, pitch };
}

// End-to-end buildout phase: personal baselining (DPR §17.4) — a candidate's
// own natural resting head angle, sampled once at gaze calibration's CENTER
// point (see computePersonalOffset/runGazeCalibration below), subtracted
// from every live yaw/pitch reading before the fixed thresholds apply. Zero
// until calibration runs — classifyZone() behaves exactly as before this
// phase for anyone who skips calibration, not a silent behavior change.
let yawOffset = 0;
let pitchOffset = 0;

/**
 * Pure: given a list of {yaw, pitch} samples (from the calibration center
 * point), returns their mean as the candidate's personal offset. Deliberately
 * a plain mean, not a trimmed one — the calibration window is short (a few
 * seconds) and any real outlier is more likely a face-detection glitch than
 * a genuine second resting posture; a trimmed mean would need more samples
 * than this window realistically provides to be worth the complexity.
 * Returns {yaw: 0, pitch: 0} for an empty list — "no baseline" must mean
 * "no correction," never a NaN silently corrupting every later reading.
 */
export function computePersonalOffset(centerSamples) {
  if (!centerSamples || centerSamples.length === 0) return { yaw: 0, pitch: 0 };
  const sumYaw = centerSamples.reduce((s, p) => s + p.yaw, 0);
  const sumPitch = centerSamples.reduce((s, p) => s + p.pitch, 0);
  return { yaw: sumYaw / centerSamples.length, pitch: sumPitch / centerSamples.length };
}

function classifyZone(matrixData) {
  // matrixData: Float32Array(16), row-major 4x4. Rotation sub-block gives a
  // rough yaw (left/right) and pitch (up/down) in degrees. See file header
  // re: this being an unturned heuristic, not the real trained classifier.
  const { yaw: rawYaw, pitch: rawPitch } = computeYawPitch(matrixData);
  const yaw = rawYaw - yawOffset;
  const pitch = rawPitch - pitchOffset;
  if (pitch > 12) return "off_down";
  if (yaw > 18) return "off_left";
  if (yaw < -18) return "off_right";
  return "on_screen";
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function updateZoneBadge(zone) {
  els.zoneEl.textContent = zone;
  els.zoneEl.className = `zone-badge zone-${zone}`;
}

async function detectLoop() {
  if (!running) return;
  if (faceLandmarker && els.videoEl.readyState >= 2) {
    const result = faceLandmarker.detectForVideo(els.videoEl, performance.now());
    const faceCount = result.faceLandmarks.length;

    if (faceCount !== lastFaceCount) {
      if (faceCount === 0) logEvent("face_absent");
      else if (faceCount === 1 && lastFaceCount === 0) logEvent("face_reacquired");
      else if (faceCount >= 2) logEvent("second_face_detected", { count: faceCount });
      lastFaceCount = faceCount;
      if (faceCount === 0) updateZoneBadge("face_absent");
    }

    if (faceCount === 1 && result.facialTransformationMatrixes?.[0]) {
      const zone = classifyZone(result.facialTransformationMatrixes[0].data);
      if (zone !== lastZone) {
        // DPR §17.3: gaze output should be tagged with the session's
        // calibration quality, not reported as flatly reliable — a reviewer
        // reading this event later needs to know whether to trust it.
        logEvent("gaze_zone_change", { zone, calibration_quality: calibrationQuality, calibration_reliable: calibrationReliable });
        updateZoneBadge(zone);
      }
      lastZone = zone;
    }
  }
  setTimeout(detectLoop, DETECTION_INTERVAL_MS);
}

async function start() {
  els.toggleBtn.disabled = true;
  setStatus("Requesting camera access…", "idle");
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { width: 480, height: 360 }, audio: false });
  } catch (e) {
    // Never blocks the interview — see PLAN.md §21 (camera/mic permission loss
    // row) and §9.7. This is advisory UI only.
    setStatus(`Camera unavailable (${e.name}) — interview can proceed unmonitored.`, "error");
    els.toggleBtn.disabled = false;
    return;
  }

  els.videoEl.srcObject = stream;
  await els.videoEl.play();

  setStatus("Loading face model…", "idle");
  try {
    faceLandmarker = await loadFaceLandmarker();
  } catch (e) {
    setStatus(`Face model failed to load (${e.message}) — interview can proceed unmonitored.`, "error");
    stopStream();
    els.toggleBtn.disabled = false;
    return;
  }

  running = true;
  lastFaceCount = null;
  lastZone = null;
  logEvent("proctoring_started");
  setStatus("Monitoring active.", "live");
  els.toggleBtn.textContent = "Stop Monitoring";
  els.toggleBtn.disabled = false;
  detectLoop();
}

function stopStream() {
  if (stream) {
    stream.getTracks().forEach((t) => t.stop());
    stream = null;
  }
  els.videoEl.srcObject = null;
}

function stop() {
  running = false;
  logEvent("proctoring_stopped");
  stopStream();
  updateZoneBadge("—");
  setStatus("Monitoring stopped.", "idle");
  els.toggleBtn.textContent = "Start Monitoring";
  flushEvents();
}

/*
 * Attention checks — DPR §18.
 *
 * Independent of the camera-based detection above (attention checks don't
 * need MediaPipe or even a camera at all) but shares the same event
 * queue/batching — this is the ONLY overlap between the two features.
 *
 * Deviation from DPR §18, documented: "Placement: turn boundaries only,
 * never mid-answer" assumes the proctoring layer knows where interview turn
 * boundaries are. This prototype's proctoring code runs independent of the
 * voice agent process (see PLAN.md's module boundaries) with no live signal
 * about turns, so challenges here fire on randomized intervals only, with NO
 * turn-boundary awareness. Directionally faithful (randomized, spaced out,
 * never in the first two minutes) but can in principle land mid-answer,
 * which the real design explicitly avoids.
 *
 * ?fast_attention_checks in the URL shortens every delay below for testing —
 * see TEST_MODE. Never enabled by default.
 */

const TEST_MODE = new URLSearchParams(location.search).has("fast_attention_checks");
const ATTENTION_MIN_DELAY_BEFORE_FIRST_MS = TEST_MODE ? 1000 : 120_000; // DPR: never in first 2 minutes
const ATTENTION_INTERVAL_MIN_MS = TEST_MODE ? 800 : 60_000;
const ATTENTION_INTERVAL_MAX_MS = TEST_MODE ? 2000 : 180_000;
const ATTENTION_WINDOW_MS = TEST_MODE ? 2500 : 4000; // DPR: 3-5s window
const ATTENTION_RETRY_EXTENSION_MS = 2000; // DPR: "a retry at the longer window"
const ATTENTION_MIN_COUNT = 2;
const ATTENTION_MAX_COUNT = 4; // DPR: 2-4 per session
const TARGET_SIZE_PX = 28;
const TARGET_MARGIN_PX = 40;

let baselineLatencyMs = null;
let challengesShown = 0;
let totalChallengesPlanned = 0;
let activeChallengeTimer = null;

function randomInt(min, maxExclusive) {
  return Math.floor(min + Math.random() * (maxExclusive - min));
}

function createTargetEl(isBaseline) {
  const target = document.createElement("div");
  target.className = "attention-target";
  const maxX = Math.max(TARGET_MARGIN_PX + 1, window.innerWidth - TARGET_SIZE_PX - TARGET_MARGIN_PX);
  const maxY = Math.max(TARGET_MARGIN_PX + 1, window.innerHeight - TARGET_SIZE_PX - TARGET_MARGIN_PX);
  Object.assign(target.style, {
    position: "fixed",
    left: `${randomInt(TARGET_MARGIN_PX, maxX)}px`,
    top: `${randomInt(TARGET_MARGIN_PX, maxY)}px`,
    width: `${TARGET_SIZE_PX}px`,
    height: `${TARGET_SIZE_PX}px`,
    borderRadius: "50%",
    background: isBaseline ? "#2da85a" : "#2d6cdf",
    boxShadow: `0 0 0 6px ${isBaseline ? "rgba(45,168,90,0.25)" : "rgba(45,108,223,0.25)"}`,
    cursor: "pointer",
    zIndex: 9999,
  });
  document.body.appendChild(target);
  return target;
}

export function runBaselineAttentionCheck() {
  return new Promise((resolve) => {
    const renderedAt = performance.now();
    const target = createTargetEl(true);
    target.addEventListener(
      "click",
      () => {
        baselineLatencyMs = Math.round(performance.now() - renderedAt);
        target.remove();
        logEvent("attention_check_baseline", { latency_ms: baselineLatencyMs });
        resolve(baselineLatencyMs);
      },
      { once: true }
    );
  });
}

function presentChallenge(windowMs, isRetry) {
  const renderedAt = performance.now();
  const target = createTargetEl(false);

  const cleanup = () => {
    clearTimeout(activeChallengeTimer);
    target.remove();
  };

  target.addEventListener(
    "click",
    () => {
      const latencyMs = Math.round(performance.now() - renderedAt);
      cleanup();
      logEvent("attention_check_response", {
        latency_ms: latencyMs,
        missed: false,
        is_retry: isRetry,
        baseline_latency_ms: baselineLatencyMs,
      });
      scheduleNextChallenge();
    },
    { once: true }
  );

  activeChallengeTimer = setTimeout(() => {
    cleanup();
    if (!isRetry) {
      // DPR §18 tolerance: one free miss, then a retry at a longer window
      // BEFORE anything is recorded as a miss.
      presentChallenge(windowMs + ATTENTION_RETRY_EXTENSION_MS, true);
    } else {
      logEvent("attention_check_response", {
        latency_ms: null,
        missed: true,
        is_retry: true,
        baseline_latency_ms: baselineLatencyMs,
      });
      scheduleNextChallenge();
    }
  }, windowMs);
}

function scheduleNextChallenge() {
  if (challengesShown >= totalChallengesPlanned) return;
  const delay = randomInt(ATTENTION_INTERVAL_MIN_MS, ATTENTION_INTERVAL_MAX_MS);
  setTimeout(() => {
    challengesShown += 1;
    presentChallenge(ATTENTION_WINDOW_MS, false);
  }, delay);
}

export function startAttentionChecks() {
  totalChallengesPlanned = randomInt(ATTENTION_MIN_COUNT, ATTENTION_MAX_COUNT + 1);
  challengesShown = 0;
  setTimeout(() => {
    challengesShown += 1;
    presentChallenge(ATTENTION_WINDOW_MS, false);
  }, ATTENTION_MIN_DELAY_BEFORE_FIRST_MS);
}

/*
 * Screen capture state — DPR §22.1 lists screen_capture_started/stopped/
 * permission_revoked/track_ended as integrity_events subtypes; nothing
 * previously triggered them (no getDisplayMedia call existed anywhere in
 * this prototype). All four are observations only, exactly like every
 * other signal here — never blocking, never a verdict.
 *
 * Event mapping (browser APIs don't cleanly distinguish all four DPR names,
 * documented rather than papered over):
 *   - screen_capture_denied:        getDisplayMedia() promise rejects
 *                                   (permission denied / prompt dismissed)
 *   - screen_capture_started:       getDisplayMedia() resolves
 *   - screen_capture_stopped:       candidate clicks OUR "Stop Sharing"
 *                                   control (deliberate, in-app)
 *   - screen_capture_track_ended:   the track's native `ended` event fires
 *                                   WITHOUT us having initiated the stop —
 *                                   i.e. the browser's own sharing indicator
 *                                   was used, or the shared window/tab
 *                                   closed. This is the "stopped outside our
 *                                   control" signal DPR cares about; browsers
 *                                   don't expose a separate "permission
 *                                   revoked mid-share" event beyond this.
 */

let screenStream = null;
let screenStopRequestedByUs = false;
let screenEls = {};

export function initScreenCapture({ toggleBtn, statusEl }) {
  screenEls = { toggleBtn, statusEl };
  toggleBtn.addEventListener("click", () => (screenStream ? stopScreenCapture() : startScreenCapture()));
}

function setScreenStatus(text, kind) {
  screenEls.statusEl.innerHTML = `<span class="dot ${kind || "idle"}"></span>${text}`;
}

async function startScreenCapture() {
  if (!navigator.mediaDevices?.getDisplayMedia) {
    setScreenStatus("Screen sharing not supported in this browser — skipping, nothing blocked.", "error");
    return;
  }

  screenEls.toggleBtn.disabled = true;
  setScreenStatus("Requesting screen share…", "idle");

  try {
    screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
  } catch (e) {
    logEvent("screen_capture_denied", { error: e.name });
    setScreenStatus(`Screen share declined (${e.name}) — interview can proceed regardless.`, "error");
    screenEls.toggleBtn.disabled = false;
    return;
  }

  logEvent("screen_capture_started");
  setScreenStatus("Screen sharing active.", "live");
  screenEls.toggleBtn.textContent = "Stop Sharing";
  screenEls.toggleBtn.disabled = false;

  const [track] = screenStream.getVideoTracks();
  screenStopRequestedByUs = false;
  track.addEventListener("ended", () => {
    // Fires both when WE stop it (see stopScreenCapture, which sets the flag
    // first) and when the candidate uses the browser's own native "Stop
    // sharing" bar — the flag is what tells these two apart.
    if (!screenStopRequestedByUs) {
      logEvent("screen_capture_track_ended");
    }
    screenStream = null;
    setScreenStatus("Screen sharing ended.", "idle");
    screenEls.toggleBtn.textContent = "Share Screen";
    screenEls.toggleBtn.disabled = false;
  });
}

function stopScreenCapture() {
  if (!screenStream) return;
  screenStopRequestedByUs = true;
  logEvent("screen_capture_stopped");
  screenStream.getTracks().forEach((t) => t.stop()); // triggers the 'ended' listener above
}

/*
 * Gaze calibration — DPR §17.3.
 *
 * REINTERPRETED for this prototype's classifier, documented rather than
 * silently approximated: DPR describes a 5-point sequence used to calibrate
 * a fine-grained gaze-to-screen-coordinate REGRESSOR. This prototype's gaze
 * "classifier" (classifyZone() above) is a coarse head-pose heuristic, not a
 * regressor — a literal point-by-point spatial-accuracy calibration doesn't
 * map onto it the same way, since the heuristic doesn't distinguish WHERE
 * on-screen someone looks, only on-screen vs. off-screen.
 *
 * What this DOES measure, honestly: every one of the 5 calibration points
 * sits somewhere ON the visible screen, so a working camera/lighting/face-
 * detection setup should read "on_screen" with a face detected at ALL five.
 * calibration_quality = the fraction of sampled frames, across all 5 points,
 * that read exactly that. Low quality surfaces the real problems DPR cares
 * about here — poor lighting, face-detection dropouts, badly-tuned
 * thresholds — even though it isn't validating spatial accuracy the way a
 * real regressor's calibration would.
 *
 * Per DPR §17.3: "Where calibration quality is below threshold, gaze output
 * is marked unreliable for the session rather than reported as fact" — see
 * CALIBRATION_QUALITY_THRESHOLD and how every gaze_zone_change event above
 * carries calibration_quality/calibration_reliable alongside it.
 *
 * Split, same pattern as vad-gate.js: computeCalibrationQuality() is pure
 * and fully unit-testable with synthetic sample counts; runGazeCalibration()
 * is the untestable camera/timing wiring around it, kept as thin as possible.
 */

const CALIBRATION_TEST_MODE = new URLSearchParams(location.search).has("fast_calibration");
const CALIBRATION_POINTS = [
  { x: 0.5, y: 0.5, label: "center" },
  { x: 0.1, y: 0.1, label: "top-left" },
  { x: 0.9, y: 0.1, label: "top-right" },
  { x: 0.1, y: 0.9, label: "bottom-left" },
  { x: 0.9, y: 0.9, label: "bottom-right" },
];
// 5 points * 4s = 20s, the low end of DPR's stated 20-30s window.
const CALIBRATION_POINT_DURATION_MS = CALIBRATION_TEST_MODE ? 600 : 4000;
const CALIBRATION_SAMPLE_INTERVAL_MS = CALIBRATION_TEST_MODE ? 100 : 300;
const CALIBRATION_QUALITY_THRESHOLD = 0.7;

/**
 * Pure: given per-point {onScreenHits, totalSamples} counts, compute the
 * overall quality fraction and the reliability verdict. No camera, no DOM,
 * no timers — this is what makes it unit-testable with plain numbers.
 */
export function computeCalibrationQuality(perPointSamples) {
  const totalHits = perPointSamples.reduce((sum, p) => sum + p.onScreenHits, 0);
  const totalSamples = perPointSamples.reduce((sum, p) => sum + p.totalSamples, 0);
  const quality = totalSamples > 0 ? totalHits / totalSamples : 0;
  return { quality, reliable: quality >= CALIBRATION_QUALITY_THRESHOLD };
}

function createCalibrationTargetEl(point) {
  const target = document.createElement("div");
  target.className = "calibration-target";
  Object.assign(target.style, {
    position: "fixed",
    left: `calc(${point.x * 100}% - 12px)`,
    top: `calc(${point.y * 100}% - 12px)`,
    width: "24px",
    height: "24px",
    borderRadius: "50%",
    background: "#e0a854",
    boxShadow: "0 0 0 6px rgba(224,168,84,0.25)",
    zIndex: 9999,
  });
  document.body.appendChild(target);
  return target;
}

async function sampleAtPoint(point) {
  const target = createCalibrationTargetEl(point);
  let onScreenHits = 0;
  let totalSamples = 0;
  const rawSamples = [];  // end-to-end buildout phase: only the caller (runGazeCalibration) uses this, and only for the "center" point
  const endAt = performance.now() + CALIBRATION_POINT_DURATION_MS;

  while (performance.now() < endAt) {
    if (faceLandmarker && els.videoEl?.readyState >= 2) {
      const result = faceLandmarker.detectForVideo(els.videoEl, performance.now());
      totalSamples += 1;
      if (result.faceLandmarks.length === 1 && result.facialTransformationMatrixes?.[0]) {
        const matrixData = result.facialTransformationMatrixes[0].data;
        const zone = classifyZone(matrixData);
        if (zone === "on_screen") onScreenHits += 1;
        rawSamples.push(computeYawPitch(matrixData));
      }
    }
    await new Promise((r) => setTimeout(r, CALIBRATION_SAMPLE_INTERVAL_MS));
  }

  target.remove();
  return { point: point.label, onScreenHits, totalSamples, rawSamples };
}

/**
 * Runs the camera/model setup if needed (so calibration can run standalone,
 * before "Start Monitoring" is ever clicked — matching DPR's device-check
 * placement), then samples all 5 points in sequence. NOT unit-tested — needs
 * a real camera + timers; kept thin so the untestable surface stays small.
 */
export async function runGazeCalibration() {
  if (!faceLandmarker) {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { width: 480, height: 360 }, audio: false });
    } catch (e) {
      logEvent("gaze_calibration_skipped", { reason: e.name });
      return { quality: null, reliable: false };
    }
    els.videoEl.srcObject = stream;
    await els.videoEl.play();
    try {
      faceLandmarker = await loadFaceLandmarker();
    } catch (e) {
      logEvent("gaze_calibration_skipped", { reason: "model_load_failed" });
      return { quality: null, reliable: false };
    }
  }

  const perPoint = [];
  for (const point of CALIBRATION_POINTS) {
    perPoint.push(await sampleAtPoint(point));
  }

  const { quality, reliable } = computeCalibrationQuality(perPoint);
  calibrationQuality = Math.round(quality * 100) / 100;
  calibrationReliable = reliable;

  // End-to-end buildout phase (DPR §17.4 personal baselining): the "center"
  // point's raw yaw/pitch samples ARE the candidate's natural resting head
  // angle looking at the middle of their own screen — exactly what a
  // per-candidate offset should be measured against. Only applied when
  // calibration was actually reliable (a low-quality run's own angle
  // samples are just as untrustworthy as its on/off-screen classification —
  // DPR §17.3's "don't trust silently" principle extends to this too).
  const centerPoint = perPoint.find((p) => p.point === "center");
  if (reliable && centerPoint?.rawSamples?.length) {
    const offset = computePersonalOffset(centerPoint.rawSamples);
    yawOffset = offset.yaw;
    pitchOffset = offset.pitch;
  } else {
    yawOffset = 0;
    pitchOffset = 0;
  }

  logEvent("gaze_calibration_completed", {
    quality: calibrationQuality,
    reliable: calibrationReliable,
    personal_offset: { yaw: Math.round(yawOffset * 10) / 10, pitch: Math.round(pitchOffset * 10) / 10 },
    // rawSamples stripped before logging — per-frame angle data is only
    // useful in-process to compute the offset above, not worth persisting
    // into proctoring_events (DPR's event log is for discrete signals, not
    // a raw sensor dump).
    per_point: perPoint.map(({ rawSamples, ...rest }) => rest),
  });

  return { quality: calibrationQuality, reliable: calibrationReliable };
}
