"""
Evaluator — DPR §19/§21, PLAN.md §14.

Standalone script/process, deliberately NOT imported by agent.py — this is
the DPR §7.2 architectural invariant ("the evaluator must never participate
in the live interview loop") made structurally true, not just a runtime
timing rule: evaluation code doesn't exist anywhere in the voice-agent
process's dependency tree.

Run against a single session:
    python evaluate_session.py <session_id>

Or watch for newly-completed sessions and evaluate them as they appear —
a crude stand-in for a real queue-based worker (PLAN.md §3's apps/workers /
Celery), good enough to demonstrate "a worker discovers completed sessions
independently," not a production queue:
    python evaluate_session.py --watch

Reads the transcript + session metadata from Postgres (shared/db.py),
computes deterministic signals from the turns themselves, calls the
evaluator LLM role via shared/llm_client.py for the judged dimensions,
computes core_composite app-side (never model-returned, per PLAN.md §14),
and persists everything as a NEW evaluation row — re-scoring-safe, never
overwrites a prior evaluation (db.create_evaluation flips is_current in the
same transaction).

Known simplifications vs. PLAN.md/DPR, stated plainly rather than hidden:
- Deterministic signals are limited to what this prototype's turns table
  actually captures: per-stage ceiling level (max difficulty_level reached).
  No coding-block signals folded in here (tests passed etc. are scored
  entirely separately via compute_coding_score, DPR §16.4 — never blended
  into these deterministic_signals or the core composite). Claim-ledger
  inconsistency checks (DPR §15.3) ARE wired in as of Batch 5 — see
  shared/claim_ledger.py and this function's own claim_inconsistencies line;
  claims are extracted live (agent.py) and only checked for consistency
  here, in the separate evaluator process. The prompt tells the model what
  it doesn't have, rather than silently omitting the context.
- No curated reference-answer bank exists for stack_fundamentals/scenario
  (see stage_machine.py's module docstring), so "correctness_within_stack"
  has nothing authoritative to compare against — the model is judging
  correctness unaided here, which is exactly the failure mode DPR §15.1's
  question-class split exists to avoid. The prompt explicitly tells the
  model to hold a lower confidence on this one dimension for that reason.
- Evidence spans reference turn_index, not character offsets within a turn
  (DPR §22.1's evidence_spans table has start_char/end_char) — a coarser
  grain, but still a real, checkable pointer into the transcript.
- No prompt/rubric REGISTRY (DPR §21) — prompt_version is a content hash of
  the prompt template computed at import time. Real re-scoring support (a
  changed prompt changes the hash; re-running creates a new evaluation row,
  never overwrites) without a full versioned-artifact registry/DB table.
- NOT verified against a real Postgres instance or a real LLM call — same
  sandbox limitation as everything else touching live infra in this
  prototype. What IS verified: every pure function (deterministic-signal
  computation, prompt building, response validation, composite calculation)
  directly, and the full evaluate_session() flow with a mocked LLM response
  and a mocked DB.
"""
import argparse
import asyncio
import hashlib
import json
import logging
import sys
import uuid
from pathlib import Path

from dotenv import load_dotenv

# Pre-existing gap, found by actually running this for real: this file never
# called load_dotenv() at all, so evaluator/.env (DATABASE_URL,
# ADMIN_DATABASE_URL, LLM_PROVIDER, OPENROUTER_API_KEY, ...) was silently
# never loaded — only real shell-exported env vars ever reached this
# process, contradicting the README's own "fill in evaluator/.env" setup
# instructions. MUST run before importing db (below) — see agent/agent.py's
# and server/main.py's identical fix for why (db.py reads DATABASE_URL/
# ADMIN_DATABASE_URL as module-level constants at import time).
load_dotenv(Path(__file__).resolve().parent / ".env")

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "shared"))
import db  # noqa: E402
from llm_client import complete, get_model_id  # noqa: E402
import claim_ledger  # noqa: E402

logger = logging.getLogger("evaluator")

CROSS_STACK_DIMENSIONS = [
    "ownership_depth",
    "ceiling_depth",
    "technical_communication",
    "reasoning_under_scenario",
]
ALL_DIMENSIONS = CROSS_STACK_DIMENSIONS + ["correctness_within_stack"]
VALID_LEVEL_RANGE = range(1, 6)

# Matches stage_machine.py's `scored` stages — kept as a plain set here
# rather than importing agent/stage_machine.py, since evaluator/ must not
# depend on agent/ at all (see module docstring).
SCORED_STAGES = {"stack_fundamentals", "deep_dive", "scenario", "code_walkthrough"}

MAX_ATTEMPTS = 2  # one retry on invalid output — DPR doesn't specify a count


