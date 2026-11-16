"""
Single-switch LLM provider abstraction — the prototype's stand-in for the
`LLMService` PLAN.md §9/§12.2 describes.

Every LLM call in this prototype (Director's raw decision call, resume
extraction's raw structuring call, and the Interviewer's streaming LiveKit
LLM) goes through THIS file. Nothing outside it knows or cares whether a
request is actually going to OpenRouter or AWS Bedrock — set one env var,
`LLM_PROVIDER=openrouter` (default, free, testing) or `LLM_PROVIDER=bedrock`
(production), and every call site picks up the change with no code edits.

Both `agent/` and `server/` import this module via a small sys.path shim
(see the two lines at the top of director.py/agent.py/main.py) rather than a
proper installed package — this is prototype plumbing, not a recommendation
for the real monorepo, which should make this an actual installable package
under packages/py-shared per PLAN.md §3.

Two independent things can vary per role, both resolved here:
  - WHICH PROVIDER measures cost/latency differently (OpenRouter vs Bedrock)
  - WHICH MODEL within that provider (cheap/fast for Director, better for
    Interviewer/resume-extraction) — PLAN.md §9's role table

Adding a third provider later means adding one more branch in `complete()`/
`build_chat_llm()` and one more defaults dict — no call site changes.
"""
import json
import logging
import os
import time
from dataclasses import dataclass

import httpx

import db
from observability import log_event, log_model_request

logger = logging.getLogger("llm_client")

# $ per 1K tokens — best-effort, illustrative rates for the models actually
# configured below; NOT a live pricing feed (DPR §9.6/§24's model_requests
# table is the source of truth for real spend once real usage exists to
# measure). A model missing from this table logs cost_usd=None, never a
# fake 0.0 — "unknown" and "confirmed free" must stay distinguishable.
_RATE_PER_1K_USD = {
    "meta-llama/llama-3.2-3b-instruct:free": (0.0, 0.0),
    "meta-llama/llama-3.3-70b-instruct:free": (0.0, 0.0),
    "anthropic.claude-3-5-haiku-20241022-v1:0": (0.0008, 0.004),
    "anthropic.claude-3-5-sonnet-20241022-v2:0": (0.003, 0.015),
    "anthropic.claude-opus-4-1-20250805-v1:0": (0.015, 0.075),
}


def estimate_cost_usd(model: str, prompt_tokens: int, completion_tokens: int) -> float | None:
    """Pure — no I/O. Returns None (not 0.0) for a model outside the rate
    table above."""
    rates = _RATE_PER_1K_USD.get(model)
    if rates is None:
        return None
    input_rate, output_rate = rates
    return round((prompt_tokens / 1000) * input_rate + (completion_tokens / 1000) * output_rate, 6)

PROVIDER = os.environ.get("LLM_PROVIDER", "openrouter").lower()

_VALID_PROVIDERS = ("openrouter", "bedrock", "ollama")

# Batch 8 (DPR §12.2: "at least two direct providers" / §9.3 degradation
# ladder for the LLM layer specifically — distinct from agent.py's STT/TTS
# modality fallback, which is a different layer entirely). Empty/unset means
# no failover configured — a provider outage just raises, same as before
# this phase. Must be a DIFFERENT provider than PROVIDER, or it's ignored
# (logged once) rather than "failing over" to the same thing that just failed.
FALLBACK_PROVIDER = os.environ.get("LLM_FALLBACK_PROVIDER", "").lower() or None
if FALLBACK_PROVIDER == PROVIDER:
    logger.warning("LLM_FALLBACK_PROVIDER equals LLM_PROVIDER (%s) — ignoring, no real fallback configured", PROVIDER)
    FALLBACK_PROVIDER = None
elif FALLBACK_PROVIDER not in (None, *_VALID_PROVIDERS):
    logger.warning("Unknown LLM_FALLBACK_PROVIDER=%r — ignoring", FALLBACK_PROVIDER)
    FALLBACK_PROVIDER = None

