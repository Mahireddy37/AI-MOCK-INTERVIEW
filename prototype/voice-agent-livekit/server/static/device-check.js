/*
 * Device pre-flight check — end-to-end buildout phase. Gates the rest of
 * the flow (consent/resume/proctoring/join) behind confirming mic/camera
 * hardware is present, the browser supports what LiveKit needs, and a
 * speaker test tone was heard. Deliberately does NOT include a background-
 * noise-quality gate (that's audio-integrity monitoring, the same family as
 * second-voice detection, out of this screen's scope per this phase's own
 * plan) and does NOT run any face-detection model here (that's
 * proctoring.js's/gaze work's territory, kept separate on purpose — this
 * screen only confirms the camera STREAM exists, never analyzes its
 * content).
 *
 * Same split as every other module in this prototype: pure classification
 * (classifyBrowserSupport) vs. thin DOM/media wiring (initDeviceCheck) that
 * needs a real browser and isn't independently testable.
 */

const LATENCY_SAMPLES = 3;
const LATENCY_WARN_MS = 400; // informational only — never blocks Continue

// --- Pure, unit-testable ----------------------------------------------------

/**
 * Pure — takes a window-like object (or the real `window`) and feature-
 * detects exactly what LiveKit's WebRTC path needs. Returns
 * {supported, missing} rather than a bare boolean so the UI can name which
 * API is absent.
 */
export function classifyBrowserSupport(win) {
  const checks = {
    getUserMedia: !!(win.navigator?.mediaDevices?.getUserMedia),
    RTCPeerConnection: !!win.RTCPeerConnection,
    AudioContext: !!(win.AudioContext || win.webkitAudioContext),
  };
  const missing = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
  return { supported: missing.length === 0, missing };
}

/**
 * Pure — same RMS-energy math as vad-gate.js's rmsOf, duplicated rather than
 * imported (this module has zero coupling to the interview-time VAD gate on
 * purpose, same "a colleague editing one can't break the other" reasoning
 * lockdown.js's header already states for its own copy-pasted event queue).
 */
export function rmsOf(float32Samples) {
  if (!float32Samples || float32Samples.length === 0) return 0;
  let sumSquares = 0;
  for (let i = 0; i < float32Samples.length; i++) {
    sumSquares += float32Samples[i] * float32Samples[i];
  }
  return Math.sqrt(sumSquares / float32Samples.length);
}

/** Pure — "is the mic picking up ANY signal at all", a presence/liveness
 * check, not a noise-quality judgment (no gate on quiet vs. noisy rooms). */
export function classifyMicLevel(rms, threshold = 0.01) {
  return rms >= threshold ? "ok" : "silent";
}

/** Pure — median of N latency samples, robust to one slow outlier request
 * the way a mean wouldn't be. */