def compute_deterministic_signals(transcript: list[dict]) -> dict:
    """Pure: per-stage ceiling level reached (max difficulty_level recorded
    among turns in each scored stage) + turn counts. Deliberately everything
    DPR §19.5 calls "deterministic" that this prototype's turns table can
    actually supply — see module docstring for what's still missing."""
    by_stage: dict[str, dict] = {}
    for turn in transcript:
        stage = turn.get("stage_name")
        if stage not in SCORED_STAGES:
            continue
        entry = by_stage.setdefault(stage, {"turn_count": 0, "max_difficulty_level": 0})
        entry["turn_count"] += 1
        level = turn.get("difficulty_level")
        if level is not None:
            entry["max_difficulty_level"] = max(entry["max_difficulty_level"], level)

    return {"by_stage": by_stage, "total_turns": len(transcript)}


EVALUATOR_PROMPT_TEMPLATE = """You are scoring a completed technical mock interview transcript. \
You are NOT part of the live interview — you have the full transcript already, take your time.

Never state that an answer was "wrong" — describe what it did or did not cover, against what a \
strong answer at that level would include. Every score needs at least one evidence_span pointing \
at a specific turn_index that supports it.

Declared stack: {declared_stack}

Deterministic signals already computed (do not re-derive these, use them as context):
{deterministic_signals_json}

NOTE: no curated reference-answer bank exists yet for this stack's fundamentals/scenario questions \
(a known prototype limitation) — for "correctness_within_stack" specifically, judge based on general \
technical accuracy, and set a LOWER confidence than you would if scoring against a real reference.

Score these 5 dimensions, each on an anchored 1-5 scale (1=minimal, 5=excellent), with a one-sentence \
descriptor and a confidence (0-1, your OWN certainty in this specific score given the evidence \
available — NOT the candidate's confidence or emotional state):
- ownership_depth: can the candidate defend work claimed on their resume?
- ceiling_depth: how far up the difficulty ladder did they get before stopping? (cross-reference the \
max_difficulty_level signal above)
- technical_communication: can they explain something technical clearly?
- reasoning_under_scenario: trade-off reasoning, constraint clarification, failure anticipation
- correctness_within_stack: coverage against what a correct answer would include (see note above)

Respond with ONLY a JSON object, no markdown fences, no commentary, matching exactly:
{{
  "dimension_scores": [
    {{"dimension": "...", "level": 1-5, "descriptor": "...", "confidence": 0.0-1.0,
      "evidence_spans": [{{"turn_index": int, "quote": "short exact quote from that turn"}}]}}
  ],
  "next_actions": ["...", "...", "..."]
}}

Transcript:
---
{transcript_text}
---
"""

PROMPT_VERSION = hashlib.sha256(EVALUATOR_PROMPT_TEMPLATE.encode()).hexdigest()[:16]


def _format_transcript(transcript: list[dict]) -> str:
    return "\n".join(
        f"[{t['turn_index']}] ({t.get('stage_name', '?')}) {t['speaker']}: {t['text']}" for t in transcript
    )


def build_evaluator_prompt(transcript: list[dict], declared_stack: str | None, deterministic_signals: dict) -> str:
    """Pure — no I/O, fully unit-testable with synthetic transcripts."""
    return EVALUATOR_PROMPT_TEMPLATE.format(
        declared_stack=declared_stack or "unknown",
        deterministic_signals_json=json.dumps(deterministic_signals, indent=2),
        transcript_text=_format_transcript(transcript),
    )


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


def validate_evaluation_response(parsed) -> tuple[bool, str]:
    """Pure: strict-schema validation per DPR §21's "first-attempt
    schema-valid structured output" requirement. Returns (is_valid, error)."""
    if not isinstance(parsed, dict) or "dimension_scores" not in parsed:
        return False, "missing dimension_scores"

    scores = parsed["dimension_scores"]
    if not isinstance(scores, list):
        return False, "dimension_scores is not a list"

    seen_dimensions = set()
    for score in scores:
        if not isinstance(score, dict):
            return False, "a dimension_score entry is not an object"
        dim = score.get("dimension")
        if dim not in ALL_DIMENSIONS:
            return False, f"unknown dimension {dim!r}"
        seen_dimensions.add(dim)
        level = score.get("level")
        if not isinstance(level, int) or level not in VALID_LEVEL_RANGE:
            return False, f"invalid level for {dim}: {level!r}"
        confidence = score.get("confidence")
        if not isinstance(confidence, (int, float)) or not (0 <= confidence <= 1):
            return False, f"invalid confidence for {dim}: {confidence!r}"

    missing = set(ALL_DIMENSIONS) - seen_dimensions
    if missing:
        return False, f"missing dimensions: {sorted(missing)}"

    return True, ""


