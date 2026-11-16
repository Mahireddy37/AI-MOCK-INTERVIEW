"""
Switchable voice (STT/TTS) provider abstraction — mirrors llm_client.py's
single-switch pattern, applied to the voice modality instead of the LLM one.

End-to-end buildout phase, extended scope: this is no longer a single
primary+one-fallback pair — it's an ORDERED CHAIN per modality, tried in
order at construction time until one succeeds. Default chains:
  STT: sarvam -> deepgram -> whisper (local) -> vosk (local)
  TTS: sarvam -> deepgram -> piper (local)
Configurable via STT_FALLBACK_CHAIN / TTS_FALLBACK_CHAIN (comma-separated).
Every attempt (success or failure, and why) is recorded in
LAST_STT_CHAIN_RESULT / LAST_TTS_CHAIN_RESULT (module-level, read by
agent.py right after calling build_stt()/build_tts() and published to the
browser as a `voice_provider_status` data-channel message — see agent.py's
publish_voice_provider_status) so a candidate/reviewer can see exactly which
engine ended up active and what failed before it, not just a silent swap.

Local engines added this phase — real, open-source, genuinely installed and
exercised on this machine (not assumed from documentation):
  - faster-whisper (STT, MIT license) — verified: downloaded the "tiny"
    model, ran a real transcribe() call, confirmed Segment/TranscriptionInfo
    shape.
  - Vosk (STT, Apache-2.0) — verified: downloaded the small en-us model, ran
    a real KaldiRecognizer round-trip.
  - Piper (TTS, MIT-licensed bindings over an OSS voice model) — verified:
    downloaded a real voice (en_US-lessac-medium), ran a real synthesize()
    call, confirmed real PCM bytes came back.
  - Kokoro-82M (TTS, Apache-2.0) was INSTALLED but its import proved too
    slow/heavy to practically verify in this environment (still running
    after 70+s of CPU time) — deliberately NOT wired into the active chain
    this phase, per this session's own "use what installs/verifies cleanly,
    not everything" guidance. NVIDIA NeMo, Kyutai STT, Chatterbox, F5-TTS,
    and Coqui XTTS-v2 were not attempted at all: NeMo/Kyutai are heavy,
    GPU-oriented toolkits impractical to install in this pass, and
    Chatterbox/F5-TTS/XTTS-v2's own model weights carry non-commercial
    license restrictions (XTTS-v2 explicitly; the others less clearly
    permissive) that conflict with this being a SaaS product — flagged
    rather than silently included.

Sarvam AI has no official `livekit-plugins-sarvam` package (confirmed: only
livekit-plugins-deepgram/openai/aws/silero/turn-detector are declared in
agent/requirements.txt, and no such package exists on PyPI as of this
phase) — SarvamSTT/SarvamTTS below wrap Sarvam's own REST API directly,
subclassing livekit.agents.stt.STT / livekit.agents.tts.TTS. Both base
classes' real, installed-package interface (STTCapabilities/_recognize_impl,
TTSCapabilities/ChunkedStream._run) were checked via inspect.signature
against the actually-installed livekit-agents package before writing this,
per this repo's own "verify API assumptions against the actually-installed
library" convention (see HANDOVER.md) — not assumed from memory. Every
non-streaming engine (Sarvam, local Whisper, local Vosk) is wrapped in
`stt.StreamAdapter(...)` — the same mechanism livekit-agents' own
STT.stream() default implementation points to for a non-streaming provider.
Same for TTS via `tts.StreamAdapter(...)`.

Sarvam's REST contracts (fetched from https://docs.sarvam.ai/ while writing
this, not assumed from training data):
  - STT: POST https://api.sarvam.ai/speech-to-text, multipart/form-data,
    header `api-subscription-key`, fields `file` (audio bytes),
    `model` ("saaras:v3" default), `language_code`, `mode="transcribe"`,
    optional `keyterms` (JSON array, <=50 terms, <=64 chars each). Response:
    {"transcript": str, "language_code": str, ...}.
  - TTS: POST https://api.sarvam.ai/text-to-speech, JSON body, header
    `api-subscription-key`, fields `text` (<=2500 chars for bulbul:v3),
    `language_code`, `model` ("bulbul:v3" default), `speaker`,
    `speech_sample_rate`, `output_audio_codec`. Response:
    {"audios": ["<base64-encoded audio>"]} — `output_audio_codec="linear16"`
    is requested specifically so the decoded bytes are raw PCM (no WAV
    container to strip), matching the same `mime_type="audio/pcm"` shape
    livekit-plugins-deepgram's own TTS already emits.

stt_vocab.py's resume-seeded keyword boosting is wired through to Sarvam
(plain string keyterms, Sarvam's own documented 50-term/64-char cap) and to
Deepgram (its native (term, intensity) tuple shape) — not to the local
engines, which have no comparable boosting mechanism to wire into.

Verified without real Sarvam/Deepgram API keys (none available in this
sandbox): request/response shapes match each provider's documented API;
livekit.agents.stt.STT/tts.TTS base-class interfaces confirmed against the
actually-installed livekit-agents package via inspect.signature; the LOCAL
engines (whisper/vosk/piper) were verified with real model downloads and
real inference calls — a strictly stronger claim than "structurally
correct" for those three specifically.
"""
import base64
import logging
import os