# End-to-end buildout phase — a THIRD provider, a locally-running Ollama
# server (confirmed reachable and real-tested against this machine's actual
# installed models — gemma4:latest [vision-capable], llama3.2:3b,
# mistral:latest — both its native /api/chat and its OpenAI-compatible
# /v1/chat/completions endpoints, not assumed from documentation). Exists
# specifically so resume extraction/question generation (and, if
# LLM_PROVIDER=ollama is set process-wide, every other role too) can run
# with ZERO cloud API key.
#
# Real, measured latency on this machine (not estimated): a plain text call
# to the smallest model (llama3.2:3b) took ~7s cold; a VISION call to the
# larger gemma4 model (shared/resume_vision.py's use case) took ~196s —
# local inference is CPU/GPU-bound on whatever hardware Ollama runs on, not
# rate-limited by a remote API the way OpenRouter/Bedrock are, but "slow" can
# mean genuinely minutes, not seconds, for a large multimodal model. This
# module does NOT silently widen a caller's requested timeout to compensate
# — a caller asking for resume_vision.py's own moderate timeout and getting
# a timeout error, falling back to text extraction, is the CORRECT safe
# behavior (better than blocking an HTTP request for minutes); callers that
# know they're calling a slow local role should pass their OWN generous
# `timeout=` to complete(), same as any other role already does.
OLLAMA_BASE_URL = os.environ.get("OLLAMA_BASE_URL", "http://localhost:11434")

# Roles this prototype actually has. "interviewer" is handled separately by
# build_chat_llm() (it needs a LiveKit streaming LLM object, not raw text) —
# listed here anyway so its model-id resolution goes through the same table.
_ROLE_MODEL_ENV = {
    "director": "DIRECTOR_MODEL",
    "interviewer": "INTERVIEWER_MODEL",
    "resume_extraction": "RESUME_EXTRACTION_MODEL",
    "evaluator": "EVALUATOR_MODEL",
    # Batch 5 (claim ledger, DPR §15.3) — both cheap/fast, same price point as
    # "director": extraction runs once per candidate TURN (live loop, must be
    # fast/cheap), consistency-checking runs once per SESSION (evaluator,
    # async, can afford more but doesn't need to — it's a narrow judgment).
    "claim_extraction": "CLAIM_EXTRACTION_MODEL",
    "claim_consistency": "CLAIM_CONSISTENCY_MODEL",
    # End-to-end buildout phase (2026-09-25) — resume-grounded question-ladder
    # generation (shared/question_generator.py) and coding-problem generation
    # (server/coding_problem_generator.py). Runs once per resume+mode (cached
    # by content_hash), not per-turn, so it can afford a stronger model than
    # "director"/"claim_extraction" — closer to "resume_extraction"'s price
    # point, since a bad question ladder is as visible to the candidate as a
    # bad resume extraction.
    "question_generator": "QUESTION_GENERATOR_MODEL",
}

_OPENROUTER_DEFAULTS = {
    "director": "meta-llama/llama-3.2-3b-instruct:free",
    "interviewer": "meta-llama/llama-3.3-70b-instruct:free",
    "resume_extraction": "meta-llama/llama-3.3-70b-instruct:free",
    "evaluator": "meta-llama/llama-3.3-70b-instruct:free",  # DPR §12.1 wants "top-tier reasoning" — free tier has no such tier; closest available
    "claim_extraction": "meta-llama/llama-3.2-3b-instruct:free",
    "claim_consistency": "meta-llama/llama-3.2-3b-instruct:free",
    "question_generator": "meta-llama/llama-3.3-70b-instruct:free",
}

