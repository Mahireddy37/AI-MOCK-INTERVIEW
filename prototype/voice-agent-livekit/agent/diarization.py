"""
Second-voice detection — DPR §17.2: "Speaker diarization on the existing
[audio] stream... High [reliability]. The realistic campus cheating method,
and nearly free."

Deliberately NOT a full diarization model (e.g. pyannote-style neural
embeddings) — DPR's own framing ("nearly free") points at something
lightweight, and pulling in a heavy pretrained speaker-embedding model is a
real dependency/latency cost this prototype doesn't need to prove the
concept. Instead: a simple autocorrelation pitch (F0) estimator over voiced
speech segments, checked periodically for BIMODAL clustering — two distinct,
well-separated pitch registers across the session's speech, which is what a
second speaker joining in (a different larynx, a different natural F0 range)
would actually look like in this signal.

Explicit limitation, stated plainly: this cannot distinguish two speakers
with similar vocal pitch (e.g. two people of the same sex/age register) from
one speaker with somewhat variable intonation. It is a coarse, cheap proxy —
genuinely "nearly free" — not the real embedding-based diarization a
production system should eventually use. False negatives (missing a
same-register second voice) are the expected failure mode; DPR's own
reliability rating ("High") is for proper diarization, not this heuristic
stand-in specifically.

Split the same way as every other client/server detector in this prototype:
pure, fully-unit-testable signal-processing functions
(estimate_pitch_autocorrelation, detect_bimodal_pitch) vs. a thin, NOT
unit-tested wiring function (monitor_second_voice) that needs a real LiveKit
room and real audio — kept as small as possible for exactly that reason.
"""
import logging
import time
from dataclasses import dataclass, field

import numpy as np

logger = logging.getLogger("diarization")

# Typical adult speech F0 range (DPR gives no number here — chosen to cover
# normal adult male/female ranges without picking up hum/noise harmonics).
MIN_PITCH_HZ = 75.0
MAX_PITCH_HZ = 400.0
VOICED_CORRELATION_THRESHOLD = 0.3  # below this, treat the frame as unvoiced/noise, not a real pitch

# Bimodality check tuning — unturned guesses, not validated against real
# recordings (same caveat DPR §11.4/§17.6 raises for every other threshold
# in this codebase).
MIN_CLUSTER_SIZE = 5
MIN_GAP_HZ = 40.0

ROLLING_WINDOW_SECONDS = 60.0
CHECK_INTERVAL_SECONDS = 20.0