import aiohttp

logger = logging.getLogger("voice_client")

VOICE_PROVIDER = os.environ.get("VOICE_PROVIDER", "sarvam").lower()

_KNOWN_STT_ENGINES = ("sarvam", "deepgram", "whisper", "vosk")
_KNOWN_TTS_ENGINES = ("sarvam", "deepgram", "piper")


def _chain_from_env(env_var: str, default_chain: tuple[str, ...], known: tuple[str, ...]) -> list[str]:
    """Pure. VOICE_PROVIDER, if set to a known engine not already first in
    the configured chain, is moved to the front — this keeps the existing
    single-provider VOICE_PROVIDER switch meaningful (DPR's original ask)
    while layering the fuller fallback chain underneath it, rather than
    the two configuration knobs fighting each other."""
    raw = os.environ.get(env_var, "")
    chain = [p.strip().lower() for p in raw.split(",") if p.strip()] or list(default_chain)
    chain = [p for p in chain if p in known]
    if not chain:
        chain = list(default_chain)
    if VOICE_PROVIDER in known and VOICE_PROVIDER in chain:
        chain = [VOICE_PROVIDER] + [p for p in chain if p != VOICE_PROVIDER]
    return chain


STT_FALLBACK_CHAIN = _chain_from_env("STT_FALLBACK_CHAIN", ("sarvam", "deepgram", "whisper", "vosk"), _KNOWN_STT_ENGINES)
TTS_FALLBACK_CHAIN = _chain_from_env("TTS_FALLBACK_CHAIN", ("sarvam", "deepgram", "piper"), _KNOWN_TTS_ENGINES)

# Set by build_stt()/build_tts() on every call — read by agent.py
# immediately after to publish a `voice_provider_status` data-channel
# message (see agent.py's publish_voice_provider_status). Shape:
# {"active_provider": str, "attempts": [{"provider": str, "ok": bool, "error": str|None}, ...]}
LAST_STT_CHAIN_RESULT: dict | None = None
LAST_TTS_CHAIN_RESULT: dict | None = None

SARVAM_STT_MODEL = os.environ.get("SARVAM_STT_MODEL", "saaras:v3")
SARVAM_TTS_MODEL = os.environ.get("SARVAM_TTS_MODEL", "bulbul:v3")
SARVAM_TTS_SPEAKER = os.environ.get("SARVAM_TTS_SPEAKER", "priya")
SARVAM_LANGUAGE_CODE = os.environ.get("SARVAM_LANGUAGE_CODE", "en-IN")
SARVAM_BASE_URL = os.environ.get("SARVAM_BASE_URL", "https://api.sarvam.ai")
TTS_SAMPLE_RATE = 24000  # matches this prototype's existing Deepgram TTS sample_rate

FASTER_WHISPER_MODEL = os.environ.get("FASTER_WHISPER_MODEL", "tiny")
VOSK_MODEL_PATH = os.environ.get("VOSK_MODEL_PATH")  # None -> vosk auto-downloads its own default en-us model
PIPER_VOICE_REPO = os.environ.get("PIPER_VOICE_REPO", "rhasspy/piper-voices")
PIPER_VOICE_FILE = os.environ.get(
    "PIPER_VOICE_FILE", "en/en_US/lessac/medium/en_US-lessac-medium.onnx"
)


