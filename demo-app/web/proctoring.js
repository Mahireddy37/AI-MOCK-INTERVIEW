// On-device proctoring: camera, MediaPipe face landmarks (face count + gaze),
// and Web Audio noise/second-voice detection. Nothing leaves the browser except
// discrete events (never video/audio frames). Degrades gracefully: if MediaPipe
// can't load, the camera and audio checks still work; gaze/face just go inert.

const MP_BASE = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
const MODEL_URL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

let stream = null;
let faceLandmarker = null;
let modelReady = false;
let speaking = false;

// ---- camera / mic ----
export async function startCamera(videoEl) {
  stopCamera();                       // always release any previous stream/analyser: every start is a fresh acquisition
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 }, audio: true });
    if (videoEl) { videoEl.srcObject = stream; await videoEl.play().catch(() => {}); }
    return { ok: true, stream };
  } catch (e) {
    return { ok: false, error: e.name || String(e) };
  }
}
export function getStream() { return stream; }
export function stopCamera() {
  if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
  teardownAudio();
}
// Is each requested device currently delivering? (live track, enabled, not muted by hardware/OS)
export function deviceStatus() {
  const ok = (t) => !!t && t.readyState === "live" && t.enabled && !t.muted;
  return { video: !!stream && ok(stream.getVideoTracks()[0]), audio: !!stream && ok(stream.getAudioTracks()[0]) };
}
// Call fn when any track ends (device unplugged / permission revoked) or the OS mutes it.
export function watchDevices(fn) {
  if (!stream) return () => {};
  const tracks = stream.getTracks();
  tracks.forEach((t) => { t.addEventListener("ended", fn); t.addEventListener("mute", fn); });
  return () => tracks.forEach((t) => { t.removeEventListener("ended", fn); t.removeEventListener("mute", fn); });
}
// After a failed combined request, find out WHICH device is the problem (camera vs mic) and why.
export async function probeDevices() {
  const tryOne = async (c) => {
    try { (await navigator.mediaDevices.getUserMedia(c)).getTracks().forEach((t) => t.stop()); return null; }
    catch (e) { return e.name || String(e); }
  };
  return { cam: await tryOne({ video: true }), mic: await tryOne({ audio: true }) };
}
// Mic track died (unplugged / revoked / muted by the OS): get a fresh one into the SAME stream, so the camera and the
// running monitor keep working, and rebuild the level analyser that was bound to the dead track.
export async function reacquireMic() {
  if (!stream) return false;
  try {
    const t = (await navigator.mediaDevices.getUserMedia({ audio: true })).getAudioTracks()[0];
    stream.getAudioTracks().forEach((o) => { stream.removeTrack(o); o.stop(); });
    stream.addTrack(t);
    teardownAudio(); ensureAnalyser(stream);
    return deviceStatus().audio;
  } catch { return false; }
}
export function setSpeaking(v) { speaking = !!v; }

// ---- MediaPipe face model ----
export async function loadFaceModel() {
  if (modelReady) return true;
  try {
    const vision = await import(`${MP_BASE}/vision_bundle.mjs`);
    const fileset = await vision.FilesetResolver.forVisionTasks(`${MP_BASE}/wasm`);
    faceLandmarker = await vision.FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: MODEL_URL },
      runningMode: "VIDEO", numFaces: 2, minFaceDetectionConfidence: 0.4,
    });
    modelReady = true;
    return true;
  } catch (e) {
    console.warn("MediaPipe face model failed to load — gaze/face detection disabled", e);
    return false;
  }
}
export function faceModelReady() { return modelReady; }

function gazeFromLandmarks(lm) {
  // horizontal: iris position between eye corners; vertical: iris between eyelids
  const X = (i) => lm[i].x, Y = (i) => lm[i].y;
  try {
    const hL = (X(468) - X(133)) / ((X(33) - X(133)) || 1e-6);
    const hR = (X(473) - X(362)) / ((X(263) - X(362)) || 1e-6);
    const vL = (Y(468) - Y(159)) / ((Y(145) - Y(159)) || 1e-6);
    const vR = (Y(473) - Y(386)) / ((Y(374) - Y(386)) || 1e-6);
    return { h: (hL + hR) / 2, v: (vL + vR) / 2 };
  } catch { return null; }
}