# Reasonable Bedrock model choices at each role's price/latency point — swap
# freely via the *_MODEL env vars without touching any code.
_BEDROCK_DEFAULTS = {
    "director": "anthropic.claude-3-5-haiku-20241022-v1:0",
    "interviewer": "anthropic.claude-3-5-sonnet-20241022-v2:0",
    "resume_extraction": "anthropic.claude-3-5-sonnet-20241022-v2:0",
    "evaluator": "anthropic.claude-opus-4-1-20250805-v1:0",  # DPR §12.1: "top-tier reasoning," async, latency-free
    "claim_extraction": "anthropic.claude-3-5-haiku-20241022-v1:0",
    "claim_consistency": "anthropic.claude-3-5-haiku-20241022-v1:0",
    "question_generator": "anthropic.claude-3-5-sonnet-20241022-v2:0",
}

# End-to-end buildout phase — real, locally-installed models on this
# machine (confirmed via `ollama list`/`GET /api/tags`, not guessed):
# gemma4:latest (8B, vision-capable, but runs its own extended "thinking"
# reasoning mode by default — measured at ~196s for a single vision call on
# this machine, see this file's top-of-module note), llama3.2:3b (smallest/
# fastest), and mistral:latest (mid-size, no vision, no thinking-mode
# overhead — measured comfortably faster than gemma4 for plain JSON
# generation on this machine). gemma4 is used ONLY for resume_extraction,
# the one role that actually needs its vision capability
# (shared/resume_vision.py) — every other role, including question_generator
# (also a one-call-per-resume, not-latency-critical role, but with no
# vision requirement), uses mistral instead specifically because gemma4's
# real measured latency made it impractical even for a non-realtime role.
_OLLAMA_DEFAULTS = {
    "director": "llama3.2:3b",
    "interviewer": "mistral:latest",
    "resume_extraction": "gemma4:latest",
    "evaluator": "mistral:latest",
    "claim_extraction": "llama3.2:3b",
    "claim_consistency": "llama3.2:3b",
    "question_generator": "mistral:latest",
}


def get_model_id(role: str, provider: str | None = None) -> str:
    """`provider` defaults to the primary PROVIDER. The *_MODEL env-var
    override (`explicit` below) only applies when resolving the PRIMARY
    provider's model — a deployment that sets e.g. DIRECTOR_MODEL is
    overriding its primary provider's model choice, and blindly reusing that
    same id string against a DIFFERENT provider on failover (Batch 8) would
    silently send, say, an OpenRouter model slug to Bedrock's Converse API.
    The fallback provider always uses its own defaults table instead."""
    provider = provider or PROVIDER
    if provider == PROVIDER:
        explicit = os.environ.get(_ROLE_MODEL_ENV[role])
        if explicit:
            return explicit
    if provider == "bedrock":
        defaults = _BEDROCK_DEFAULTS
    elif provider == "ollama":
        defaults = _OLLAMA_DEFAULTS
    else:
        defaults = _OPENROUTER_DEFAULTS
    return defaults[role]


@dataclass
class LLMResult:
    text: str
    latency_ms: float
    provider: str
    model: str
    prompt_tokens: int = 0
    completion_tokens: int = 0
    cached_tokens: int = 0
    cost_usd: float | None = None