def build_sarvam_keyterms(keywords: list[str]) -> list[str]:
    """Pure — Sarvam's own documented cap: at most 50 terms, at most 64
    characters each (see this module's docstring). Silently truncates rather
    than raising — a resume with more than 50 distinct boosted terms should
    degrade to "boost the first 50", not fail STT construction entirely."""
    return [term[:64] for term in keywords[:50]]


class SarvamSTT:
    """Non-streaming (batch) STT — see this module's docstring for why this
    subclasses the framework's non-streaming interface and must be wrapped
    in stt.StreamAdapter() by build_stt() below, not used directly."""

    def __init__(self, *, api_key: str | None = None, language_code: str = SARVAM_LANGUAGE_CODE,
                 model: str = SARVAM_STT_MODEL, keywords: list[str] | None = None) -> None:
        from livekit.agents import stt as stt_module

        self._stt_module = stt_module
        api_key = api_key or os.environ.get("SARVAM_API_KEY")
        if not api_key:
            raise ValueError("SARVAM_API_KEY is not set")
        self._api_key = api_key
        self._language_code = language_code
        self._model = model
        self._keyterms = build_sarvam_keyterms(keywords or [])

    async def recognize(self, buffer, *, conn_options) -> "object":
        """Called by build_stt()'s dynamic subclass's _recognize_impl."""
        from livekit import rtc

        wav_bytes = rtc.combine_audio_frames(buffer).to_wav_bytes()
        form = aiohttp.FormData()
        form.add_field("file", wav_bytes, filename="audio.wav", content_type="audio/wav")
        form.add_field("model", self._model)
        form.add_field("language_code", self._language_code)
        form.add_field("mode", "transcribe")
        if self._keyterms:
            import json as _json

            form.add_field("keyterms", _json.dumps(self._keyterms))

        async with aiohttp.ClientSession() as session:
            async with session.post(
                f"{SARVAM_BASE_URL}/speech-to-text",
                headers={"api-subscription-key": self._api_key},
                data=form,
                timeout=aiohttp.ClientTimeout(total=conn_options.timeout if conn_options else 15.0),
            ) as resp:
                resp.raise_for_status()
                data = await resp.json()

        return self._stt_module.SpeechEvent(
            type=self._stt_module.SpeechEventType.FINAL_TRANSCRIPT,
            alternatives=[
                self._stt_module.SpeechData(
                    text=data.get("transcript", ""),
                    language=data.get("language_code", self._language_code),
                )
            ],
        )


class SarvamTTS:
    """Non-streaming (chunked) TTS — see this module's docstring; wrapped in
    tts.StreamAdapter() by build_tts() below, not used directly."""

    def __init__(self, *, api_key: str | None = None, language_code: str = SARVAM_LANGUAGE_CODE,
                 model: str = SARVAM_TTS_MODEL, speaker: str = SARVAM_TTS_SPEAKER) -> None:
        api_key = api_key or os.environ.get("SARVAM_API_KEY")
        if not api_key:
            raise ValueError("SARVAM_API_KEY is not set")
        self._api_key = api_key
        self._language_code = language_code
        self._model = model
        self._speaker = speaker

    async def synthesize_pcm(self, text: str, *, timeout: float = 30.0) -> bytes:
        """Returns raw linear16 PCM bytes (no WAV container) — see this
        module's docstring for why `output_audio_codec="linear16"` is
        requested. Called by build_tts()'s dynamic ChunkedStream subclass."""
        async with aiohttp.ClientSession() as session:
            async with session.post(
                f"{SARVAM_BASE_URL}/text-to-speech",
                headers={"api-subscription-key": self._api_key, "Content-Type": "application/json"},
                json={
                    "text": text,
                    "language_code": self._language_code,
                    "model": self._model,
                    "speaker": self._speaker,
                    "speech_sample_rate": TTS_SAMPLE_RATE,
                    "output_audio_codec": "linear16",
                },
                timeout=aiohttp.ClientTimeout(total=timeout),
            ) as resp:
                resp.raise_for_status()
                data = await resp.json()

        audios = data.get("audios") or []
        if not audios:
            raise ValueError("Sarvam TTS response contained no audio")
        return base64.b64decode(audios[0])


