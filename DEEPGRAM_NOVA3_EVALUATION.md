# Deepgram Nova-3 — Integration Evaluation (AI Mock Interview)

No code was changed. Nothing here is a measured benchmark: no Deepgram key, no test audio and no running app
were used. Every claim is tagged:

- **[VERIFIED-REPO]** read directly in this repository
- **[DOCS]** from web sources (mostly third-party summaries; confirm on developers.deepgram.com)
- **[ESTIMATE]** arithmetic or judgment
- **[UNTESTED]** assumption that needs a test

---

## 1. Existing system (what the repo actually does)

| Area | Finding |
|---|---|
| Backend | FastAPI + Uvicorn (`demo-app/server.py`), Postgres, local/OpenRouter LLM (`ai_brain.py`) [VERIFIED-REPO] |
| Frontend | Vanilla JS single page (`web/app.js`), no framework [VERIFIED-REPO] |
| Primary STT | Browser Web Speech API, `lang = "en-IN"`, continuous + interim results (`app.js` ~L662) [VERIFIED-REPO] |
| Server STT | `POST /api/transcribe`: 7 s MediaRecorder segments → OpenAI-compatible `/audio/transcriptions` (Whisper) [VERIFIED-REPO] |
| Merge rule | Whisper text overrides browser text once any arrives; browser text is only a live preview [VERIFIED-REPO] |
| Answer end | Hands-free. 15 s no-start timeout, **15 s** silence ends the answer (`PAUSE_MS = 15000`; the code comment says 6 s, so the comment is stale) [VERIFIED-REPO] |
| Scoring | `/api/evaluate-answer` → `_score_answer(question, answer)` sends **plain text only** to the LLM, no confidence data. Report built from the same text (`/api/session/complete`) [VERIFIED-REPO] |
| Existing Deepgram work | Only in `prototype/voice-agent-livekit`: uses **nova-2** with `keywords` boosting, `en-IN`, never run with a live key. `stt_vocab.py` notes that `keywords` does not work on Nova-3, which needs `keyterm` [VERIFIED-REPO] |

### Likely root cause of the faults you see — a config bug [VERIFIED-REPO]

`demo-app/.env` has:
- `STT_BASE_URL` = Groq, but `STT_API_KEY` is an **OpenRouter-format key** (`sk-or-v1-…`), which Groq will not accept.
- `STT_MODEL=openai/whisper-large-v3` is an OpenRouter-style ID. Groq's ID has no `openai/` prefix.

Consequence [likely, UNTESTED]: `/api/transcribe` returns 502 ("key was rejected"), `_stt_working()` is false, and the app runs on the **browser recognizer alone**. That recognizer is where "are" and "see" for spelled letters come from, and it has no vocabulary hints. Fix this and re-test before concluding Whisper itself is the problem. Also treat that key as exposed: it is in a plain file I read, so rotate it if the file is ever shared.

---

## 2. Nova-3 capability assessment

| Capability | Status |
|---|---|
| Streaming over WebSocket | Yes [DOCS] |
| Word timestamps + confidences, punctuation, capitalization | Yes (`smart_format`/`punctuate`, word objects) [DOCS] |
| Keyterm prompting (plain terms, no weights; replaces `keywords` on Nova-3) | Yes, also mid-stream; limits conflict across sources (about 100 terms vs 500 tokens), so check the Key Term Limits docs [DOCS] |
| Indian English (`en-IN`) | Listed by a third-party host (Cloudflare); not confirmed in Deepgram's own table [DOCS, partial] |
| Diarization | Yes, billed as an add-on. Little value here: one mic, and the interviewer is browser TTS, not in the mic stream [DOCS/ESTIMATE] |
| End-of-speech: `endpointing`, `utterance_end_ms` (needs `interim_results=true`) | Yes [DOCS] |
| Connection limit | 150 concurrent streams on Pay-as-you-go, 225 on Growth, per project [DOCS, conflicting sources] |
| Accuracy vs Whisper or browser | **Unknown for your audio** [UNTESTED]. Only vendor-run benchmarks exist (Deepgram 4.53% WER on AssemblyAI's English streaming benchmark, a competitor's test) |
| Spelled letters / names | Keyterms help names; letter-by-letter spelling stays hard for every model [UNTESTED] |

---

## 3. Scenario evaluation

No scenario below was run. "Expected" means documentation-based reasoning, not a result.

| # | Scenario | Existing system | Nova-3 expected | Status |
|---|---|---|---|---|
| 1 | Normal interview | Browser interim text is fast; Whisper is accurate but arrives about 7 s late per segment | Interim results in a few hundred ms | UNTESTED |
| 2 | Indian accent | Browser `en-IN` is decent but no vocabulary; Whisper depends on the prompt | `en-IN` plus keyterms | UNTESTED |
| 3 | Background noise | Whisper hallucinates stock phrases on noise (code already filters them) | Less prone to invented phrases, needs verification | UNTESTED |
| 4 | Fast speaking | 7 s fixed cuts can split words mid-way | Continuous stream, no hard cuts | DOCS/UNTESTED |
| 5 | Long pauses | 15 s client timer decides; fine | Same timer should stay authoritative; Deepgram endpointing only finalizes segments | VERIFIED-REPO + design |
| 6 | Technical terms | Static prompt string only | Per-candidate keyterms from the parsed resume | DOCS/UNTESTED |
| 7 | Network drops | A failed segment is lost (warns once, no retry) | Needs reconnect plus a buffer of unsent audio, which must be built | VERIFIED-REPO |
| 8 | 30–60 min | Short segments, little memory | One long socket needs keepalive and reconnect logic | UNTESTED |
| 9 | Concurrency | Limited by the Groq/OpenAI rate limits | 150 streams per project on Pay-as-you-go | DOCS |
| 10 | Wrong transcript → scoring | LLM scores raw text with no uncertainty signal; a misheard word lowers the score | Same risk. Needs mitigation (section 7) | VERIFIED-REPO |