async def complete(
    role: str,
    prompt: str,
    *,
    max_tokens: int = 200,
    temperature: float = 0.3,
    timeout: float = 15.0,
    organization_id: str | None = None,
    session_id: str | None = None,
    images: list[bytes] | None = None,
) -> LLMResult:
    """One-shot text completion — used by Director, resume extraction, and
    (end-to-end buildout phase) question/coding-problem generation. Callers
    that need JSON parse `result.text` themselves (fence-stripping/repair is
    a call-site concern; different prompts want different tolerance for a
    malformed response, so it doesn't belong in here).

    `images` (added this phase, PNG bytes per page): when given, sends a
    multimodal request instead of a text-only one — used by
    shared/resume_vision.py's vision-based resume extraction, which needs a
    vision-capable model to read multi-column/Canva-style resume layouts that
    break plain text extraction. Both providers below build their own
    multimodal message shape (OpenAI-style `image_url` content blocks for
    OpenRouter, Bedrock Converse's `image`/`source.bytes` content blocks) —
    request shapes match each provider's own documented API, not verified
    against a live call in this sandbox (no vision-capable API key
    available), same "structurally correct, not confirmed live" caveat as
    the rest of this module's Bedrock path.

    organization_id/session_id (added this phase, DPR §9.6/§24): purely for
    cost/latency logging to model_requests — pass them when the caller has
    them (agent.py's Director calls, evaluate_session.py) and omit them
    otherwise (resume extraction today has no tenant context yet at that
    point in the flow); a logging failure here never fails the completion
    itself.

    Provider circuit breaker (Batch 8, DPR §12.2/§9.3): if the PRIMARY
    provider raises, and LLM_FALLBACK_PROVIDER names a different real
    provider, this retries ONCE against that fallback before giving up —
    "attempt the configured primary, catch failure/timeout, fail over to the
    other provider automatically, log the failover." The returned
    LLMResult.provider/model reflect whichever one actually served the
    request, and the logged model_requests row's `fallback` column records
    that a failover happened (DPR §24's model-error/failover-rate metric
    reads this). latency_ms is measured across the WHOLE call, including the
    failed primary attempt — that's the true end-to-end latency the
    candidate/caller actually experienced, not just the winning attempt's."""
    model = get_model_id(role)
    start = time.monotonic()
    used_provider = PROVIDER
    is_fallback = False

    try:
        text, usage = await _dispatch(PROVIDER, model, prompt, max_tokens, temperature, timeout, images)
    except Exception:
        if FALLBACK_PROVIDER is None:
            log_event("model_request_failed", role=role, provider=PROVIDER, model=model, organization_id=organization_id, session_id=session_id)
            raise
        logger.warning(
            "Primary LLM provider %s failed for role=%s — failing over to %s",
            PROVIDER, role, FALLBACK_PROVIDER, exc_info=True,
        )
        used_provider = FALLBACK_PROVIDER
        is_fallback = True
        model = get_model_id(role, provider=FALLBACK_PROVIDER)
        try:
            text, usage = await _dispatch(FALLBACK_PROVIDER, model, prompt, max_tokens, temperature, timeout, images)
        except Exception:
            log_event("model_request_failed", role=role, provider=FALLBACK_PROVIDER, model=model, organization_id=organization_id, session_id=session_id)
            raise

    latency_ms = (time.monotonic() - start) * 1000
    cost_usd = estimate_cost_usd(model, usage["prompt_tokens"], usage["completion_tokens"])
    log_model_request(
        role=role, provider=used_provider, model=model, latency_ms=latency_ms,
        prompt_tokens=usage["prompt_tokens"], completion_tokens=usage["completion_tokens"],
        cached_tokens=usage["cached_tokens"], cost_usd=cost_usd, fallback=is_fallback,
        organization_id=organization_id, session_id=session_id,
    )

    try:
        async with db.session_scope(organization_id) as conn:
            await db.insert_model_request(
                organization_id=organization_id,
                session_id=session_id,
                role=role,
                provider=used_provider,
                model=model,
                prompt_tokens=usage["prompt_tokens"],
                completion_tokens=usage["completion_tokens"],
                cached_tokens=usage["cached_tokens"],
                latency_ms=latency_ms,
                cost_usd=cost_usd,
                fallback=is_fallback,
                conn=conn,
            )
    except Exception:
        logger.warning("Failed to log model_requests row for role=%s", role, exc_info=True)

    return LLMResult(
        text=text, latency_ms=latency_ms, provider=used_provider, model=model,
        prompt_tokens=usage["prompt_tokens"], completion_tokens=usage["completion_tokens"],
        cached_tokens=usage["cached_tokens"], cost_usd=cost_usd,
    )