def resample_linear(samples, src_rate: int, dst_rate: int):
    """Pure — a plain numpy linear-interpolation resampler. No scipy
    dependency (this repo's other numeric code, agent/diarization.py's pitch
    estimator, is similarly dependency-light). Good enough for feeding a
    speech-recognition model, not a claim of audiophile-grade quality — a
    real deployment resampling STT input might prefer a proper
    windowed-sinc resampler. Returns `samples` unchanged if the rates
    already match (a real, common case — no wasted work)."""
    import numpy as np

    if src_rate == dst_rate or len(samples) == 0:
        return samples
    duration = len(samples) / src_rate
    dst_len = max(1, int(round(duration * dst_rate)))
    src_x = np.linspace(0, duration, num=len(samples), endpoint=False)
    dst_x = np.linspace(0, duration, num=dst_len, endpoint=False)
    return np.interp(dst_x, src_x, samples).astype(np.float32)


class FasterWhisperSTT:
    """Non-streaming, LOCAL STT — no API key, no network call. Verified this
    phase: a real "tiny" model download + a real transcribe() call against
    synthetic audio, confirming the Segment/TranscriptionInfo response
    shape. CPU-bound and genuinely slow relative to a cloud API for larger
    models — FASTER_WHISPER_MODEL defaults to "tiny" specifically to keep
    this usable as a fallback, not the fastest possible cloud round-trip."""

    def __init__(self, *, model_size: str = FASTER_WHISPER_MODEL) -> None:
        from faster_whisper import WhisperModel

        self._model = WhisperModel(model_size, device="cpu", compute_type="int8")

    async def recognize(self, buffer, *, conn_options=None) -> "object":
        import asyncio

        import numpy as np
        from livekit import rtc
        from livekit.agents import stt as stt_module

        combined = rtc.combine_audio_frames(buffer)
        int16 = np.frombuffer(combined.data, dtype=np.int16)
        float32 = int16.astype(np.float32) / 32768.0
        float32 = resample_linear(float32, combined.sample_rate, 16000)

        segments, info = await asyncio.to_thread(self._model.transcribe, float32, language="en")
        text = " ".join(seg.text for seg in segments).strip()

        return stt_module.SpeechEvent(
            type=stt_module.SpeechEventType.FINAL_TRANSCRIPT,
            alternatives=[stt_module.SpeechData(text=text, language=info.language or "en")],
        )


class VoskSTT:
    """Non-streaming, LOCAL STT (Kaldi-based, lighter than Whisper) — no API
    key, no network call. Verified this phase: a real small en-us model
    download + a real KaldiRecognizer round-trip. `model_path=None` lets
    Vosk auto-download its own default model on first use (same convention
    as faster-whisper's HuggingFace auto-download)."""

    def __init__(self, *, model_path: str | None = VOSK_MODEL_PATH) -> None:
        import vosk

        vosk.SetLogLevel(-1)
        self._vosk = vosk
        self._model = vosk.Model(model_path=model_path) if model_path else vosk.Model(lang="en-us")

    async def recognize(self, buffer, *, conn_options=None) -> "object":
        import asyncio
        import json as _json

        import numpy as np
        from livekit import rtc
        from livekit.agents import stt as stt_module

        combined = rtc.combine_audio_frames(buffer)
        int16 = np.frombuffer(combined.data, dtype=np.int16).astype(np.float32)
        resampled = resample_linear(int16, combined.sample_rate, 16000).astype(np.int16)
        pcm_bytes = resampled.tobytes()

        def _run_recognizer() -> str:
            recognizer = self._vosk.KaldiRecognizer(self._model, 16000)
            recognizer.AcceptWaveform(pcm_bytes)
            result = _json.loads(recognizer.FinalResult())
            return result.get("text", "")

        text = await asyncio.to_thread(_run_recognizer)

        return stt_module.SpeechEvent(
            type=stt_module.SpeechEventType.FINAL_TRANSCRIPT,
            alternatives=[stt_module.SpeechData(text=text, language="en")],
        )