def estimate_pitch_autocorrelation(samples: np.ndarray, sample_rate: int) -> float | None:
    """Autocorrelation-based F0 estimate for one frame of audio. Returns None
    for silence or a frame with no clear periodicity (unvoiced consonants,
    noise) — callers should only feed voiced-speech frames in anyway (gated
    by VAD in the real wiring), but this is defensive regardless."""
    samples = samples.astype(np.float64)
    samples = samples - samples.mean()

    if np.max(np.abs(samples)) < 1e-6:
        return None  # silence

    corr = np.correlate(samples, samples, mode="full")
    corr = corr[len(corr) // 2 :]  # keep non-negative lags only

    if corr[0] <= 0:
        return None

    min_lag = int(sample_rate / MAX_PITCH_HZ)
    max_lag = min(int(sample_rate / MIN_PITCH_HZ), len(corr) - 1)
    if min_lag >= max_lag:
        return None

    search_region = corr[min_lag : max_lag + 1]
    if len(search_region) == 0:
        return None

    peak_offset = int(np.argmax(search_region))
    peak_lag = peak_offset + min_lag

    if corr[peak_lag] / corr[0] < VOICED_CORRELATION_THRESHOLD:
        return None  # no clear periodicity -- likely unvoiced/noise

    return sample_rate / peak_lag


def detect_bimodal_pitch(
    pitch_hz_samples: list[float],
    min_cluster_size: int = MIN_CLUSTER_SIZE,
    min_gap_hz: float = MIN_GAP_HZ,
) -> dict:
    """Simple gap-based bimodality check, no clustering library needed: sort
    the pitch samples, find the single largest gap between consecutive
    values, and declare two distinct voice registers if that gap is wide
    enough AND both resulting groups are large enough to not be noise."""
    if len(pitch_hz_samples) < min_cluster_size * 2:
        return {"bimodal": False, "reason": "insufficient_samples", "sample_count": len(pitch_hz_samples)}

    sorted_samples = sorted(pitch_hz_samples)
    gaps = [(sorted_samples[i + 1] - sorted_samples[i], i) for i in range(len(sorted_samples) - 1)]
    max_gap, split_idx = max(gaps, key=lambda g: g[0])

    lower_cluster = sorted_samples[: split_idx + 1]
    upper_cluster = sorted_samples[split_idx + 1 :]

    bimodal = (
        max_gap >= min_gap_hz
        and len(lower_cluster) >= min_cluster_size
        and len(upper_cluster) >= min_cluster_size
    )

    return {
        "bimodal": bimodal,
        "gap_hz": round(max_gap, 1),
        "lower_cluster_mean_hz": round(sum(lower_cluster) / len(lower_cluster), 1),
        "upper_cluster_mean_hz": round(sum(upper_cluster) / len(upper_cluster), 1),
        "lower_cluster_size": len(lower_cluster),
        "upper_cluster_size": len(upper_cluster),
        "sample_count": len(pitch_hz_samples),
    }


@dataclass
class PitchWindow:
    """Rolling buffer of recent pitch samples, each with its own timestamp so
    old samples age out — pure bookkeeping, unit-testable without audio."""

    samples: list[tuple[float, float]] = field(default_factory=list)  # (timestamp, pitch_hz)

    def add(self, pitch_hz: float, now: float | None = None) -> None:
        now = now if now is not None else time.monotonic()
        self.samples.append((now, pitch_hz))
        cutoff = now - ROLLING_WINDOW_SECONDS
        self.samples = [(t, p) for t, p in self.samples if t >= cutoff]

    def values(self) -> list[float]:
        return [p for _, p in self.samples]


async def monitor_second_voice(room, post_event_url: str) -> None:
    """Subscribes to the candidate's audio track, extracts pitch from voiced
    frames (gated by Silero VAD so silence/noise never enters the pitch
    window), and periodically checks for bimodal clustering — POSTing a
    `second_voice_suspected` event to the same proctoring endpoint the
    browser's proctoring.js already batches into, on detection.

    NOT unit-tested — needs a real LiveKit room with a real remote audio
    track, which this prototype's sandbox has no way to provide. Kept
    deliberately thin: every actual decision (pitch estimation, bimodality)
    lives in the tested pure functions above; this function only wires them
    to the live stream and time-gates the check.

    Runs as a fire-and-forget background task (see agent.py's entrypoint) —
    wrapped so ANY failure here just logs a warning instead of becoming an
    unhandled task exception or, worse, taking down the interview. Same
    non-blocking principle PLAN.md §21 applies to every other signal here.
    """
    try:
        await _monitor_second_voice_impl(room, post_event_url)
    except Exception:
        logger.warning("monitor_second_voice crashed — second-voice detection disabled for this session", exc_info=True)


async def _monitor_second_voice_impl(room, post_event_url: str) -> None:
    import httpx
    from livekit import rtc
    from livekit.agents import vad as rtc_vad
    from livekit.plugins import silero

    vad = silero.VAD.load()
    window = PitchWindow()
    last_check = time.monotonic()

    remote_track = None
    for participant in room.remote_participants.values():
        for pub in participant.track_publications.values():
            if pub.track and pub.kind == rtc.TrackKind.KIND_AUDIO:
                remote_track = pub.track
                break

    if remote_track is None:
        logger.warning("monitor_second_voice: no remote audio track found — skipping")
        return

    audio_stream = rtc.AudioStream(remote_track, sample_rate=16000, num_channels=1)
    vad_stream = vad.stream()

    async def feed_vad():
        async for event in audio_stream:
            vad_stream.push_frame(event.frame)

    import asyncio

    feed_task = asyncio.create_task(feed_vad())

    try:
        async for vad_event in vad_stream:
            # INFERENCE_DONE + speaking=True is the periodic "here's a chunk
            # of confirmed speech audio" signal (verified against the
            # installed livekit-agents VADEvent/VADEventType definitions —
            # START_OF_SPEECH/END_OF_SPEECH carry frames too but fire once
            # per utterance boundary, not at a steady cadence).
            if vad_event.type != rtc_vad.VADEventType.INFERENCE_DONE or not vad_event.speaking:
                continue
            for frame in vad_event.frames:
                samples = np.frombuffer(frame.data, dtype=np.int16)
                pitch = estimate_pitch_autocorrelation(samples, frame.sample_rate)
                if pitch is not None:
                    window.add(pitch)

            now = time.monotonic()
            if now - last_check >= CHECK_INTERVAL_SECONDS:
                last_check = now
                result = detect_bimodal_pitch(window.values())
                if result["bimodal"]:
                    logger.info("second_voice_suspected: %s", result)
                    try:
                        async with httpx.AsyncClient(timeout=5) as client:
                            await client.post(
                                post_event_url,
                                json={"events": [{"event_type": "second_voice_suspected", "client_timestamp": _iso_now(), "payload": result}]},
                            )
                    except Exception:
                        logger.warning("failed to POST second_voice_suspected event", exc_info=True)
    finally:
        feed_task.cancel()


def _iso_now() -> str:
    from datetime import datetime, timezone

    return datetime.now(timezone.utc).isoformat()