---

## 4. Benchmark table

| Metric | Existing system | Nova-3 |
|---|---|---|
| WER | Not measured | Not measured |
| First transcript latency | Not measured | Not measured |
| Finalization latency | Not measured | Not measured |
| Indian accent / noise / technical vocabulary | Not measured | Not measured |
| Concurrent sessions | Not tested | 150 streams per project [DOCS] |
| Reliability | Currently misconfigured (section 1) | Not tested |
| Cost | Provider-dependent; Groq pricing not verified here | See section 6 |

To fill the table: record 20–30 real candidate answers (clear, accented, noisy, fast, spelled names), write reference
transcripts by hand, and score every engine with `jiwer` using identical text normalization. Vendors' numbers swing
by several points depending on normalization.

---

## 5. Integration architecture

Options:

| Option | Verdict |
|---|---|
| Browser → Deepgram directly | Needs a short-lived token to keep the key out of the browser (Deepgram offers temporary keys [DOCS, verify]). No server-side transcript logging. |
| **Browser → FastAPI WebSocket proxy → Deepgram** (recommended) | Key stays on the server, the existing auth (`current_user`) applies, the server stores the transcript, can inject resume keyterms, and can retry. Costs one extra hop. |
| Keep chunked `/api/transcribe` with Nova-3 pre-recorded | Smallest change, but keeps the 7 s lag and the mid-word cuts. |

```
Mic ─ MediaRecorder (webm/opus, ~250 ms chunks)
        │  WebSocket + auth token
        ▼
FastAPI /ws/stt  ── add keyterms (name, skills, projects from resume)
        │  forwards audio, sends KeepAlive when silent
        ▼
Deepgram Nova-3 (language=en-IN, interim_results, utterance_end_ms, smart_format)
        │  interim + final results with word confidences
        ▼
FastAPI: buffer final text per question, write to DB, relay interim to browser
        ▼
Browser caption + 15 s pause timer (stays authoritative)
        ▼
POST /api/evaluate-answer (text + low-confidence words) → LLM → score → report
```

Reconnect design: keep a ring buffer of the last few seconds of audio on the client, reopen the socket on drop
(exponential backoff), replay the buffer, and fall back to the browser recognizer or typed answer if reconnecting fails.
Keep the Web Speech API as the last-resort fallback.

---

## 6. Cost (prices are from third-party pages and conflict; confirm at deepgram.com/pricing)

Streaming Nova-3 monolingual is listed at **$0.0048/min** (promotional on some pages, with a regular rate of
**$0.0077/min** on others). Add-ons (diarization, keyterm) are extra and I could not confirm their price. Pre-recorded
Nova-3 is listed at about $0.0043/min.

| Usage | At $0.0048/min | At $0.0077/min |
|---|---|---|
| 10-min interview | $0.048 | $0.077 |
| 30-min interview | $0.144 | $0.231 |
| 60-min interview | $0.288 | $0.462 |
| 1,000 interviews/month at 30 min | $144 | $231 |
| 100 concurrent sessions, per hour | $28.80 | $46.20 |

[ESTIMATE] These assume audio is streamed for the whole session. Streaming only while a question is open would cut that.
The 100-session case is under the 150-stream limit but leaves little headroom, and a second project does not add
concurrency [DOCS]. The existing system's cost was not calculated because its provider is currently misconfigured.

---

## 7. Impact on interview quality and scoring

- Transcription errors flow straight into scoring: `_score_answer` sees only plain text, so a misheard term
  can read as a wrong answer. This is the biggest risk and it exists with any STT engine.
- Mitigations (not implemented): pass low-confidence words to the grader and tell it to tolerate probable
  ASR errors on technical terms; use resume keyterms; keep the raw transcript so a human can review it.
- Spelled names and letters will still fail sometimes. Take the candidate's name from the account/resume, not speech.
- Nova-3 can improve answer capture and live captions. It cannot improve the LLM's judgment.

---

## 8. Recommendation

1. **Existing system:** working architecture, but the server STT config is broken, so the browser recognizer is probably doing all the work.
2. **Nova-3:** strong candidate, documented features fit your needs (streaming, keyterms, `en-IN`), accuracy on your audio is unproven.
3. **Decision: enhance, don't replace yet.**
   - Step 0 (minutes): fix the Groq key and model ID in `.env`, then re-test to get a true Whisper baseline.
   - Step 1 (about 0.5–1 day [ESTIMATE]): add Nova-3 as a second provider in `/api/transcribe` with resume keyterms.
   - Step 2 (about 1–2 days [ESTIMATE]): build the `jiwer` test harness on 20–30 recorded clips and compare engines.
   - Step 3 (about 3–5 days [ESTIMATE], only if Nova-3 wins): the WebSocket proxy with reconnection and a keepalive.
   - Keep the browser recognizer and typed answer as fallbacks, and keep the 15 s pause timer as the end-of-answer rule.
4. **Risks:** conflicting pricing, concurrency limits, `en-IN` support unconfirmed, long-socket reliability untested, scoring sensitivity to transcript errors.