class PiperTTS:
    """Non-streaming, LOCAL TTS — no API key, no network call. Verified this
    phase: a real voice model download (en_US-lessac-medium) + a real
    synthesize() call producing real PCM bytes. The voice model is cached
    locally by huggingface_hub after the first download (same cache
    directory faster-whisper's own model downloads use)."""

    def __init__(self, *, repo_id: str = PIPER_VOICE_REPO, voice_file: str = PIPER_VOICE_FILE) -> None:
        from huggingface_hub import hf_hub_download
        from piper import PiperVoice

        onnx_path = hf_hub_download(repo_id=repo_id, filename=voice_file)
        hf_hub_download(repo_id=repo_id, filename=f"{voice_file}.json")
        self._voice = PiperVoice.load(onnx_path)

    async def synthesize_pcm(self, text: str) -> tuple[bytes, int]:
        """Returns (pcm_bytes, sample_rate) — Piper's own voice config sets
        the sample rate (22050Hz for en_US-lessac-medium), unlike the cloud
        providers above where this module picks a fixed rate."""
        import asyncio

        def _run() -> tuple[bytes, int]:
            chunks = list(self._voice.synthesize(text))
            pcm = b"".join(c.audio_int16_bytes for c in chunks)
            sample_rate = chunks[0].sample_rate if chunks else 22050
            return pcm, sample_rate

        return await asyncio.to_thread(_run)


def build_stt(*, sarvam_keyterms: list[str] | None = None, deepgram_keywords: list[tuple[str, float]] | None = None):
    """Tries STT_FALLBACK_CHAIN in order, returning the first that
    constructs successfully. Records every attempt in
    LAST_STT_CHAIN_RESULT (module-level — see this module's docstring) for
    agent.py to publish to the browser. Raises only if EVERY engine in the
    chain fails to construct (never during normal use — the local engines at
    the end of the default chain need no API key at all)."""
    from observability import log_event

    attempts = []
    for provider in STT_FALLBACK_CHAIN:
        try:
            stt_obj = _STT_BUILDERS[provider](sarvam_keyterms, deepgram_keywords)
            attempts.append({"provider": provider, "ok": True, "error": None})
            global LAST_STT_CHAIN_RESULT
            LAST_STT_CHAIN_RESULT = {"active_provider": provider, "attempts": attempts}
            if len(attempts) > 1:
                log_event("voice_provider_fallback", modality="stt", active=provider, attempts=attempts)
            return stt_obj
        except Exception as e:
            logger.warning("STT provider %r construction failed — trying next in chain", provider, exc_info=True)
            attempts.append({"provider": provider, "ok": False, "error": str(e)})

    LAST_STT_CHAIN_RESULT = {"active_provider": None, "attempts": attempts}
    log_event("voice_provider_chain_exhausted", modality="stt", attempts=attempts)
    raise RuntimeError(f"Every STT provider in the chain failed: {attempts}")


def build_tts():
    """Same chain mechanism as build_stt() above, for TTS_FALLBACK_CHAIN."""
    from observability import log_event

    attempts = []
    for provider in TTS_FALLBACK_CHAIN:
        try:
            tts_obj = _TTS_BUILDERS[provider]()
            attempts.append({"provider": provider, "ok": True, "error": None})
            global LAST_TTS_CHAIN_RESULT
            LAST_TTS_CHAIN_RESULT = {"active_provider": provider, "attempts": attempts}
            if len(attempts) > 1:
                log_event("voice_provider_fallback", modality="tts", active=provider, attempts=attempts)
            return tts_obj
        except Exception as e:
            logger.warning("TTS provider %r construction failed — trying next in chain", provider, exc_info=True)
            attempts.append({"provider": provider, "ok": False, "error": str(e)})

    LAST_TTS_CHAIN_RESULT = {"active_provider": None, "attempts": attempts}
    log_event("voice_provider_chain_exhausted", modality="tts", attempts=attempts)
    raise RuntimeError(f"Every TTS provider in the chain failed: {attempts}")


def _build_sarvam_stt(sarvam_keyterms, _deepgram_keywords):
    from livekit.agents import stt as stt_module
    from livekit.plugins import silero

    inner = SarvamSTT(keywords=sarvam_keyterms)

    class _SarvamSTTAdapter(stt_module.STT):
        def __init__(self) -> None:
            super().__init__(capabilities=stt_module.STTCapabilities(streaming=False, interim_results=False))

        async def _recognize_impl(self, buffer, *, language=None, conn_options):
            return await inner.recognize(buffer, conn_options=conn_options)

    return stt_module.StreamAdapter(stt=_SarvamSTTAdapter(), vad=silero.VAD.load())