export function medianLatencyMs(samples) {
  if (!samples || samples.length === 0) return null;
  const sorted = [...samples].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

// --- DOM/media wiring — not independently testable --------------------------

let els = {};
let mediaStream = null;
let audioCtx = null;
let analyser = null;
let rafId = null;
let toneHeardConfirmed = false;
let micOk = false;
let cameraOk = false;

function setPill(el, text, ok) {
  el.textContent = text;
  el.classList.toggle("zone-on_screen", ok === true);
  el.classList.toggle("zone-face_absent", ok === false);
}

function updateContinueEnabled() {
  const browserOk = els.browserResult?.dataset.ok === "true";
  els.continueBtn.disabled = !(browserOk && micOk && cameraOk && toneHeardConfirmed);
}

async function runBrowserCheck() {
  const { supported, missing } = classifyBrowserSupport(window);
  els.browserResult.dataset.ok = String(supported);
  setPill(els.browserResult, supported ? "supported" : `missing: ${missing.join(", ")}`, supported);
  updateContinueEnabled();
}

async function runMicAndCameraCheck() {
  try {
    mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
  } catch (e) {
    setPill(els.micResult, `unavailable (${e.name})`, false);
    setPill(els.cameraResult, `unavailable (${e.name})`, false);
    micOk = false;
    cameraOk = false;
    updateContinueEnabled();
    return;
  }

  const videoTrack = mediaStream.getVideoTracks()[0];
  cameraOk = !!videoTrack && videoTrack.readyState === "live";
  setPill(els.cameraResult, cameraOk ? "camera detected" : "no camera track", cameraOk);
  if (els.previewEl && videoTrack) {
    els.previewEl.srcObject = mediaStream;
  }

  const audioTrack = mediaStream.getAudioTracks()[0];
  if (!audioTrack) {
    setPill(els.micResult, "no microphone track", false);
    micOk = false;
    updateContinueEnabled();
    return;
  }

  const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
  audioCtx = new AudioContextCtor();
  const source = audioCtx.createMediaStreamSource(mediaStream);
  analyser = audioCtx.createAnalyser();
  analyser.fftSize = 2048;
  source.connect(analyser);
  const buffer = new Float32Array(analyser.fftSize);

  let sawSignal = false;
  function poll() {
    analyser.getFloatTimeDomainData(buffer);
    const rms = rmsOf(buffer);
    if (classifyMicLevel(rms) === "ok") {
      sawSignal = true;
      micOk = true;
      setPill(els.micResult, "microphone detected — signal present", true);
      updateContinueEnabled();
    } else if (!sawSignal) {
      setPill(els.micResult, "microphone found — say something to confirm", null);
    }
    rafId = requestAnimationFrame(poll);
  }
  poll();
  updateContinueEnabled();
}

function playTestTone() {
  const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
  const ctx = audioCtx || new AudioContextCtor();
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.frequency.value = 440;
  gain.gain.value = 0.15;
  oscillator.connect(gain);
  gain.connect(ctx.destination);
  oscillator.start();
  setTimeout(() => oscillator.stop(), 700);
}

async function runLatencyCheck() {
  const samples = [];
  for (let i = 0; i < LATENCY_SAMPLES; i++) {
    const start = performance.now();
    try {
      await fetch("/api/ping", { cache: "no-store" });
      samples.push(performance.now() - start);
    } catch (e) {
      // Informational only — never blocks Continue.
    }
  }
  const median = medianLatencyMs(samples);
  if (median === null) {
    setPill(els.latencyResult, "could not reach server", null);
    return;
  }
  const rounded = Math.round(median);
  setPill(els.latencyResult, `${rounded}ms${rounded > LATENCY_WARN_MS ? " (slow)" : ""}`, rounded <= LATENCY_WARN_MS);
}

/**
 * `els`: { browserResult, micResult, cameraResult, latencyResult, previewEl,
 * toneBtn, toneConfirmBtn, continueBtn }. Call once on page load. Requests
 * mic+camera immediately (same combined getUserMedia call the rest of this
 * prototype's proctoring flow already relies on) — a denial here is
 * non-blocking-for-the-interview in spirit but DOES block this screen's own
 * Continue button, since a candidate with no mic truly cannot do a voice
 * interview.
 */
export async function initDeviceCheck(elements) {
  els = elements;
  els.continueBtn.disabled = true;

  els.toneBtn.addEventListener("click", () => {
    playTestTone();
    els.toneConfirmBtn.style.display = "inline-block";
  });
  els.toneConfirmBtn.addEventListener("click", () => {
    toneHeardConfirmed = true;
    setPill(els.toneConfirmBtn, "confirmed ✓", true);
    updateContinueEnabled();
  });

  await runBrowserCheck();
  await runLatencyCheck();
  await runMicAndCameraCheck();
}

export function stopDeviceCheck() {
  if (rafId) cancelAnimationFrame(rafId);
  rafId = null;
  if (mediaStream) {
    mediaStream.getTracks().forEach((t) => t.stop());
    mediaStream = null;
  }
  if (audioCtx) {
    audioCtx.close().catch(() => {});
    audioCtx = null;
  }
}
