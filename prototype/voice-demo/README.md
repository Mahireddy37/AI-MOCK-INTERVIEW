# Voice Interview Prototype

A throwaway prototype, **not** part of the production build in `/apps`. It exists to prove out
the core loop — speak an answer, get an AI-generated follow-up question spoken back — with zero
paid infrastructure.

## What it actually is vs. the real architecture

| This prototype | Production plan (see `PLAN.md`) |
|---|---|
| Browser Web Speech API for STT + TTS | LiveKit Agents + Deepgram-class streaming STT + Indian-English streaming TTS |
| One LLM call per turn, single "interviewer" prompt | Two calls per turn: cheap Director (probe/advance/clarify/wrap) + fast Interviewer |
| Free OpenRouter model | Configurable per-role model, ≥2 direct providers |
| No stage machine, no resume, no scoring | Full stage machine, resume-driven questions, rubric evaluation |
| Runs on your laptop, no transport layer | WebRTC via LiveKit, client VAD gating, barge-in |

Use this to demo "does the voice round-trip feel acceptable" and "does the model behave like an
interviewer" — not to judge production latency or voice quality, which depend entirely on the
real STT/TTS providers this prototype doesn't use.

## Setup

1. Get a free API key at https://openrouter.ai/keys
2. `cd prototype/voice-demo`
3. `pip install -r requirements.txt`
4. Copy `.env.example` to `.env` and paste in your key:
   ```bash
   cp .env.example .env
   ```
5. Run it:
   ```bash
   uvicorn server:app --reload --port 8000
   ```
6. Open **http://localhost:8000** in **Chrome or Edge** (Web Speech API isn't supported in Firefox/Safari).
7. Allow microphone access when prompted. Click the mic button and answer out loud.

## Known rough edges (it's a prototype)

- Free OpenRouter models are rate-limited and occasionally slow/unavailable — if a request hangs
  or 429s, wait a moment or swap `OPENROUTER_MODEL` in `.env` for another free model.
- Web Speech API recognition quality varies by accent/mic and sends audio to Google's servers
  (Chrome's built-in implementation) — fine for a local demo, not a privacy-equivalent stand-in
  for the on-device/provider-controlled pipeline the real product needs.
- No barge-in: the mic only listens after you click it, and again after the reply finishes speaking.
- No conversation persistence — refreshing the page loses history.