async def _dispatch(
    provider: str, model: str, prompt: str, max_tokens: int, temperature: float, timeout: float,
    images: list[bytes] | None = None,
) -> tuple[str, dict]:
    if provider == "bedrock":
        return await _complete_bedrock(model, prompt, max_tokens, temperature, images)
    elif provider == "openrouter":
        return await _complete_openrouter(model, prompt, max_tokens, temperature, timeout, images)
    elif provider == "ollama":
        return await _complete_ollama(model, prompt, max_tokens, temperature, timeout, images)
    raise ValueError(f"Unknown provider={provider!r} (expected 'openrouter', 'bedrock', or 'ollama')")


def _build_openrouter_content(prompt: str, images: list[bytes] | None):
    """OpenAI-compatible vision message shape (OpenRouter proxies this
    unchanged to whichever vision-capable model is selected) — a plain
    string `content` when there are no images, so every existing text-only
    call site's request shape is completely unchanged."""
    if not images:
        return prompt
    import base64

    content = [{"type": "text", "text": prompt}]
    for image_bytes in images:
        b64 = base64.b64encode(image_bytes).decode("ascii")
        content.append({"type": "image_url", "image_url": {"url": f"data:image/png;base64,{b64}"}})
    return content


async def _complete_openrouter(
    model: str, prompt: str, max_tokens: int, temperature: float, timeout: float,
    images: list[bytes] | None = None,
) -> tuple[str, dict]:
    api_key = os.environ.get("OPENROUTER_API_KEY", "")
    if not api_key:
        raise ValueError("OPENROUTER_API_KEY is not set (LLM_PROVIDER=openrouter requires it)")
    async with httpx.AsyncClient(timeout=timeout) as client:
        resp = await client.post(
            "https://openrouter.ai/api/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
                "HTTP-Referer": "http://localhost:8000",
                "X-Title": "AI Interview Platform",
            },
            json={
                "model": model,
                "messages": [{"role": "user", "content": _build_openrouter_content(prompt, images)}],
                "max_tokens": max_tokens,
                "temperature": temperature,
            },
        )
    resp.raise_for_status()
    data = resp.json()
    text = data["choices"][0]["message"]["content"]
    usage = data.get("usage") or {}
    return text, {
        "prompt_tokens": usage.get("prompt_tokens", 0) or 0,
        "completion_tokens": usage.get("completion_tokens", 0) or 0,
        "cached_tokens": (usage.get("prompt_tokens_details") or {}).get("cached_tokens", 0) or 0,
    }


async def _complete_bedrock(
    model: str, prompt: str, max_tokens: int, temperature: float, images: list[bytes] | None = None,
) -> tuple[str, dict]:
    # aiobotocore (not plain boto3) on purpose: livekit-plugins-aws already
    # depends on it for the Interviewer's streaming LLM, so this reuses the
    # same dependency/version instead of adding a second AWS SDK that can
    # (and did, during testing) pin a conflicting botocore version. Genuinely
    # async, no thread offload needed. Bedrock's Converse API is used because
    # it's provider-agnostic WITHIN Bedrock (Anthropic/Meta/Amazon/Mistral/
    # Cohere all speak it) — swapping `model` alone is enough, same as
    # swapping the OpenRouter model id.
    import aiobotocore.session

    # Converse API image content blocks (AWS's documented shape): each block
    # is {"image": {"format": "png", "source": {"bytes": <raw bytes>}}} — raw
    # bytes, NOT base64 text (aiobotocore/boto3 handle the wire encoding
    # internally), appended after the text block, same ordering OpenRouter's
    # message uses above.
    content = [{"text": prompt}]
    for image_bytes in (images or []):
        content.append({"image": {"format": "png", "source": {"bytes": image_bytes}}})

    session = aiobotocore.session.get_session()
    async with session.create_client(
        "bedrock-runtime", region_name=os.environ.get("AWS_REGION", "us-east-1")
    ) as client:
        resp = await client.converse(
            modelId=model,
            messages=[{"role": "user", "content": content}],
            inferenceConfig={"maxTokens": max_tokens, "temperature": temperature},
        )
        text = resp["output"]["message"]["content"][0]["text"]
        # Converse API's documented response shape (AWS's own wire format,
        # not aiobotocore-specific) — cacheReadInputTokens is only present
        # when prompt caching is actually in play, hence the .get() default.
        usage = resp.get("usage") or {}
        return text, {
            "prompt_tokens": usage.get("inputTokens", 0) or 0,
            "completion_tokens": usage.get("outputTokens", 0) or 0,
            "cached_tokens": usage.get("cacheReadInputTokens", 0) or 0,
        }


