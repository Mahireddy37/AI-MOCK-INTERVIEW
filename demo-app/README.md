# AI Mock Interview — runnable demo

Full interview platform running locally with **no Docker and no cloud keys**.

## Run it — 2 terminals

**Terminal 1 — the LLM** (usually already running; only needed if the chip shows "AI offline"):
```bash
ollama serve
```

**Terminal 2 — the app:**
```bash
python "C:\Users\ch4ra\Desktop\AI mock interviews\AI mock interviews\demo-app\server.py"
```
Open **http://localhost:8000** in **Chrome or Edge**. (Postgres runs as a Windows service, so it's not a terminal you manage.)

First launch: create an account (username + password). Then upload a resume — the AI prepares your
question sets (this first step takes ~30–60s).

## The flow

Sign up → upload resume (parsed + stored, AI builds both modes' question sets + a coding problem) →
extraction review → **Dashboard (Interview / Assignment)** → Interview picks **with/without coding** →
**Consent** → **Device check** (mic, speakers, camera/face, latency, browser, background-noise gate) →
**Gaze calibration** → **Join** (proctored: fullscreen, camera, lockdown) → interview → **Report** (with
an integrity section).

For coding interviews: you answer all the spoken questions **first**, then the coding round opens.

## Tech stack

| Area | Technology |
|---|---|
| Backend | Python + FastAPI + Uvicorn |
| Database | **PostgreSQL** (local) — per-user accounts + session-wise data (`db.py`) |
| Auth | username/password, PBKDF2 hash + HMAC token (`auth.py`) |
| AI brain | local **Ollama** (`llama3.2:3b`) — resume extraction, questions, coding problems, report (`ai_brain.py`) |
| Coding problems | **AI-generated + self-verified** (expected outputs computed by executing the AI's reference solution) |
| Code execution | local `python`/`node` subprocess (`runner.py`) — *Judge0 stand-in; swap for Judge0 when Docker is available* |
| Voice | browser **Web Speech API** (TTS + STT) — *Sarvam planned* |
| Proctoring | on-device **MediaPipe** (face count + gaze) + Web Audio (noise) + lockdown (`proctoring.js`, `lockdown.js`) |
| Frontend | vanilla HTML/CSS/JS, single-page, light theme |

## Proctoring — what's detected

Flagged, timestamped, and shown in the report's **Integrity observations** section (observations for
human review, never an automatic cheating verdict):

- Tab / window switching (detected)
- Copy / paste / cut / right-click (blocked + flagged)
- Leaving fullscreen (detected + re-prompt)
- Gaze off-screen (calibrated, with duration)
- Second person in frame (MediaPipe face count)
- Face not visible
- Background noise / second voice (best-effort, Web Audio)

**Web-app limits (need a desktop/exam-browser to *enforce*):** cannot block OS screenshots, cannot
detect external screen recorders, cannot forcibly *prevent* app/tab switching (only detect + flag).

## Data model (Postgres `mock_interview_demo`)

- `users` — accounts
- `resumes` — one per upload: extraction + pre-generated `q_discussion` / `q_coding` / `q_assignment` + `coding_problem`
- `sessions` — one per attempt: transcript, coding result, proctoring events, report, score — all keyed by `user_id`

Each user only ever sees their own rows.

## Notes
- Use **Chrome/Edge** (Web Speech API). Allow camera + mic when prompted (proctored interview requires them).
- The DB connection uses the local Postgres superuser; configure via `PGUSER`/`PGPASSWORD`/`PGDATABASE` env vars if needed.
