"""
Director — the cheap, fast, structured-output-only decision call from
PLAN.md §9/§13, DPR §12.1/§13.2.

Runs on every candidate turn, BEFORE the interviewer replies: given the
current stage + the candidate's last answer, decides probe | advance |
clarify | wrap. This is what makes stage transitions depend on whether the
candidate actually ran out of depth, instead of a bare clock (the previous
phase's `should_advance()` time-only check now becomes a ceiling/safety-net,
not the only trigger — see agent.py's InterviewerAgent).

The actual model call goes through ../shared/llm_client.py — this file only
owns the DIRECTOR-SPECIFIC parts: the prompt, JSON parsing/repair tolerance,
and the "never crash the turn loop" fallback. Which provider/model actually
answers the call is entirely llm_client's concern; switching from OpenRouter
to AWS Bedrock (or picking a different model on either) needs zero changes
here — see llm_client.py's header and PLAN.md §9 / the project's LLM-provider
memory note.

Latency note: DPR §12.1 targets <350ms p50 for this call. On a free,
rate-limited OpenRouter model this is very unlikely to be met — latency_ms on
the returned DirectorDecision is MEASURED, not assumed, precisely so this can
be checked honestly rather than asserted, on whichever provider is active.
"""
import json
import logging
import sys
from dataclasses import dataclass
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "shared"))
from llm_client import complete  # noqa: E402

logger = logging.getLogger("interview-director")

VALID_DECISIONS = {"probe", "advance", "clarify", "wrap"}
VALID_ANSWER_QUALITY = {"strong", "weak", "n/a"}

DIRECTOR_PROMPT = """You are the "director" for a technical mock interview. You do NOT speak to the \
candidate — your only job is to decide what happens next. Respond with ONLY a JSON object, no \
commentary, no markdown fences, matching exactly:

{{"decision": "probe" | "advance" | "clarify" | "wrap", "answer_quality": "strong" | "weak" | "n/a", \
"reason_code": "short_snake_case_reason", "confidence_note": "short summary or null"}}

Meaning of each decision:
- "probe": the candidate's answer had more depth to give — go deeper on the same topic.
- "advance": the candidate has answered as deeply as they're going to here — move to a new question or stage.
- "clarify": the candidate's answer was ambiguous, off-topic, or didn't address the question.
- "wrap": the interview should move straight to closing (candidate seems done, distressed, or has \
clearly run out of relevant things to say for this entire interview, not just this one topic).

"answer_quality" is ONLY meaningful when decision is "probe" — it judges whether the candidate's \
last answer was actually correct/solid ("strong", so the NEXT question should escalate toward HARD) or \
shaky/incomplete-but-still-on-topic ("weak", so the NEXT question should stay at MEDIUM, not escalate). \
Use "n/a" for any other decision. There is no "basic" difficulty in this interview — every technical \
question is already at least medium difficulty.

"confidence_note": ONLY when the stage is "warmup" and the candidate just said something about how \
confident/comfortable they are with a specific skill or technology (e.g. "I'm pretty solid on React \
but shaky on system design") — a short plain-text summary of what they said, so later stages can \
weight what to probe harder. null in every other case, including every non-warmup stage.

Current stage: {stage_name}
Stage objective: {stage_objective}
Candidate's most recent answer: "{last_turn}"
"""


@dataclass
class DirectorDecision:
    decision: str
    reason_code: str
    latency_ms: float
    answer_quality: str = "n/a"
    fallback: bool = False  # True if this is a safe default because the real call failed
    confidence_note: str | None = None  # only ever set during the warmup stage, see DIRECTOR_PROMPT


def _strip_code_fence(raw: str) -> str:
    raw = raw.strip()
    if not raw.startswith("```"):
        return raw
    raw = raw.strip("`")
    if "\n" in raw:
        first_line, rest = raw.split("\n", 1)
        if first_line.strip().lower() in ("json", ""):
            return rest.strip()
    return raw


async def get_director_decision(
    stage_name: str,
    stage_objective: str,
    last_turn: str,
    *,
    organization_id: str | None = None,
    session_id: str | None = None,
) -> DirectorDecision:
    """Never raises. On ANY failure (missing credentials, timeout, bad JSON,
    unexpected shape), falls back to 'probe' — a broken Director must never
    crash the turn loop, same non-blocking principle PLAN.md §21 applies
    everywhere else.

    organization_id/session_id (DPR §9.6/§24, added this phase): passed
    straight through to llm_client.complete() for cost/latency logging —
    the Director runs ~25 times per session (DPR §12.1), making it the
    single highest-volume model role to actually track."""
    prompt = DIRECTOR_PROMPT.format(
        stage_name=stage_name, stage_objective=stage_objective, last_turn=last_turn[:2000]
    )

    try:
        result = await complete(
            "director", prompt, max_tokens=60, temperature=0.0,
            organization_id=organization_id, session_id=session_id,
        )
    except Exception as e:
        logger.warning("director call raised %r — falling back to 'probe'", e)
        return DirectorDecision(decision="probe", reason_code="exception", latency_ms=0.0, fallback=True)

    try:
        parsed = json.loads(_strip_code_fence(result.text))
        decision = parsed.get("decision", "probe")
        if decision not in VALID_DECISIONS:
            logger.warning("director returned invalid decision %r — falling back to 'probe'", decision)
            decision = "probe"
        answer_quality = parsed.get("answer_quality", "n/a")
        if answer_quality not in VALID_ANSWER_QUALITY:
            logger.warning("director returned invalid answer_quality %r — treating as 'n/a'", answer_quality)
            answer_quality = "n/a"
        reason = str(parsed.get("reason_code", "unspecified"))[:60]
        confidence_note = parsed.get("confidence_note")
        if not isinstance(confidence_note, str) or not confidence_note.strip():
            confidence_note = None
        return DirectorDecision(
            decision=decision, reason_code=reason, latency_ms=result.latency_ms,
            answer_quality=answer_quality, confidence_note=confidence_note,
        )
    except (json.JSONDecodeError, KeyError, AttributeError) as e:
        logger.warning("director returned unparseable output (%r) — falling back to 'probe'", e)
        return DirectorDecision(decision="probe", reason_code="unparseable", latency_ms=result.latency_ms, fallback=True)