def _build_ollama_messages(prompt: str, images: list[bytes] | None):
    """Ollama's own native /api/chat multimodal shape — a per-message
    `images` field of BASE64 strings (confirmed via a real call against this
    machine's gemma4:latest during this phase, not assumed from docs) —
    distinct from OpenAI-style `image_url` content blocks
    (_build_openrouter_content above). Always returns a one-message list;
    `images` omitted entirely (not an empty list) when there are none, since
    that's what a real, working text-only call against this server actually
    used."""
    message = {"role": "user", "content": prompt}
    if images:
        import base64

        message["images"] = [base64.b64encode(img).decode("ascii") for img in images]
    return [message]


async def _complete_ollama(
    model: str, prompt: str, max_tokens: int, temperature: float, timeout: float,
    images: list[bytes] | None = None,
) -> tuple[str, dict]:
    """Real Ollama server, real endpoint, real request/response shape — all
    confirmed by an actual call against this machine's running Ollama
    instance while building this (not assumed): `POST /api/chat`,
    `stream: false`, `options.num_predict`/`options.temperature`, response
    `message.content` + `prompt_eval_count`/`eval_count` for token usage.
    Ollama has no separate "cached tokens" concept the way OpenRouter/Bedrock
    do — always 0, not a fake nonzero guess. See this file's OLLAMA_BASE_URL
    note for why NO extra timeout padding happens here beyond what the
    caller explicitly asked for."""
    async with httpx.AsyncClient(timeout=timeout) as client:
        resp = await client.post(
            f"{OLLAMA_BASE_URL}/api/chat",
            json={
                "model": model,
                "messages": _build_ollama_messages(prompt, images),
                "stream": False,
                "options": {"num_predict": max_tokens, "temperature": temperature},
            },
        )
    resp.raise_for_status()
    data = resp.json()
    text = data.get("message", {}).get("content", "")
    return text, {
        "prompt_tokens": data.get("prompt_eval_count", 0) or 0,
        "completion_tokens": data.get("eval_count", 0) or 0,
        "cached_tokens": 0,
    }


def build_chat_llm(role: str = "interviewer"):
    """Returns a LiveKit-plugin LLM object for use inside AgentSession — the
    Interviewer needs the framework's streaming/tool-calling LLM interface,
    not the raw complete() above. Same provider switch, same *_MODEL env var
    resolution, just a different return shape because AgentSession needs it."""
    model = get_model_id(role)

    if PROVIDER == "bedrock":
        from livekit.plugins import aws

        return aws.LLM(model=model, region=os.environ.get("AWS_REGION", "us-east-1"))
    elif PROVIDER == "openrouter":
        from livekit.plugins import openai

        return openai.LLM(model=model, base_url="https://openrouter.ai/api/v1", api_key=os.environ["OPENROUTER_API_KEY"])
    elif PROVIDER == "ollama":
        from livekit.plugins import openai

        # Ollama's OpenAI-compatible endpoint (confirmed with a real call
        # against this machine's server during this phase) — the OpenAI SDK
        # requires a non-empty api_key string even though Ollama itself
        # never checks it.
        return openai.LLM(model=model, base_url=f"{OLLAMA_BASE_URL}/v1", api_key="ollama")
    else:
        raise ValueError(f"Unknown LLM_PROVIDER={PROVIDER!r} (expected 'openrouter', 'bedrock', or 'ollama')")
