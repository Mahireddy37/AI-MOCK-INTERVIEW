"""
AI Mock Interview — self-contained demo server (2-terminal setup).

Flow: accounts + per-user session-wise data (Postgres), AI question BANKS
generated from the whole resume and stored per student, sessions that randomly
sample those banks into a plan, browser voice, local code execution, on-device
proctoring, and a report with an integrity section.
"""
from __future__ import annotations

import asyncio
import hmac
import logging
import os
import random
import re
from pathlib import Path

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

# Load demo-app/.env BEFORE importing modules that read settings (db, ai_brain, auth) at import time.
try:
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).resolve().parent / ".env", override=False)
except ImportError:
    pass

import ai_brain
import auth
import db
import report_export
import resume_mount
import runner

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("demo-server")

HERE = Path(__file__).resolve().parent
WEB_DIR = HERE / "web"

app = FastAPI(title="AI Mock Interview — Demo")

# CORS_ORIGINS=https://your-site.vercel.app (comma-separated). Unset = any origin, fine for local
# development only. Auth is a Bearer header (no cookies), so credentials are not needed.
_CORS_ORIGINS = [o.strip() for o in os.environ.get("CORS_ORIGINS", "").split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_CORS_ORIGINS or ["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def _startup():
    await db.init()
    if _RESUME_OK:
        await resume_mount.init_resume_db()
    logger.info("Postgres ready (db=%s). Ollama model=%s", db.PG_DB, ai_brain.OLLAMA_MODEL)
    asyncio.create_task(ai_brain.warm_up())


async def current_user(authorization: str | None = Header(None)) -> dict:
    uid = auth.verify_token(authorization.removeprefix("Bearer ").strip()) if authorization else None
    if uid is None:
        raise HTTPException(401, "Not signed in")
    user = await db.get_user(uid)
    if user is None:
        raise HTTPException(401, "Account not found")
    return user


# ---------------- speech-to-text (backup for browsers whose built-in recognition fails) ----------------
# Any OpenAI-compatible /audio/transcriptions endpoint works (Groq has a free Whisper tier):
#   Groq:   STT_BASE_URL=https://api.groq.com/openai/v1  STT_API_KEY=gsk_...  STT_MODEL=whisper-large-v3-turbo
#   OpenAI: STT_API_KEY=sk-...   (base URL and model default to OpenAI / whisper-1)
# Unset STT_* falls back to LLM_* (if LLM_BASE_URL is Groq) or OPENAI_API_KEY.
def _deepgram_config() -> tuple[str, str, str] | None:
    """(api_key, model, language) when STT_PROVIDER=deepgram and DEEPGRAM_API_KEY is set, else None."""
    if os.environ.get("STT_PROVIDER", "").strip().lower() != "deepgram":
        return None
    key = os.environ.get("DEEPGRAM_API_KEY", "").strip()
    if not key:
        return None
    return (key, os.environ.get("DEEPGRAM_MODEL", "").strip() or "nova-3",
            os.environ.get("DEEPGRAM_LANGUAGE", "").strip() or "en-IN")


def _stt_config() -> tuple[str, str, str] | None:
    base = os.environ.get("STT_BASE_URL", "").strip().rstrip("/")
    key = os.environ.get("STT_API_KEY", "").strip()
    model = os.environ.get("STT_MODEL", "").strip()
    if not key:
        llm_base = os.environ.get("LLM_BASE_URL", "").strip().rstrip("/")
        if "groq.com" in llm_base:
            base, key = llm_base, os.environ.get("LLM_API_KEY", "").strip()
        else:
            key = os.environ.get("OPENAI_API_KEY", "").strip()
    if not key:
        return None
    if not base:
        base = "https://api.openai.com/v1"
    if not model:
        model = "whisper-large-v3-turbo" if "groq.com" in base else "whisper-1"
    return base, key, model


# Whisper invents stock phrases on silence / room noise ("Thank you.", "Thanks for watching").
_STT_HALLUCINATIONS = {"thank you", "thanks", "thank you very much", "thanks for watching", "thank you for watching",
                       "you", "bye", "bye bye", "okay", "ok", "yeah", "so", "uh", "um", "hmm"}

def _clean_transcript(js: dict) -> str:
    """Drop segments Whisper itself flags as probably-not-speech, then drop stock hallucinated phrases."""
    segs = js.get("segments")
    if isinstance(segs, list) and segs:
        keep = [str(sg.get("text", "")).strip() for sg in segs
                if float(sg.get("no_speech_prob", 0) or 0) < 0.5 and float(sg.get("avg_logprob", 0) or 0) > -1.0]
        text = " ".join(t for t in keep if t).strip()
    else:
        text = (js.get("text") or "").strip()
    norm = "".join(ch for ch in text.lower() if ch.isalnum() or ch == " ").strip()
    if norm in _STT_HALLUCINATIONS or len(norm) < 2:
        return ""
    return text


_STT_BASE_PROMPT = ("Technical job interview with an Indian-English speaker about internships, projects, software engineering. "
                    "Terms: HTTP, HTTPS, REST API, Flask, Django, FastAPI, Python, Java, JavaScript, React, Node.js, SQL, "
                    "Docker, AWS, Git, GitHub, JSON, machine learning, deep learning, supervised, unsupervised, "
                    "pytest, Jest, Spring Boot, Kubernetes, MongoDB, PostgreSQL, Redis, Jenkins, TypeScript, C++, JWT, CI/CD, "
                    "data structures, algorithms, internship, B.Tech, college.")


def _whisper_prompt(context: str, previous: str) -> str:
    """Whisper uses the prompt as vocabulary/style hints (only the last ~224 tokens count, so the most useful text goes last)."""
    ctx = " ".join((context or "").split())[:500]
    prev = " ".join((previous or "").split())[-200:]
    return " ".join(p for p in (_STT_BASE_PROMPT, ctx, prev) if p)


_TERM_FIXES = [(re.compile(p, re.I), r) for p, r in (
    (r"\bh\.?d\.?\s*t\.?v\.?\b", "HTTP"), (r"\bhttp\s+s\b", "HTTPS"), (r"\bjay\s*son\b", "JSON"),
    (r"\bsequel\b", "SQL"), (r"\bp\.?\s?test\b", "pytest"), (r"\bspring\s*boot\b", "Spring Boot"), (r"\bnode\s*js\b", "Node.js"), (r"\breact\s*js\b", "React.js"),
)]


def _fix_terms(text: str) -> str:
    for rx, rep in _TERM_FIXES:
        text = rx.sub(rep, text)
    return text


@app.post("/api/transcribe")
async def transcribe(file: UploadFile = File(...), context: str = Form(""), previous: str = Form(""), user: dict = Depends(current_user)):
    dg = _deepgram_config()
    cfg = _stt_config()
    if dg is None and cfg is None:
        raise HTTPException(503, "Server speech-to-text is not configured")
    data = await file.read()
    if len(data) < 1500:                       # too short to contain speech
        return {"text": ""}
    if len(data) > 8 * 1024 * 1024:
        raise HTTPException(413, "Audio segment too large")
    import httpx
    if dg is not None:
        dg_key, dg_model, dg_lang = dg
        try:
            async with httpx.AsyncClient(timeout=30) as client:
                r = await client.post(
                    "https://api.deepgram.com/v1/listen",
                    params={"model": dg_model, "language": dg_lang, "smart_format": "true", "punctuate": "true"},
                    headers={"Authorization": f"Token {dg_key}",
                             "Content-Type": file.content_type or "audio/webm"},
                    content=data,
                )
            r.raise_for_status()
            alt = r.json()["results"]["channels"][0]["alternatives"][0]
            return {"text": (alt.get("transcript") or "").strip()}
        except httpx.HTTPStatusError as e:
            logger.warning("Deepgram STT failed: %s %s", e.response.status_code, e.response.text[:200])
            if e.response.status_code in (401, 403):
                raise HTTPException(502, "Speech-to-text API key was rejected - check DEEPGRAM_API_KEY in .env")
            raise HTTPException(502, "Speech-to-text provider rejected the request")
        except Exception as e:                  # noqa: BLE001
            logger.warning("Deepgram STT error: %s", e)
            raise HTTPException(502, "Speech-to-text unavailable")
    base, key, model = cfg
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            r = await client.post(
                f"{base}/audio/transcriptions",
                headers={"Authorization": f"Bearer {key}"},
                data={"model": model, "language": "en", "response_format": "verbose_json", "temperature": "0",
                      "prompt": _whisper_prompt(context, previous)},
                files={"file": (file.filename or "audio.webm", data, file.content_type or "audio/webm")},
            )
        r.raise_for_status()
        return {"text": _fix_terms(_clean_transcript(r.json()))}
    except httpx.HTTPStatusError as e:
        logger.warning("STT failed: %s %s", e.response.status_code, e.response.text[:200])
        if e.response.status_code in (401, 403):
            raise HTTPException(502, "Speech-to-text API key was rejected - check STT_API_KEY in .env")
        raise HTTPException(502, "Speech-to-text provider rejected the request")
    except Exception as e:                      # noqa: BLE001
        logger.warning("STT error: %s", e)
        raise HTTPException(502, "Speech-to-text unavailable")


_stt_probe = {"t": 0.0, "ok": False}


async def _stt_working() -> bool:
    """True only if STT is configured AND the provider accepts the key (cached 5 min)."""
    import time
    dg = _deepgram_config()
    cfg = _stt_config()
    if dg is None and cfg is None:
        return False
    if time.time() - _stt_probe["t"] < 300:
        return _stt_probe["ok"]
    import httpx
    try:
        async with httpx.AsyncClient(timeout=8) as c:
            if dg is not None:
                r = await c.get("https://api.deepgram.com/v1/auth/token", headers={"Authorization": f"Token {dg[0]}"})
            else:
                r = await c.get(f"{cfg[0]}/models", headers={"Authorization": f"Bearer {cfg[1]}"})
        ok = r.status_code == 200
    except Exception:
        ok = False
    _stt_probe.update(t=time.time(), ok=ok)
    if not ok:
        logger.warning("STT key/provider check failed - voice will only work in browsers with built-in speech recognition")
    return ok


_llm_probe = {"t": 0.0, "ok": False}
_llm_probe_lock = asyncio.Lock()


async def _llm_working(force: bool = False) -> bool:
    """True only if the model actually answers (reachable != usable: quota/402 errors show up here). Cached 60s;
    force=True bypasses the cache (used by the pre-interview check so a stale 'ok' can never grant access)."""
    import time
    age = time.time() - _llm_probe["t"]
    if age < (15 if force else 60) and (not force or _llm_probe["ok"]):
        return _llm_probe["ok"]   # forced checks still reuse a *successful* probe from the last 15s
    async with _llm_probe_lock:   # many users at once share one probe instead of queueing 40 AI calls
        age = time.time() - _llm_probe["t"]
        if age < (15 if force else 60) and (not force or _llm_probe["ok"]):
            return _llm_probe["ok"]
        ok = bool(await ai_brain.ollama_up() and await ai_brain.ollama_complete("Reply with ok.", num_predict=8, timeout=20.0))
        _llm_probe.update(t=time.time(), ok=ok)
        return ok


def _llm_reason() -> str:
    """Human-readable reason shown when the AI service check fails."""
    if ai_brain.LLM_BASE_URL and not ai_brain.LLM_API_KEY:
        return "The AI API key is missing. Set LLM_API_KEY in demo-app/.env and restart the server."
    if ai_brain.LLM_BASE_URL:
        return "The AI API key was not accepted (or the AI service is unreachable). Check LLM_API_KEY / LLM_BASE_URL in demo-app/.env."
    return "The AI model is not responding. Make sure Ollama is running."


@app.get("/api/health")
async def health(fresh: bool = False):
    llm_ok = await _llm_working(force=fresh)
    return {"ok": True, "ollama": llm_ok, "llm_reason": None if llm_ok else _llm_reason(),
            "model": ai_brain.OLLAMA_MODEL, "stt": await _stt_working()}


@app.get("/api/config")
async def public_config():
    """Non-secret client configuration (e.g. where the integrated Resume Builder API lives)."""
    return resume_mount.public_config()


# ---------------- accounts ----------------
class SignupReq(BaseModel):
    username: str
    password: str
    full_name: str | None = None


class LoginReq(BaseModel):
    username: str
    password: str


@app.post("/api/signup")
async def signup(req: SignupReq):
    username = req.username.strip().lower()
    if len(username) < 3 or len(req.password) < 4:
        raise HTTPException(400, "Username must be 3+ chars and password 4+ chars.")
    if await db.get_user_by_username(username):
        raise HTTPException(409, "That username is already taken.")
    user = await db.create_user(username, await asyncio.to_thread(auth.hash_password, req.password), (req.full_name or "").strip() or None)
    return {"token": auth.sign_token(user["id"]), "username": user["username"], "full_name": user["full_name"], "has_resume": False}


@app.post("/api/login")
async def login(req: LoginReq):
    user = await db.get_user_by_username(req.username.strip().lower())
    if not user or not await asyncio.to_thread(auth.verify_password, req.password, user["password_hash"]):
        raise HTTPException(401, "Invalid username or password.")
    has_resume = await db.get_latest_resume(user["id"]) is not None
    return {"token": auth.sign_token(user["id"]), "username": user["username"], "full_name": user["full_name"], "has_resume": has_resume}


class SsoReq(BaseModel):
    username: str
    full_name: str | None = None


@app.post("/api/sso")
async def sso(req: SsoReq, x_sso_secret: str | None = Header(None)):
    # Trusted-server-to-server only: without SSO_SHARED_SECRET this endpoint is disabled, because it
    # issues a login token for any username.
    secret = os.environ.get("SSO_SHARED_SECRET", "")
    if not secret or not hmac.compare_digest(secret, x_sso_secret or ""):
        raise HTTPException(403, "SSO is disabled")
    username = req.username.strip().lower()
    clean_user = "".join(c if c.isalnum() or c in "._-" else "_" for c in username)[:60]
    if len(clean_user) < 3:
        clean_user = f"user_{clean_user}"

    user = await db.get_user_by_username(clean_user)
    if not user:
        full_name = (req.full_name or "").strip() or clean_user
        user = await db.create_user(clean_user, auth.hash_password("lms_sso_auto_pass"), full_name)
    elif req.full_name and req.full_name.strip() and user.get("full_name") != req.full_name.strip():
        try:
            async with db._pool.acquire() as conn:
                await conn.execute("UPDATE users SET full_name = $1 WHERE id = $2", req.full_name.strip(), user["id"])
            user["full_name"] = req.full_name.strip()
        except Exception:
            pass

    has_resume = await db.get_latest_resume(user["id"]) is not None
    return {
        "token": auth.sign_token(user["id"]),
        "username": user["username"],
        "full_name": user.get("full_name") or clean_user,
        "has_resume": has_resume,
    }


@app.get("/api/me")
async def me(user: dict = Depends(current_user)):
    has_resume = await db.get_latest_resume(user["id"]) is not None
    return {"username": user["username"], "full_name": user["full_name"], "has_resume": has_resume}


# ---------------- resume + banks ----------------
def _extract_text(filename: str, data: bytes) -> str:
    import io
    fn = (filename or "").lower()
    if fn.endswith(".pdf") or data[:4] == b"%PDF":
        from pypdf import PdfReader
        return "\n".join(p.extract_text() or "" for p in PdfReader(io.BytesIO(data)).pages)
    if fn.endswith(".docx") or data[:2] == b"PK":
        from docx import Document
        return "\n".join(p.text for p in Document(io.BytesIO(data)).paragraphs if p.text.strip())
    return data.decode("utf-8", errors="ignore")


# Track one background coding-bank task per resume so we never run two at once
# (which would double-hammer the single Ollama instance) and can cancel it when the
# interview ends so it never starves report generation.
_bg_coding_tasks: dict[int, "asyncio.Task"] = {}


async def _bg_coding_bank(resume_id: int, extraction: dict):
    """Background pipeline: fill the coding-problem bank up to 8, RESUMING from
    whatever is already saved, at LOW priority (yields to interview/report), and
    saving INCREMENTALLY after each problem. Runs to completion unless the process
    stops; a later session re-kicks it to continue if it didn't finish."""
    try:
        existing = await db.get_resume(resume_id)
        bank = list((existing or {}).get("q_bank_coding") or [])
        seen = {(b.get("title") or "").lower() for b in bank}
        difficulties = ["easy", "medium", "medium", "hard", "medium", "hard", "easy", "hard"]
        attempts = 0
        while len(bank) < 8 and attempts < 30:
            diff = difficulties[len(bank) % len(difficulties)]
            attempts += 1
            p = await ai_brain.gen_coding_problem(extraction, difficulty=diff,
                                                  avoid_titles=[b["title"] for b in bank], priority="low")
            if not p:
                continue
            key = (p.get("title") or "").lower()
            if not key or key in seen:
                continue
            seen.add(key)
            bank.append(p)
            await db.update_coding_bank(resume_id, bank)     # persist after each → usable ASAP
        if not bank:
            await db.update_coding_bank(resume_id, [{**ai_brain.FALLBACK_CODING, "_source": "fallback"}])
        logger.info("Coding bank complete for resume %s: %d problems", resume_id, len(bank))
    except asyncio.CancelledError:
        logger.info("Coding-bank generation stopped for resume %s", resume_id)
        raise
    except Exception:
        logger.warning("Background coding-bank generation failed for resume %s", resume_id, exc_info=True)
    finally:
        _bg_coding_tasks.pop(resume_id, None)


def _kick_coding_bank(resume_id: int, extraction: dict):
    """Start background coding-bank generation, but never a second one for the same
    resume while one is already running."""
    t = _bg_coding_tasks.get(resume_id)
    if t and not t.done():
        return
    _bg_coding_tasks[resume_id] = asyncio.create_task(_bg_coding_bank(resume_id, extraction))


def _cancel_coding_bank(resume_id: int | None):
    if resume_id is None:
        return
    t = _bg_coding_tasks.pop(resume_id, None)
    if t and not t.done():
        t.cancel()


@app.post("/api/resume")
async def upload_resume(file: UploadFile = File(...), user: dict = Depends(current_user)):
    data = await file.read()
    if len(data) > 10 * 1024 * 1024:
        raise HTTPException(413, "File too large (10MB max).")
    try:
        text = _extract_text(file.filename or "resume", data)
    except Exception as e:  # noqa: BLE001
        raise HTTPException(400, f"Could not read that file: {e}")
    if not text.strip():
        raise HTTPException(422, "No readable text found in that file.")

    # Before the dashboard: generate the 35 interview questions AND seed 1-2 coding
    # problems (time-boxed so the upload stays a few minutes). The remaining coding
    # problems (up to 8) then generate in the BACKGROUND at low priority, resuming and
    # saving incrementally, without ever blocking the interview or report.
    extraction = await ai_brain.extract_resume(text)
    bank = await ai_brain.gen_interview_bank(extraction, n=35)
    coding_seed = await ai_brain.gen_coding_bank(extraction, n=2, max_seconds=140, priority="high")
    resume_id = await db.create_resume(user["id"], file.filename or "resume", extraction, bank,
                                       coding_seed, len(coding_seed) > 0)
    _kick_coding_bank(resume_id, extraction)                            # background: fill the rest up to 8

    levels = {"easy": 0, "medium": 0, "hard": 0}
    for q in bank:
        levels[q.get("level", "medium")] = levels.get(q.get("level", "medium"), 0) + 1
    return {**extraction, "resume_id": resume_id,
            "counts": {"interview_questions": len(bank), "levels": levels, "coding": len(coding_seed)}}


# ---------------- sessions + plan ----------------
class SessionStartReq(BaseModel):
    mode: str = "interview"     # interview | assignment
    coding: bool = False


INTRO_QUESTIONS = [
    "To begin, please introduce yourself.",
    "What is your primary tech stack, and how comfortable are you with it?",
    "Tell me about a project you're most proud of, and why.",
]


def _theory_item(q: dict) -> dict:
    return {"type": "theory", "question": q["question"], "level": q.get("level", "medium")}


def _sample_theory(bank: list, k: int) -> list:
    order = {"easy": 0, "medium": 1, "hard": 2}
    chosen = random.sample(bank, min(k, len(bank))) if bank else []
    chosen.sort(key=lambda q: order.get(q.get("level", "medium"), 1))   # random pick, easy→hard order
    return [_theory_item(q) for q in chosen]


async def _build_plan(resume: dict, extraction: dict, mode: str, coding: bool) -> list:
    bank = resume.get("q_bank_interview") or [{"question": q, "level": l} for q, l in ai_brain._FALLBACK_BANK]
    coding_bank = resume.get("q_bank_coding") or []

    if mode == "assignment":
        # assignment = ONLY coding problems, chosen randomly from the coding bank
        n_assign = 4
        if coding_bank:
            picks = random.sample(coding_bank, min(n_assign, len(coding_bank)))
            random.shuffle(picks)
            return [{"type": "coding", "problem": p} for p in picks]
        # bank not ready yet — pending coding items, resolved lazily when reached
        return [{"type": "coding", "pending": True} for _ in range(n_assign)]

    # interviews open with mandatory basics for every candidate, then the AI-generated set
    intro = [{"type": "theory", "question": q, "level": "easy", "intro": True} for q in INTRO_QUESTIONS]

    if coding:  # interview with coding: intro + 9 spoken questions + 1 coding problem (last)
        items = intro + _sample_theory(bank, 9)
        # never block join on coding generation — embed a ready problem if the
        # bank is done, otherwise mark it pending and resolve it lazily when the
        # coding round is actually reached (see GET /api/coding/problem).
        if coding_bank:
            items.append({"type": "coding", "problem": random.choice(coding_bank)})
        else:
            items.append({"type": "coding", "pending": True})
        return items

    return intro + _sample_theory(bank, 10)  # interview without coding: intro + 10 questions


def _sanitize_plan(plan: list) -> list:
    """Strip test cases before sending the plan to the browser."""
    out = []
    for it in plan:
        if it["type"] == "coding":
            p = it.get("problem")
            if p:
                out.append({"type": "coding", "title": p["title"], "difficulty": p.get("difficulty", "medium"),
                            "statement": p["statement"], "starter": p["starter"], "function_name": p["function_name"]})
            else:
                out.append({"type": "coding", "pending": True})   # frontend fetches it when reached
        else:
            out.append({"type": "theory", "question": it["question"], "level": it.get("level", "medium")})
    return out


async def _resolve_coding_item(sess: dict, item_index: int) -> dict:
    """Fill in a pending coding item's problem and persist it. Guarantees a
    problem renders quickly: uses the ready AI bank if available, else makes ONE
    bounded generation attempt (≤45s), else falls back to a curated problem
    immediately — it never hangs."""
    plan = sess.get("plan") or []
    item = plan[item_index]
    if not item.get("problem"):
        resume = await db.get_resume(sess["resume_id"]) if sess.get("resume_id") else None
        coding_bank = (resume or {}).get("q_bank_coding") or []
        if coding_bank:
            item["problem"] = random.choice(coding_bank)
        else:
            extraction = (resume or {}).get("extraction") or {}
            problem = None
            try:
                problem = await asyncio.wait_for(ai_brain.gen_coding_problem(extraction), timeout=45)
            except Exception:
                problem = None
            if not problem:
                # pick a curated fallback NOT already used elsewhere in this plan
                used = {i.get("problem", {}).get("title") for i in plan if i.get("problem")}
                pool = [p for p in ai_brain.FALLBACK_POOL if p["title"] not in used] or ai_brain.FALLBACK_POOL
                problem = {**random.choice(pool), "_source": "fallback"}
            item["problem"] = problem
        await db.update_session_plan(sess["id"], sess["user_id"], plan)
    return item["problem"]


@app.post("/api/session/start")
async def session_start(req: SessionStartReq, user: dict = Depends(current_user)):
    if req.mode not in ("interview", "assignment"):
        raise HTTPException(400, "mode must be 'interview' or 'assignment'")
    # Server-side gate: the interview can never start unless the AI API key is currently accepted,
    # regardless of what the client UI does (direct calls / stale pages can't bypass it).
    if not await _llm_working(force=True):
        raise HTTPException(503, _llm_reason())
    resume = await db.get_latest_resume(user["id"])
    extraction = (resume or {}).get("extraction") or {}
    # self-heal: an old resume row (uploaded before question banks existed) has
    # no interview bank — regenerate it now so the candidate never gets the
    # generic fallback set.
    if resume and not resume.get("q_bank_interview"):
        bank = await ai_brain.gen_interview_bank(extraction, n=30)
        await db.update_interview_bank(resume["id"], bank)
        resume["q_bank_interview"] = bank
    coding = bool(req.coding) and req.mode == "interview"
    plan = await _build_plan(resume or {}, extraction, req.mode, coding)
    session_id = await db.create_session(user["id"], resume["id"] if resume else None, req.mode, coding, plan)
    # Coding interviews AND assignments need the coding bank — if it isn't complete
    # (fewer than 8, e.g. after a restart), resume background generation. _kick_coding_bank
    # is a no-op if one is already running, and _bg_coding_bank resumes from what's saved.
    if (coding or req.mode == "assignment") and resume and len(resume.get("q_bank_coding") or []) < 8:
        _kick_coding_bank(resume["id"], extraction)
    return {"session_id": session_id, "mode": req.mode, "coding": coding, "plan": _sanitize_plan(plan)}


class RunReq(BaseModel):
    session_id: int
    item_index: int
    language: str = "python"
    code: str


@app.get("/api/coding/problem")
async def coding_problem(session_id: int, item_index: int, user: dict = Depends(current_user)):
    """Resolve (lazily) and return the coding problem for a plan item — statement
    + starter only, never test cases. Called when the coding round is reached."""
    sess = await db.get_session_for_user(session_id, user["id"])
    if not sess:
        raise HTTPException(404, "Session not found")
    plan = sess.get("plan") or []
    if item_index < 0 or item_index >= len(plan) or plan[item_index]["type"] != "coding":
        raise HTTPException(400, "That item is not a coding problem.")
    p = await _resolve_coding_item(sess, item_index)
    return {"id": p.get("id"), "title": p["title"], "difficulty": p.get("difficulty", "medium"),
            "statement": p["statement"], "starter": p["starter"], "function_name": p["function_name"],
            "test_count": len(p.get("tests", []))}


_CODE_SEM = asyncio.Semaphore(int(os.environ.get("CODE_RUN_CONCURRENCY", "6")))


@app.post("/api/coding/run")
async def coding_run(req: RunReq, user: dict = Depends(current_user)):
    sess = await db.get_session_for_user(req.session_id, user["id"])
    if not sess:
        raise HTTPException(404, "Session not found")
    plan = sess.get("plan") or []
    if req.item_index < 0 or req.item_index >= len(plan) or plan[req.item_index]["type"] != "coding":
        raise HTTPException(400, "That item is not a coding problem.")
    if req.language not in ("python", "javascript"):
        raise HTTPException(400, "Only python and javascript are supported.")
    problem = await _resolve_coding_item(sess, req.item_index)
    # Run in a worker thread (never block the event loop) and cap concurrent subprocesses.
    async with _CODE_SEM:
        return await asyncio.to_thread(runner.run_candidate, req.language, req.code, problem["function_name"],
                                       problem["tests"], problem.get("unordered", False))


# ---------------- answer grading ----------------
class EvalReq(BaseModel):
    question: str
    answer: str


EVAL_SYS = "You are a strict, fair technical interviewer who grades answers. Respond with ONLY a JSON object."
EVAL_PROMPT = """Grade the candidate's answer to the interview question.

Question: {q}
Candidate answer (spoken, may contain filler words like "uh"/"um" and speech-recognition typos - ignore those): {a}

Score from 0 to 100 on correctness, relevance and depth:
  0-15   empty, off-topic, or "I don't know"
  16-35  mostly wrong or almost no relevant content
  36-55  partly correct but vague, shallow, or missing the key point
  56-75  correct core idea, limited depth or examples
  76-90  correct and clear with good detail or an example
  91-100 complete, precise, well-structured
Rules: wrong facts lower the score even if the answer is long. Long waffle, repeated phrases or
keyword lists with no real explanation score under 35. Length alone earns nothing.

Return ONLY JSON: {{"score": <integer 0-100, NOT out of 10>, "sufficient": <true|false>, "note": "<one short sentence>"}}
"sufficient" is false if the answer is empty, off-topic, wrong, or shows the candidate does not know it."""


def _coerce_score(v, sufficient: bool | None) -> int | None:
    """Turn whatever the model returned (85, 7.5, "85", "85/100", "8/10") into an int 0-100, or None."""
    if isinstance(v, bool) or v is None:
        return None
    if isinstance(v, (int, float)):
        num, den = float(v), None
    else:
        m = re.search(r"(-?\d+(?:\.\d+)?)\s*(?:/|out of)\s*(\d+(?:\.\d+)?)", str(v)) or re.search(r"(-?\d+(?:\.\d+)?)", str(v))
        if not m:
            return None
        num = float(m.group(1)); den = float(m.group(2)) if m.lastindex and m.lastindex >= 2 else None
    if den:
        num = num / den * 100
    elif 0 < num <= 10 and sufficient is not False:
        num *= 10                                  # model answered out of 10 despite the instructions
    return max(0, min(100, round(num)))


def _coerce_bool(v) -> bool | None:
    if isinstance(v, bool):
        return v
    if isinstance(v, (int, float)):
        return bool(v)
    if isinstance(v, str):
        t = v.strip().lower()
        if t in ("true", "yes", "y", "1"): return True
        if t in ("false", "no", "n", "0"): return False
    return None


async def _score_answer(question: str, answer: str) -> dict:
    """Grade one answer. `graded` is False (and score None) when the AI could not be reached or
    returned nothing usable - we never invent a score from answer length."""
    ans = (answer or "").strip()
    if len(ans) < 8:
        return {"score": 0, "sufficient": False, "graded": True, "note": "No substantive answer given."}
    for _attempt in range(4):                      # retries cover rate limits (429) and bad JSON
        if _attempt:
            await asyncio.sleep(2 * _attempt)      # 2s, 4s, 6s backoff
        raw = await ai_brain.ollama_complete(EVAL_PROMPT.format(q=question, a=ans[:6000]),
                                             system=EVAL_SYS, temperature=0.1, num_predict=160, timeout=60.0)
        parsed = ai_brain.extract_json(raw or "")
        if not isinstance(parsed, dict):
            continue
        suff = _coerce_bool(parsed.get("sufficient"))
        score = _coerce_score(parsed.get("score"), suff)
        if score is None:
            continue
        if suff is None:
            suff = score >= 40
        return {"score": score, "sufficient": suff, "graded": True, "note": str(parsed.get("note", "")).strip()[:200]}
    logger.warning("Answer could not be graded (AI unavailable or unusable reply)")
    return {"score": None, "sufficient": None, "graded": False, "note": "Not graded - AI grader unavailable."}


@app.post("/api/evaluate-answer")
async def evaluate_answer(req: EvalReq, user: dict = Depends(current_user)):
    return await _score_answer(req.question, req.answer)


# ---------------- complete + report ----------------
def _pad_unattempted(transcript: list, plan: list) -> list:
    """List every planned item in the report; ones never answered score 0.
    Matches by question text so it is safe to call on an already-padded transcript."""
    out = list(transcript)
    # Positional: the first N theory / coding items of the plan were reached; every later one is unattempted.
    theory_done = sum(1 for t in transcript if t.get("type", "theory") != "coding")
    coding_done = sum(1 for t in transcript if t.get("type") == "coding")
    ti = ci = 0
    for item in plan or []:
        if item.get("type") == "coding":
            ci += 1
            if ci > coding_done:
                title = (item.get("title") or (item.get("problem") or {}).get("title") or "").strip()
                out.append({"type": "coding", "question": f"Coding: {title}" if title else f"Coding problem {ci}",
                            "answer": "(no answer)", "score": 0, "note": "Not attempted - interview ended early"})
        else:
            ti += 1
            if ti > theory_done:
                out.append({"type": "theory", "question": item.get("question", ""), "answer": "(no answer)",
                            "score": 0, "note": "Not attempted - interview ended early"})
    return out

class CompleteReq(BaseModel):
    session_id: int
    transcript: list[dict] = []      # [{type, question, answer, score, note}]
    coding_result: dict | None = None
    proctoring: dict = {}


REPORT_SYS = "You write concise, constructive interview reports. Respond with ONLY a JSON object."
REPORT_PROMPT = """Write a short interview report from this transcript.
Return ONLY: {{"summary": "2-3 sentences", "strengths": ["...","..."],
  "improvements": ["...","..."], "verdict": "one short recommendation line"}}
The overall score is {avg}/100: the average over ALL {total} items, where {skipped} item(s) were not attempted and scored 0.
If you mention a score, use exactly {avg}/100 (never a single item's score), and mention the unattempted items.
Transcript (question / answer / score):
{lines}"""


def _integrity_summary(proctoring: dict) -> dict:
    events = proctoring.get("events", []) if isinstance(proctoring, dict) else []
    counts = {"tab_switch": 0, "copy_paste": 0, "fullscreen_exit": 0, "gaze_off_screen": 0,
              "multiple_faces": 0, "face_absent": 0, "background_noise": 0}
    gaze_ms = 0
    for e in events:
        t = e.get("type")
        if t in counts:
            counts[t] += 1
        if t == "gaze_off_screen":
            gaze_ms += int(e.get("durationMs", 0) or 0)
    flags = []
    if counts["tab_switch"]: flags.append(f"Left the interview tab/window {counts['tab_switch']}×")
    if counts["fullscreen_exit"]: flags.append(f"Exited fullscreen {counts['fullscreen_exit']}×")
    if counts["copy_paste"]: flags.append(f"Copy/paste attempted {counts['copy_paste']}×")
    if counts["multiple_faces"]: flags.append(f"More than one face detected {counts['multiple_faces']}×")
    if counts["face_absent"]: flags.append(f"Face not visible {counts['face_absent']}×")
    if counts["gaze_off_screen"]: flags.append(f"Looked off-screen {counts['gaze_off_screen']}× (~{round(gaze_ms/1000)}s)")
    if counts["background_noise"]: flags.append(f"Background noise / second voice {counts['background_noise']}×")

    # "Click me" attention checks (with the gaze point each miss occurred at)
    att_shown = sum(1 for e in events if e.get("type") == "attention_shown")
    att_clicked = sum(1 for e in events if e.get("type") == "attention_clicked")
    att_missed = max(0, att_shown - att_clicked)
    missed_points = [e.get("point") for e in events if e.get("type") == "attention_missed" and e.get("point")]
    attention = {"shown": att_shown, "clicked": att_clicked, "missed": att_missed, "missed_points": missed_points}
    if att_shown and att_missed:
        at = f" at {', '.join(missed_points)}" if missed_points else ""
        flags.append(f"Attention: missed {att_missed} of {att_shown} 'Click me' prompts{at}")

    terminated = proctoring.get("terminated") if isinstance(proctoring, dict) else None

    return {"counts": counts, "gaze_off_screen_ms": gaze_ms, "attention": attention, "terminated": terminated,
            "flags": flags, "clean": not flags and not terminated, "events": events[-200:]}


@app.post("/api/session/complete")
async def session_complete(req: CompleteReq, user: dict = Depends(current_user)):
    sess = await db.get_session_for_user(req.session_id, user["id"])
    if not sess:
        raise HTTPException(404, "Session not found")

    req.transcript = _pad_unattempted(req.transcript, sess.get("plan") or [])

    # NOTE: the background coding-bank job is NOT cancelled here — it must run until
    # all 8 problems exist. It runs at low priority, so this report's LLM calls (high
    # priority) preempt it and aren't starved.

    # Safety net: score any theory answer still unscored (background scoring during
    # the interview normally fills these in). Empty/skipped answers are included and
    # score 0 (via _score_answer's short-circuit) so they count against the average
    # instead of being silently dropped.
    for t in req.transcript:
        if t.get("type", "theory") == "theory" and t.get("score") is None:
            ev = await _score_answer(t.get("question", ""), t.get("answer", ""))
            t["score"] = ev["score"]            # None when the AI grader was unavailable
            if not t.get("note"):
                t["note"] = ev.get("note", "")

    scores = [t.get("score", 0) for t in req.transcript if isinstance(t.get("score"), (int, float))]
    avg = round(sum(scores) / len(scores)) if scores else 0

    lines = "\n".join(f"- Q: {t.get('question','')}\n  A: {(t.get('answer','') or '(no answer)')[:500]} [score {t.get('score',0)}]"
                      for t in req.transcript) or "(no questions answered)"
    skipped = sum(1 for t in req.transcript if not (t.get("answer") or "").strip() or t.get("answer") == "(no answer)")
    raw = await ai_brain.ollama_complete(REPORT_PROMPT.format(lines=lines[:7000], avg=avg, total=len(req.transcript), skipped=skipped),
                                         system=REPORT_SYS, temperature=0.4, num_predict=700, timeout=90.0)
    parsed = ai_brain.extract_json(raw or "")
    if isinstance(parsed, dict) and parsed.get("summary"):
        report = {"summary": str(parsed.get("summary", "")),
                  "strengths": [str(s) for s in parsed.get("strengths", [])][:5],
                  "improvements": [str(s) for s in parsed.get("improvements", [])][:5],
                  "verdict": str(parsed.get("verdict", ""))}
    else:
        answered = sum(1 for t in req.transcript if (t.get("answer") or "").strip())
        report = {"summary": f"Completed {answered} of {len(req.transcript)} items; average score {avg}/100.",
                  "strengths": ["Engaged with the questions."] if answered else [],
                  "improvements": ["Add more depth and concrete examples."],
                  "verdict": "Promising — keep practising." if avg >= 60 else "Needs more preparation."}

    integrity = _integrity_summary(req.proctoring)
    report.update({"score": avg, "integrity": integrity, "coding_result": req.coding_result, "transcript": req.transcript})
    await db.complete_session(req.session_id, user["id"], avg, req.transcript, req.coding_result, integrity, report)
    return report


@app.get("/api/sessions")
async def sessions_list(user: dict = Depends(current_user)):
    rows = await db.list_sessions(user["id"])
    return {"sessions": [{"id": r["id"], "mode": r["mode"], "coding": r["coding"], "status": r["status"],
                          "score": r["score"],
                          "started_at": r["started_at"].isoformat() if r["started_at"] else None,
                          "completed_at": r["completed_at"].isoformat() if r["completed_at"] else None} for r in rows]}


@app.delete("/api/session/{session_id}")
async def session_delete(session_id: int, user: dict = Depends(current_user)):
    if not await db.delete_session(session_id, user["id"]):
        raise HTTPException(404, "Session not found")
    return {"ok": True}


@app.get("/api/session/{session_id}")
async def session_detail(session_id: int, user: dict = Depends(current_user)):
    """Full stored report for the reports screen's 'view questions & answers'."""
    sess = await db.get_session_for_user(session_id, user["id"])
    if not sess:
        raise HTTPException(404, "Session not found")
    transcript = _pad_unattempted(sess.get("transcript") or [], sess.get("plan") or [])
    report = sess.get("report")
    if isinstance(report, dict):
        report = {**report, "transcript": transcript}
    return {"id": sess["id"], "mode": sess["mode"], "coding": sess["coding"], "score": sess["score"],
            "report": report, "transcript": transcript}


@app.get("/api/session/{session_id}/export")
async def export_report(session_id: int, format: str = "pdf", user: dict = Depends(current_user)):
    sess = await db.get_session_for_user(session_id, user["id"])
    if not sess or not sess.get("report"):
        raise HTTPException(404, "No completed report for this session")
    report = sess["report"]
    candidate = user.get("full_name") or user.get("username") or "Candidate"
    mode = sess.get("mode", "interview")
    if format == "docx":
        data = report_export.build_docx(report, candidate, mode)
        media = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        ext = "docx"
    else:
        data = report_export.build_pdf(report, candidate, mode)
        media = "application/pdf"
        ext = "pdf"
    fname = f"interview-report-{session_id}.{ext}"
    return Response(content=data, media_type=media,
                    headers={"Content-Disposition": f'attachment; filename="{fname}"'})


_RESUME_OK = resume_mount.mount_resume_builder(app)

from fastapi.responses import FileResponse as _FileResponse


# Clean page URLs (/home, /dashboard, /resume/..., /report/<id>) all serve the single-page app.
@app.get("/resume/{rest:path}", include_in_schema=False)
async def _spa_resume(rest: str):
    f = (WEB_DIR / "resume" / rest).resolve()
    if rest and f.is_file() and WEB_DIR.resolve() in f.parents:     # e.g. /resume/resume-module.js
        return _FileResponse(f)
    return _FileResponse(WEB_DIR / "index.html")


@app.get("/report/{rest:path}", include_in_schema=False)
@app.get("/home", include_in_schema=False)
@app.get("/dashboard", include_in_schema=False)
@app.get("/upload", include_in_schema=False)
@app.get("/format", include_in_schema=False)
@app.get("/consent", include_in_schema=False)
@app.get("/resume", include_in_schema=False)
async def _spa_page(rest: str = ""):
    return _FileResponse(WEB_DIR / "index.html")


app.mount("/", StaticFiles(directory=str(WEB_DIR), html=True), name="web")


if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", "8000"))
    logger.info("Starting AI Mock Interview on http://localhost:%d", port)
    uvicorn.run(app, host=os.environ.get("HOST", "127.0.0.1"), port=port, log_level="info")