def compute_core_composite(dimension_scores: list[dict]) -> float:
    """Pure: PLAN.md §14's composite formula — equal-weighted mean of the 4
    CROSS-STACK dimensions only. `correctness_within_stack` is deliberately
    excluded (DPR §19.2 marks it "No" for cross-stack comparability; blending
    it in would silently make two candidates on different stacks
    incomparable under the same number)."""
    levels = [s["level"] for s in dimension_scores if s["dimension"] in CROSS_STACK_DIMENSIONS]
    return sum(levels) / len(levels) if levels else 0.0


CORE_DIMENSION_WEIGHT_OUT_OF_100 = 25  # 4 cross-stack dimensions x 25 = 100, equal-weighted per PLAN.md's own recommendation


def compute_core_composite_100(dimension_scores: list[dict]) -> float:
    """Pure: a /100 headline number, added per the 2026-09-24 requirements
    review ("grade them on multiple aspects all of them adding up to 100").
    Derived FROM the same rigorous anchored 1-5 dimensions above — does NOT
    replace compute_core_composite() or the underlying scale. DPR §19.3
    deliberately moved away from a granular unbounded scale (clustering,
    meaningless agreement statistics); a 0-100 scale has that problem even
    more severely if it were the actual SCORING mechanism. This is purely a
    derived display convenience: each of the 4 cross-stack dimensions
    contributes its level/5 share of 25 points. Coding score is deliberately
    NOT folded in (DPR §16.4: never blended into the core composite —
    reported as its own separate figure, unchanged)."""
    levels = [s["level"] for s in dimension_scores if s["dimension"] in CROSS_STACK_DIMENSIONS]
    if not levels:
        return 0.0
    return round(sum((level / 5) * CORE_DIMENSION_WEIGHT_OUT_OF_100 for level in levels), 1)


def compute_coding_score(submissions: list[dict]) -> float | None:
    """Pure: DPR §16.4 — the coding score is computed ENTIRELY from
    deterministic signals (never model judgment) and is NEVER blended into
    core_composite. Takes the best test-pass ratio across all FINAL
    submissions (a candidate may submit, keep working, resubmit) and maps it
    linearly onto the same 1-5 anchored scale the other dimensions use:
    0% passing -> 1, 100% passing -> 5. Returns None if there are no final
    submissions at all (discussion-only mode) — never a fake 0, which would
    look like "attempted and failed completely" rather than "didn't happen"."""
    final_submissions = [s for s in submissions if s.get("is_final") and s.get("tests_total")]
    if not final_submissions:
        return None

    best_ratio = max(s["tests_passed"] / s["tests_total"] for s in final_submissions)
    return round(1 + 4 * best_ratio, 2)