export function detectOnce(videoEl) {
  if (!modelReady || !videoEl || videoEl.readyState < 2) return { faces: null, gaze: null };
  try {
    const res = faceLandmarker.detectForVideo(videoEl, performance.now());
    const faces = res.faceLandmarks ? res.faceLandmarks.length : 0;
    const gaze = faces >= 1 ? gazeFromLandmarks(res.faceLandmarks[0]) : null;
    return { faces, gaze };
  } catch { return { faces: null, gaze: null }; }
}

export async function sampleGaze(videoEl, ms = 1200) {
  const samples = [];
  const end = performance.now() + ms;
  return new Promise((resolve) => {
    const tick = () => {
      const { gaze } = detectOnce(videoEl);
      if (gaze) samples.push(gaze);
      if (performance.now() < end) requestAnimationFrame(tick);
      else if (samples.length) {
        resolve({ h: avg(samples.map((s) => s.h)), v: avg(samples.map((s) => s.v)) });
      } else resolve(null);
    };
    tick();
  });
}
const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;

// ---- audio: level meter + noise floor + background/second-voice flag ----
let audioCtx = null, analyser = null, audioData = null, audioSrc = null;
function teardownAudio() {
  // The analyser is bound to ONE MediaStream. Keeping it after the stream is stopped made the next
  // interview read a dead source (0 level / stale noise result), so drop and close it with the stream.
  try { audioSrc && audioSrc.disconnect(); } catch {}
  try { audioCtx && audioCtx.state !== "closed" && audioCtx.close(); } catch {}
  audioCtx = analyser = audioData = audioSrc = null;
}
function ensureAnalyser(s) {
  if (analyser) return;
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  audioCtx.resume && audioCtx.resume().catch(() => {});
  audioSrc = audioCtx.createMediaStreamSource(s);
  analyser = audioCtx.createAnalyser(); analyser.fftSize = 512;
  audioSrc.connect(analyser);
  audioData = new Uint8Array(analyser.frequencyBinCount);
}
function level() {
  if (!analyser) return 0;
  analyser.getByteFrequencyData(audioData);
  return Math.min(100, (audioData.reduce((a, b) => a + b, 0) / audioData.length) * 2);
}
// Energy in the human SPEECH band (~300–3400 Hz) only. This ignores low-frequency
// fan/AC hum and most breathing (which sit below ~300 Hz and are broadband/steady),
// so noise detection responds to actual voices rather than ambient room noise.
function speechLevel() {
  if (!analyser) return 0;
  analyser.getByteFrequencyData(audioData);
  const binHz = (audioCtx.sampleRate || 48000) / analyser.fftSize;   // ~93 Hz per bin at fftSize 512
  const lo = Math.max(1, Math.floor(300 / binHz));
  const hi = Math.min(audioData.length - 1, Math.ceil(3400 / binHz));
  let sum = 0, n = 0;
  for (let i = lo; i <= hi; i++) { sum += audioData[i]; n++; }
  return n ? sum / n : 0;      // 0..255 average magnitude in the speech band
}
// ORIGINAL meter — also used by the live interview (answer equalizer / silence detection). Do not change.
export function startAudioMeter(s, onLevel) {
  ensureAnalyser(s);
  let raf;
  const loop = () => { onLevel && onLevel(level()); raf = requestAnimationFrame(loop); };
  loop();
  return () => cancelAnimationFrame(raf);
}
// Pre-interview (device check) meter ONLY: time-domain RMS (reacts instantly to speech, unlike the averaged
// spectrum), boosted and smoothed (fast attack, slow release) so the bar visibly bounces with your voice.
export function startSetupMeter(s, onLevel) {
  ensureAnalyser(s);
  const buf = new Uint8Array(analyser.fftSize);
  let raf, smooth = 0;
  const loop = () => {
    let v = 0;
    if (analyser) {
      analyser.getByteTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) { const d = (buf[i] - 128) / 128; sum += d * d; }
      v = Math.min(100, Math.sqrt(sum / buf.length) * 450);
    }
    smooth = v > smooth ? v : smooth * 0.88;
    onLevel && onLevel(smooth);
    raf = requestAnimationFrame(loop);
  };
  loop();
  return () => cancelAnimationFrame(raf);
}
// True only if the audio graph is actually running (not suspended by autoplay policy after a refresh).
export async function audioRunning(s) {
  ensureAnalyser(s);
  if (audioCtx.state !== "running") { try { await Promise.race([audioCtx.resume(), new Promise((r) => setTimeout(r, 600))]); } catch {} }
  return audioCtx.state === "running";
}
export async function measureNoiseFloor(s, ms = 2500) {
  ensureAnalyser(s);
  const samples = [];
  const end = performance.now() + ms;
  return new Promise((resolve) => {
    const tick = () => {
      samples.push(speechLevel());   // measure VOICE energy, not ambient hum/fan/breath
      if (performance.now() < end) setTimeout(tick, 100);
      else resolve(avg(samples));
    };
    tick();
  });
}