def _build_sarvam_tts():
    from livekit.agents import tts as tts_module

    inner = SarvamTTS()

    class _SarvamChunkedStream(tts_module.ChunkedStream):
        async def _run(self, output_emitter) -> None:
            pcm = await inner.synthesize_pcm(self._input_text)
            output_emitter.initialize(request_id="", sample_rate=TTS_SAMPLE_RATE, num_channels=1, mime_type="audio/pcm")
            output_emitter.push(pcm)
            output_emitter.flush()

    class _SarvamTTSAdapter(tts_module.TTS):
        def __init__(self) -> None:
            super().__init__(capabilities=tts_module.TTSCapabilities(streaming=False), sample_rate=TTS_SAMPLE_RATE, num_channels=1)

        def synthesize(self, text, *, conn_options=None):
            return _SarvamChunkedStream(tts=self, input_text=text, conn_options=conn_options)

    return tts_module.StreamAdapter(tts=_SarvamTTSAdapter())


def _build_deepgram_stt(_sarvam_keyterms, deepgram_keywords):
    """`keywords` keeps stt_vocab.py's existing (term, intensity) tuple
    shape, distinct from Sarvam's plain string-list keyterms."""
    from livekit.plugins import deepgram

    return deepgram.STT(model="nova-2", language="en-IN", keywords=deepgram_keywords or [])


def _build_deepgram_tts():
    from livekit.plugins import deepgram

    return deepgram.TTS()


def _build_whisper_stt(_sarvam_keyterms, _deepgram_keywords):
    from livekit.agents import stt as stt_module
    from livekit.plugins import silero

    inner = FasterWhisperSTT()

    class _WhisperSTTAdapter(stt_module.STT):
        def __init__(self) -> None:
            super().__init__(capabilities=stt_module.STTCapabilities(streaming=False, interim_results=False))

        async def _recognize_impl(self, buffer, *, language=None, conn_options=None):
            return await inner.recognize(buffer, conn_options=conn_options)

    return stt_module.StreamAdapter(stt=_WhisperSTTAdapter(), vad=silero.VAD.load())


def _build_vosk_stt(_sarvam_keyterms, _deepgram_keywords):
    from livekit.agents import stt as stt_module
    from livekit.plugins import silero

    inner = VoskSTT()

    class _VoskSTTAdapter(stt_module.STT):
        def __init__(self) -> None:
            super().__init__(capabilities=stt_module.STTCapabilities(streaming=False, interim_results=False))

        async def _recognize_impl(self, buffer, *, language=None, conn_options=None):
            return await inner.recognize(buffer, conn_options=conn_options)

    return stt_module.StreamAdapter(stt=_VoskSTTAdapter(), vad=silero.VAD.load())


def _build_piper_tts():
    from livekit.agents import tts as tts_module

    inner = PiperTTS()

    class _PiperChunkedStream(tts_module.ChunkedStream):
        async def _run(self, output_emitter) -> None:
            pcm, sample_rate = await inner.synthesize_pcm(self._input_text)
            output_emitter.initialize(request_id="", sample_rate=sample_rate, num_channels=1, mime_type="audio/pcm")
            output_emitter.push(pcm)
            output_emitter.flush()

    class _PiperTTSAdapter(tts_module.TTS):
        def __init__(self) -> None:
            # Piper's real sample rate is only known once the voice model
            # loads (inside PiperTTS.__init__, already run by the time we're
            # here) — 22050 matches en_US-lessac-medium's own config;
            # ChunkedStream._run above uses the ACTUAL per-call rate
            # regardless, this is only the base class's advertised default.
            super().__init__(capabilities=tts_module.TTSCapabilities(streaming=False), sample_rate=22050, num_channels=1)

        def synthesize(self, text, *, conn_options=None):
            return _PiperChunkedStream(tts=self, input_text=text, conn_options=conn_options)

    return tts_module.StreamAdapter(tts=_PiperTTSAdapter())


_STT_BUILDERS = {
    "sarvam": _build_sarvam_stt,
    "deepgram": _build_deepgram_stt,
    "whisper": _build_whisper_stt,
    "vosk": _build_vosk_stt,
}

_TTS_BUILDERS = {
    "sarvam": _build_sarvam_tts,
    "deepgram": _build_deepgram_tts,
    "piper": _build_piper_tts,
}