async def evaluate_session(session_id: str) -> dict:
    """The full flow: fetch -> prompt -> call -> validate (retry once) ->
    compute composite -> persist. Returns a result dict for logging/CLI
    display; the durable record is what's written to Postgres.

    Tenancy (added this phase): every db.py call below now takes `conn=`
    from a single db.session_scope() opened here — without it, every one of
    these calls would silently see/write ZERO rows once RLS is enabled
    (interview_sessions/turns/evaluations/etc. all deny an unscoped
    connection), a real bug this phase's tenancy rollout would otherwise
    have introduced into the evaluator specifically. organization_id is
    resolved via db.get_session_organization_id() — the one narrow
    admin-pool read that exists specifically to bootstrap this, since a bare
    session_id alone can't open an org-scoped connection (see that
    function's docstring)."""
    organization_id = await db.get_session_organization_id(session_id)

    async with db.session_scope(organization_id) as conn:
        session = await db.get_session(session_id, conn=conn)
        if session is None:
            raise ValueError(f"no such session: {session_id}")

        transcript = await db.get_session_transcript(session_id, conn=conn)
        if not transcript:
            raise ValueError(f"session {session_id} has no transcript to evaluate")

        deterministic_signals = compute_deterministic_signals(transcript)

        # Batch 5 (claim ledger, DPR §15.3): claims were accumulated turn-by-
        # turn in the LIVE agent process (agent.py's
        # _extract_and_persist_claims_safely) and persisted to Postgres —
        # this is the one place they're read back, in the SEPARATE evaluator
        # process, per DPR §7.2's invariant that the live loop never does
        # evaluation-time judgment. Folded into deterministic_signals so the
        # existing prompt template picks it up as more context automatically,
        # rather than restructuring the prompt for one more field.
        claim_rows = await db.get_claims(session_id, conn=conn)
        claim_texts = [row["claim_text"] for row in claim_rows]
        deterministic_signals["claim_inconsistencies"] = await claim_ledger.check_internal_consistency(
            claim_texts, organization_id=organization_id, session_id=session_id,
        )

        prompt = build_evaluator_prompt(transcript, session.get("declared_stack"), deterministic_signals)

        parsed = None
        last_error = "no attempts made"
        for _ in range(MAX_ATTEMPTS):
            # timeout=120s, not complete()'s 15s default — this is a long
            # prompt (full transcript) run in a standalone async process, not
            # the live turn loop, so it can afford to wait; the 15s default
            # was tuned for cloud providers and is too tight for a local
            # Ollama model on a long prompt (see server/main.py's resume-
            # extraction fix for the same bug class found live this phase).
            result = await complete(
                "evaluator", prompt, max_tokens=1500, temperature=0.2, timeout=120.0,
                organization_id=organization_id, session_id=session_id,
            )
            try:
                candidate = json.loads(_strip_code_fence(result.text))
            except json.JSONDecodeError as e:
                last_error = f"invalid JSON: {e}"
                continue
            is_valid, error = validate_evaluation_response(candidate)
            if is_valid:
                parsed = candidate
                break
            last_error = error

        evaluation_id = str(uuid.uuid4())
        model_id = get_model_id("evaluator")

        if parsed is None:
            logger.warning("evaluation failed for session %s after %d attempts: %s", session_id, MAX_ATTEMPTS, last_error)
            await db.create_evaluation(evaluation_id, session_id, model_id, PROMPT_VERSION, None, "failed", conn=conn)
            return {"status": "failed", "error": last_error}

        core_composite = compute_core_composite(parsed["dimension_scores"])
        core_composite_100 = compute_core_composite_100(parsed["dimension_scores"])

        # DPR §16.4: computed from deterministic signals only, kept in a
        # separate column, never blended into core_composite above.
        submissions = await db.get_code_submissions(session_id, conn=conn)
        coding_score = compute_coding_score(submissions)

        await db.create_evaluation(
            evaluation_id, session_id, model_id, PROMPT_VERSION, core_composite, "complete",
            coding_score=coding_score, next_actions=parsed.get("next_actions", []),
            core_composite_100=core_composite_100, conn=conn,
        )
        for score in parsed["dimension_scores"]:
            await db.insert_dimension_score(
                evaluation_id,
                score["dimension"],
                score["level"],
                score.get("descriptor", ""),
                score["confidence"],
                score.get("evidence_spans", []),
                conn=conn,
            )

    return {
        "status": "complete",
        "core_composite_100": core_composite_100,
        "evaluation_id": evaluation_id,
        "core_composite": core_composite,
        "coding_score": coding_score,
        "dimension_scores": parsed["dimension_scores"],
        "next_actions": parsed.get("next_actions", []),
    }


async def _watch_loop(poll_interval_s: float = 10.0) -> None:
    """Discovering newly-completed sessions ACROSS every organization is
    inherently a cross-tenant, platform-level operation — a real worker
    process legitimately runs with elevated DB access for exactly this kind
    of job, the same way a Celery beat scheduler would. Uses the ADMIN pool
    deliberately (bypasses RLS on purpose here); evaluate_session() itself
    still opens its own properly org_scope()'d connection per session
    immediately afterward for everything else."""
    while True:
        admin_pool = await db.get_admin_pool()
        rows = await admin_pool.fetch(
            """
            SELECT s.id FROM interview_sessions s
            LEFT JOIN evaluations e ON e.session_id = s.id AND e.is_current
            WHERE s.status = 'completed' AND e.id IS NULL
            """
        )
        for row in rows:
            session_id = str(row["id"])
            logger.info("evaluating session %s", session_id)
            try:
                result = await evaluate_session(session_id)
                logger.info("session %s: %s", session_id, result.get("status"))
            except Exception:
                logger.warning("failed to evaluate session %s", session_id, exc_info=True)
        await asyncio.sleep(poll_interval_s)


def main() -> None:
    logging.basicConfig(level=logging.INFO)
    parser = argparse.ArgumentParser(description="Evaluate completed interview sessions")
    parser.add_argument("session_id", nargs="?", help="Evaluate this one session and exit")
    parser.add_argument(
        "--watch", action="store_true", help="Poll for newly-completed sessions and evaluate them as they appear"
    )
    args = parser.parse_args()

    if args.watch:
        asyncio.run(_watch_loop())
    elif args.session_id:
        result = asyncio.run(evaluate_session(args.session_id))
        print(json.dumps(result, indent=2, default=str))
    else:
        parser.print_help()


if __name__ == "__main__":
    main()