// ---- live monitoring loop (during the interview) ----
export function startMonitoring(videoEl, { baseline, onEvent } = {}) {
  const emit = (type, detail, durationMs) => onEvent && onEvent({ type, ts: Date.now(), detail, durationMs });
  const SUSTAIN_MS = 1500;   // ignore sub-1.5s detections (single-frame MediaPipe glitches)
  let gazeOffStart = null, absentStart = null, multiStart = null, multiFired = false, noiseSince = 0;

  const faceTimer = setInterval(() => {
    const { faces, gaze } = detectOnce(videoEl);
    const now = Date.now();
    // face absent — only count a SUSTAINED absence, not a momentary miss
    if (faces === 0) { if (!absentStart) absentStart = now; }
    else if (absentStart) { const dur = now - absentStart; if (dur > SUSTAIN_MS) emit("face_absent", null, dur); absentStart = null; }

    // second person — only after >1 face PERSISTS >1.5s, and fired once per episode
    if (faces > 1) {
      if (!multiStart) multiStart = now;
      else if (now - multiStart > SUSTAIN_MS && !multiFired) { multiFired = true; emit("multiple_faces", `${faces} faces`); }
    } else { multiStart = null; multiFired = false; }

    if (gaze && baseline) {
      let off;
      if (baseline.hMin !== undefined) {
        // calibrated range: off-screen when gaze falls outside the on-screen box seen during calibration
        const m = 0.09;
        off = gaze.h < baseline.hMin - m || gaze.h > baseline.hMax + m || gaze.v < baseline.vMin - m || gaze.v > baseline.vMax + m;
      } else {
        off = Math.abs(gaze.h - (baseline.h || 0.5)) > 0.22 || Math.abs(gaze.v - (baseline.v || 0.5)) > 0.28;
      }
      if (off) { if (!gazeOffStart) gazeOffStart = now; }
      else if (gazeOffStart) {
        if (now - gazeOffStart > 1200) emit("gaze_off_screen", null, now - gazeOffStart);
        gazeOffStart = null;
      }
    }
  }, 350);

  let audioTimer = null, voiceHigh = 0;
  if (stream) {
    ensureAnalyser(stream);
    audioTimer = setInterval(() => {
      // Only flag a SUSTAINED VOICE while the candidate isn't the one speaking — a
      // second person talking in the room. Fan/AC hum and breathing sit below the
      // speech band and won't raise speechLevel, so they no longer trigger it.
      const lv = speechLevel();                 // 0..255 speech-band energy
      if (!speaking && lv > 55) voiceHigh += 1; else voiceHigh = 0;
      if (voiceHigh >= 3) {                      // ~1.5s of continuous voice (500ms × 3)
        const now = Date.now();
        if (now - noiseSince > 5000) { noiseSince = now; emit("background_noise", "second voice"); }
        voiceHigh = 0;
      }
    }, 500);
  }

  return () => { clearInterval(faceTimer); if (audioTimer) clearInterval(audioTimer); };
}
