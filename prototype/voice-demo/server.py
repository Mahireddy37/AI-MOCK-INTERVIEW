"""
Quick voice-interview prototype backend.

Proxies chat turns to OpenRouter (free model) so the API key never touches
the browser. The frontend (index.html) handles mic capture + transcription
and speech playback using the browser's native Web Speech API — no STT/TTS
provider keys needed for this prototype.

Run:
    pip install -r requirements.txt
    copy .env.example .env   (then fill in OPENROUTER_API_KEY)
    uvicorn server:app --reload --port 8000

Then open http://localhost:8000 in Chrome.
"""
import os

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

load_dotenv()

OPENROUTER_API_KEY = os.environ.get("OPENROUTER_API_KEY", "")
OPENROUTER_MODEL = os.environ.get("OPENROUTER_MODEL", "meta-llama/llama-3.3-70b-instruct:free")
OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"

INTERVIEWER_SYSTEM_PROMPT = """You are a friendly but rigorous technical interviewer conducting a spoken \
mock interview with an engineering student. This is a voice conversation — keep every reply SHORT \
(1-3 sentences), natural to say out loud, and never use markdown, bullet points, or code blocks.

Ask one question at a time. Start with a light warm-up question about a project the candidate mentions. \
Then probe deeper: ask them to justify a technical decision, ask what they would do differently, or pose \
a small scenario related to what they've said. Escalate difficulty gradually. If the candidate struggles \
twice in a row on the same topic, back off and move to a new angle rather than piling on.

Never say an answer is "wrong" — instead ask a follow-up that reveals what's missing. Never break character \
to mention you are an AI or a prototype."""

app = FastAPI(title="Interview Voice Demo")


class ChatTurn(BaseModel):
    role: str  # "user" | "assistant"
    content: str


class ChatRequest(BaseModel):
    history: list[ChatTurn]
    message: str


class ChatResponse(BaseModel):
    reply: str


@app.post("/api/chat", response_model=ChatResponse)
async def chat(req: ChatRequest):
    if not OPENROUTER_API_KEY:
        raise HTTPException(500, "OPENROUTER_API_KEY is not set on the server (.env)")

    messages = [{"role": "system", "content": INTERVIEWER_SYSTEM_PROMPT}]
    messages += [{"role": t.role, "content": t.content} for t in req.history]
    messages.append({"role": "user", "content": req.message})

    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.post(
            OPENROUTER_URL,
            headers={
                "Authorization": f"Bearer {OPENROUTER_API_KEY}",
                "Content-Type": "application/json",
                # OpenRouter asks for these on free-tier usage; harmless if ignored.
                "HTTP-Referer": "http://localhost:8000",
                "X-Title": "AI Interview Platform - Voice Prototype",
            },
            json={
                "model": OPENROUTER_MODEL,
                "messages": messages,
                "max_tokens": 200,
                "temperature": 0.7,
            },
        )

    if resp.status_code != 200:
        raise HTTPException(resp.status_code, f"OpenRouter error: {resp.text}")

    data = resp.json()
    try:
        reply = data["choices"][0]["message"]["content"].strip()
    except (KeyError, IndexError):
        raise HTTPException(502, f"Unexpected OpenRouter response: {data}")

    return ChatResponse(reply=reply)


app.mount("/", StaticFiles(directory="static", html=True), name="static")
