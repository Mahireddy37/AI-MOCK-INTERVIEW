/*
 * Client-side VAD gate — DPR §9.4/§11.2: "Audio is uploaded only when speech
 * is detected. Silence costs nothing and is never billed. This is the
 * mechanism that makes unlimited attempts affordable." DPR's own claim: this
 * turns a 30-minute session into ~13 minutes of billed STT.
 *
 * Mechanism: mute the LiveKit local microphone TRACK (not the whole
 * publication) during silence. A muted track stops sending real audio data
 * over the wire — nothing reaches the agent's Deepgram STT during silence,
 * which is exactly what makes it free. Unmute the instant speech resumes.
 *
 * Deviation from DPR, documented rather than hidden: this is a simple
 * RMS-energy threshold with a hangover window, NOT a trained VAD model. The
 * agent-side pipeline already runs Silero VAD server-side for turn
 * detection (see agent/agent.py) — this client gate is deliberately
 * simpler/cheaper, since its only job is "is there enough signal to be
 * worth sending," not "is this precisely speech vs. noise." DPR §11.6
 * explicitly requires VAD tuned against mechanical keyboards in a shared
 * lab — a bare energy threshold WILL mistrigger on loud typing. Treat this
 * as a proof that gating saves the intended cost, not a production-grade
 * detector; upgrading to a real model (e.g. Silero VAD via a browser ONNX
 * build, same model already used server-side) is the natural next step.
 *
 * Split deliberately into a pure, fully-unit-testable core (EnergyVadGate,
 * rmsOf) and a thin, NOT independently testable wiring function
 * (attachVadGate, needs a real AudioContext + MediaStream + LiveKit track) —
 * keeping the untestable surface as small as possible.
 */

export class EnergyVadGate {
  constructor({ onSpeechStart, onSpeechEnd, threshold = 0.02, hangoverMs = 500 } = {}) {
    this.onSpeechStart = onSpeechStart;
    this.onSpeechEnd = onSpeechEnd;
    this.threshold = threshold;
    this.hangoverMs = hangoverMs;
    this.speaking = false;
    this.lastAboveThresholdAt = -Infinity;
  }

  /**
   * Pure state transition: given one RMS energy reading and its timestamp
   * (ms), decide speaking/not-speaking and fire the transition callback at
   * most once per transition. Returns the new speaking state. No audio APIs
   * touched here — this is what makes it unit-testable with plain numbers.
   */
  processEnergy(rms, nowMs) {
    if (rms >= this.threshold) this.lastAboveThresholdAt = nowMs;

    const withinHangover = nowMs - this.lastAboveThresholdAt <= this.hangoverMs;

    if (withinHangover && !this.speaking) {
      this.speaking = true;
      this.onSpeechStart?.();
    } else if (!withinHangover && this.speaking) {
      this.speaking = false;
      this.onSpeechEnd?.();
    }
    return this.speaking;
  }
}

export function rmsOf(samples) {
  let sumSquares = 0;
  for (let i = 0; i < samples.length; i++) sumSquares += samples[i] * samples[i];
  return Math.sqrt(sumSquares / samples.length);
}

/**
 * Wires an EnergyVadGate to a live microphone track and a LiveKit
 * LocalAudioTrack's mute()/unmute(). NOT unit-tested (needs a real
 * AudioContext + MediaStream + LiveKit connection) — kept intentionally
 * thin so all actual decision logic stays in the tested functions above.
 *
 * Returns a stop() function to tear down the analyser loop and AudioContext.
 */
export function attachVadGate(mediaStreamTrack, localAudioTrack, { onEvent, ...gateOpts } = {}) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const audioCtx = new AudioCtx();
  const source = audioCtx.createMediaStreamSource(new MediaStream([mediaStreamTrack]));
  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 1024;
  source.connect(analyser);
  const buf = new Float32Array(analyser.fftSize);

  const gate = new EnergyVadGate({
    ...gateOpts,
    onSpeechStart: () => {
      localAudioTrack.unmute();
      onEvent?.("vad_speech_start");
      gateOpts.onSpeechStart?.();
    },
    onSpeechEnd: () => {
      localAudioTrack.mute();
      onEvent?.("vad_speech_end");
      gateOpts.onSpeechEnd?.();
    },
  });

  let rafId;
  let stopped = false;
  function loop() {
    if (stopped) return;
    analyser.getFloatTimeDomainData(buf);
    gate.processEnergy(rmsOf(buf), performance.now());
    rafId = requestAnimationFrame(loop);
  }
  loop();

  return function stop() {
    stopped = true;
    cancelAnimationFrame(rafId);
    audioCtx.close();
  };
}
