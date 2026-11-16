"""
Claim ledger — DPR §15.3, Batch 5 of the 2026-09-24 gap-closure plan.

Two independent LLM calls, both going through shared/llm_client.py (never a
raw provider SDK call, same rule as everywhere else in this prototype):

1. extract_claims() — runs on EVERY candidate turn, in the LIVE interview
   loop (agent.py's on_conversation_item_added, fire-and-forget). Pulls out
   short, checkable factual assertions ("I used Redis for caching," "the
   service handled 10k requests/sec") from what the candidate just said.
   Must be cheap and fast — it's on the live turn path — and must NEVER
   raise into the interview if it fails (same principle as diarization.py's
   fire-and-forget second-voice detection).

2. check_internal_consistency() — runs ONCE, in evaluate_session.py (a
   separate, async, post-session process — DPR §7.2's invariant that the
   evaluator never touches the live loop, and symmetrically that nothing in
   the live loop does evaluation-time judgment). Reads back every claim a
   session accumulated (shared/db.py's get_claims) and asks whether any two
   contradict each other — DPR §15.3's actual check.

Both are real LLM calls with no live API key to test them against in this
sandbox (same "structurally correct, tested with mocks" caveat as Director/
Interviewer/Evaluator/resume-extraction). What IS directly testable and
tested: the pure prompt-building functions, and extract_claims/
check_internal_consistency's response-parsing/fallback behavior against a
mocked llm_client.complete().
"""
import json
import logging

from llm_client import complete

logger = logging.getLogger("claim_ledger")

EXTRACTION_PROMPT_TEMPLATE = """Extract short, checkable factual claims the candidate just made about their \
own work/experience — things like technologies used, scale handled, their specific role, results achieved. \
Skip opinions, hedges ("I think", "maybe"), and questions. If there's nothing checkable, return an empty list.

Candidate's turn:
---
{turn_text}
---

Respond with ONLY a JSON object, no markdown fences, no commentary: {{"claims": ["...", "..."]}}
"""

CONSISTENCY_PROMPT_TEMPLATE = """Below is every checkable claim a candidate made across one interview, in the \
order they said them. Find pairs that are INTERNALLY INCONSISTENT with each other (not "unlikely" or \
"unverifiable" — actually contradictory). Most interviews will have zero.

Claims (index: text):
{numbered_claims}

Respond with ONLY a JSON object, no markdown fences, no commentary:
{{"inconsistencies": [{{"claim_indices": [int, int], "explanation": "one sentence"}}]}}
"""


def build_extraction_prompt(turn_text: str) -> str:
    """Pure — no I/O."""
    return EXTRACTION_PROMPT_TEMPLATE.format(turn_text=turn_text)


def build_consistency_prompt(claims: list[str]) -> str:
    """Pure — no I/O."""
    numbered = "\n".join(f"{i}: {c}" for i, c in enumerate(claims))
    return CONSISTENCY_PROMPT_TEMPLATE.format(numbered_claims=numbered)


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


async def extract_claims(turn_text: str, *, organization_id: str | None = None, session_id: str | None = None) -> list[str]:
    """Returns [] on ANY failure (malformed JSON, LLM error, wrong shape) —
    never raises. Caller (agent.py) is on the live turn loop; a claim-
    extraction hiccup must cost nothing more than "this turn's claims are
    lost," never the interview itself."""
    if not turn_text.strip():
        return []
    try:
        result = await complete(
            "claim_extraction", build_extraction_prompt(turn_text), max_tokens=200, temperature=0.1,
            organization_id=organization_id, session_id=session_id,
        )
        parsed = json.loads(_strip_code_fence(result.text))
        claims = parsed.get("claims", [])
        return [c for c in claims if isinstance(c, str) and c.strip()]
    except Exception:
        logger.warning("claim extraction failed for session %s — returning no claims for this turn", session_id, exc_info=True)
        return []


async def check_internal_consistency(
    claims: list[str], *, organization_id: str | None = None, session_id: str | None = None
) -> list[dict]:
    """Returns [] on no claims, or on ANY failure — same "never raise, worst
    case is silence" contract as extract_claims, since evaluate_session.py
    must still be able to produce a report even if this one check fails."""
    if len(claims) < 2:
        return []
    try:
        result = await complete(
            "claim_consistency", build_consistency_prompt(claims), max_tokens=400, temperature=0.1,
            organization_id=organization_id, session_id=session_id,
        )
        parsed = json.loads(_strip_code_fence(result.text))
        inconsistencies = parsed.get("inconsistencies", [])
        valid = []
        for item in inconsistencies:
            indices = item.get("claim_indices")
            if (
                isinstance(indices, list) and len(indices) == 2
                and all(isinstance(i, int) and 0 <= i < len(claims) for i in indices)
            ):
                valid.append({
                    "claims": [claims[indices[0]], claims[indices[1]]],
                    "explanation": item.get("explanation", ""),
                })
        return valid
    except Exception:
        logger.warning("claim consistency check failed for session %s — reporting no inconsistencies", session_id, exc_info=True)
        return []
