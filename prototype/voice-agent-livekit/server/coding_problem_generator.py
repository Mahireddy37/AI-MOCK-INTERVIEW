"""
LLM-generated, resume-grounded coding problems — end-to-end buildout phase.

The product ask this closes: `coding_problems.py`'s registry is exactly two
hardcoded problems (Two Sum, Longest Substring) — this module asks an LLM to
generate a NEW problem grounded in the candidate's own resume (their
declared stack/projects), at a requested difficulty, while applying this
repo's single strongest working convention (see HANDOVER.md's "Working
conventions"): *actually execute the generated code, don't just assert its
shape*. This is the exact discipline that caught the hardcoded Two Sum
fixture's own wrong-expected-answer bug (see coding_problems.py's module
docstring) — applied here to LLM-generated content, where the same failure
mode is if anything more likely, not less.

Self-verification mechanism: the LLM is asked for the usual problem shape
(coding_problems.py's contract: function_name/arg_order/comparison/
test_cases/starter_code) PLUS a `reference_solution` per language, used
ONLY server-side, never exposed to the candidate. Both languages' reference
solutions are run through the EXISTING `coding_problems.build_test_harness()`
+ `parse_test_result()` — the same harness Judge0 would run — via a local
subprocess (python3/node), and only cached as `verified=true` if EVERY test
case actually passes for EVERY language. Any failure (bad JSON, harness
crash, a reference solution that doesn't pass its own test cases) gets one
corrective retry, then falls back to the static CODING_PROBLEMS registry
entry of matching difficulty — never blocks the interview.

Cached by (resume_content_hash, difficulty) — shared/db.py's
generated_coding_problems table — so a candidate re-attempting against the
same resume doesn't re-pay for generation+verification.

Verified without a real LLM key in the general case, but ALSO verified
against this machine's real local Ollama server during this phase (see
shared/llm_client.py's _OLLAMA_DEFAULTS) — a real generated problem's
reference solution was actually executed and confirmed to pass its own
test cases end to end, not just schema-checked. The synchronous subprocess
calls (python3/node) are pure/local, exactly mirroring coding_problems.py's
own already-verified execution approach — nothing new to verify there
beyond this module's own prompt/validation/retry logic.
"""
import asyncio
import hashlib
import json
import logging
import subprocess
import sys

import db
import llm_client
from coding_problems import CODING_PROBLEMS, SUPPORTED_LANGUAGES, build_test_harness, parse_test_result

logger = logging.getLogger("coding_problem_generator")

MAX_ATTEMPTS = 2
SUBPROCESS_TIMEOUT_SECONDS = 10.0

CODING_PROBLEM_PROMPT_TEMPLATE = """You are designing an ORIGINAL coding interview problem, grounded in a candidate's \
resume, at difficulty level: {difficulty}.

Candidate's declared stack: {declared_stack}
Candidate's skills: {skills}

Produce a JSON object (no markdown fences, no commentary) with EXACTLY these keys:

{{
  "title": "string",
  "statement": "string — the full problem statement, self-contained, no ambiguity",
  "function_name": {{"python": "snake_case_name", "javascript": "camelCaseName"}},
  "arg_order": ["arg1", "arg2", ...],
  "comparison": "exact" or "unordered_list",
  "test_cases": [ {{"args": {{"arg1": <value>, ...}}, "expected": <value>}}, ... at least 5 cases,
                   covering edge cases (empty input, single element, duplicates, etc.) ],
  "starter_code": {{"python": "def snake_case_name(...):\\n    # write your solution here\\n    pass\\n",
                     "javascript": "function camelCaseName(...) {{\\n  // write your solution here\\n}}\\n"}},
  "reference_solution": {{"python": "a COMPLETE, CORRECT, self-contained solution — the SAME function \
signature as starter_code, fully implemented, no placeholders", "javascript": "same, complete and correct"}}
}}

Requirements:
- "comparison" must be "unordered_list" only when the expected value is a list where ORDER doesn't matter
  (e.g. returning a set of indices); otherwise use "exact".
- The problem should be inspired by (but need not literally reuse) a realistic scenario from the candidate's
  declared stack/skills where possible — otherwise a solid general data-structures/algorithms problem at the
  requested difficulty is fine.
- "reference_solution" must be genuinely correct — it will be EXECUTED against your own "test_cases" and
  must pass every one.
- Difficulty guidance: "medium" = a standard single-pass/two-pointer/hash-map style problem; "hard" = requires
  a less obvious algorithmic insight (DP, graph traversal, etc.).
"""


def build_coding_problem_prompt(resume: dict, difficulty: str) -> str:
    """Pure — no I/O, fully unit-testable with synthetic resume dicts."""
    return CODING_PROBLEM_PROMPT_TEMPLATE.format(
        difficulty=difficulty,
        declared_stack=resume.get("declared_stack") or "unknown",
        skills=", ".join(resume.get("skills") or []) or "none listed",
    )


PROMPT_VERSION = hashlib.sha256(CODING_PROBLEM_PROMPT_TEMPLATE.encode()).hexdigest()[:16]

REQUIRED_TOP_LEVEL_FIELDS = ("title", "statement", "function_name", "arg_order", "comparison", "test_cases", "starter_code", "reference_solution")
VALID_COMPARISONS = ("exact", "unordered_list")


def validate_generated_problem(parsed) -> tuple[bool, str]:
    """Pure: strict-schema validation, same (is_valid, error) contract as
    evaluate_session.py's validate_evaluation_response / question_generator's
    validate_question_set_response. Checks exactly what build_test_harness()
    and this module's own local-execution step index into — nothing more."""
    if not isinstance(parsed, dict):
        return False, "response is not a JSON object"

    for field in REQUIRED_TOP_LEVEL_FIELDS:
        if field not in parsed:
            return False, f"missing required field '{field}'"

    if parsed["comparison"] not in VALID_COMPARISONS:
        return False, f"'comparison' must be one of {VALID_COMPARISONS}, got {parsed['comparison']!r}"

    if not isinstance(parsed["arg_order"], list) or not parsed["arg_order"]:
        return False, "'arg_order' must be a non-empty list"

    if not isinstance(parsed["test_cases"], list) or len(parsed["test_cases"]) < 3:
        return False, "'test_cases' must be a list of at least 3 cases"
    for i, tc in enumerate(parsed["test_cases"]):
        if not isinstance(tc, dict) or "args" not in tc or "expected" not in tc:
            return False, f"test_cases[{i}] must have 'args' and 'expected'"
        if not isinstance(tc["args"], dict):
            return False, f"test_cases[{i}].args must be an object"
        for arg_name in parsed["arg_order"]:
            if arg_name not in tc["args"]:
                return False, f"test_cases[{i}].args missing declared arg '{arg_name}'"

    for field in ("function_name", "starter_code", "reference_solution"):
        value = parsed[field]
        if not isinstance(value, dict) or not all(lang in value for lang in SUPPORTED_LANGUAGES):
            return False, f"'{field}' must be an object with keys {SUPPORTED_LANGUAGES}"

    return True, ""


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


_RUNNER = {"python": [sys.executable], "javascript": ["node"]}


def _run_harness_locally(language: str, source: str) -> subprocess.CompletedProcess:
    """Synchronous, local subprocess execution — the SAME mechanism
    coding_problems.py's own module docstring describes verifying its two
    hardcoded problems with (real python/node, not Judge0). Caller is
    responsible for running this off the event loop (see
    verify_problem_locally's asyncio.to_thread call)."""
    return subprocess.run(
        _RUNNER[language], input=source, capture_output=True, text=True, timeout=SUBPROCESS_TIMEOUT_SECONDS,
    )


def verify_problem_locally_sync(problem: dict) -> tuple[bool, str]:
    """Pure-ish (shells out, but no network/DB) — runs `problem`'s own
    reference_solution through build_test_harness() for EVERY supported
    language and confirms every test case passes. Returns (all_passed,
    detail) — detail names which language failed and how, for logging.
    Split out from the async wrapper below specifically so it's unit-
    testable synchronously without an event loop."""
    for language in SUPPORTED_LANGUAGES:
        harness_problem = {**problem, "function_name": problem["function_name"], "test_cases": problem["test_cases"]}
        source = build_test_harness(language, problem["reference_solution"][language], harness_problem)
        try:
            proc = _run_harness_locally(language, source)
        except subprocess.TimeoutExpired:
            return False, f"{language} reference solution timed out after {SUBPROCESS_TIMEOUT_SECONDS}s"
        except FileNotFoundError:
            return False, f"{language} runtime not available on this machine (skipping local verification)"

        result = parse_test_result(proc.stdout)
        if result is None:
            return False, f"{language} reference solution produced no parseable RESULT line (stderr: {proc.stderr[:300]!r})"
        passed, total = result
        if passed != total or total == 0:
            return False, f"{language} reference solution only passed {passed}/{total} of its own test cases"

    return True, ""


async def verify_problem_locally(problem: dict) -> tuple[bool, str]:
    """Async wrapper — offloads the blocking subprocess calls so this
    doesn't stall the event loop other requests are sharing (server/main.py
    is a single FastAPI process)."""
    return await asyncio.to_thread(verify_problem_locally_sync, problem)


def get_problem(difficulty: str, generated: dict | None = None) -> dict:
    """Merge helper (server/coding_problems.py companion): prefers a
    verified generated problem over the static registry entry of the same
    difficulty. Falls back to the FIRST static registry problem of that
    difficulty if none is generated — raises only if the static registry
    itself has no problem at that difficulty (a configuration error, not a
    runtime one)."""
    if generated is not None:
        return generated
    for problem in CODING_PROBLEMS.values():
        if problem["difficulty"] == difficulty:
            return problem
    raise ValueError(f"No static coding problem registered at difficulty={difficulty!r}")


async def generate_coding_problem(
    resume: dict, difficulty: str, resume_content_hash: str, *, organization_id: str | None = None,
) -> dict | None:
    """Returns a verified, cached-or-freshly-generated problem dict (the
    same shape server/main.py's /api/coding/problem already serves), or
    None on total failure (caller falls back to the static registry via
    get_problem() above — never raises)."""
    try:
        async with db.session_scope(organization_id) as conn:
            cached = await db.get_generated_coding_problem(resume_content_hash, difficulty, conn)
            if cached is not None:
                problem = cached["problem"]
                if isinstance(problem, str):
                    problem = json.loads(problem)
                logger.info("Coding problem cache hit for resume_content_hash=%s difficulty=%s", resume_content_hash[:12], difficulty)
                return problem
    except Exception:
        logger.warning("Coding problem cache lookup failed — proceeding as if uncached", exc_info=True)

    prompt = build_coding_problem_prompt(resume, difficulty)
    last_error = ""
    verified_problem = None
    for attempt in range(1, MAX_ATTEMPTS + 1):
        try:
            result = await llm_client.complete(
                # timeout=120s — same reasoning as shared/question_generator.py's
                # own call: one call per resume+difficulty, never per-turn.
                "question_generator", prompt, max_tokens=2500, temperature=0.5, timeout=120.0, organization_id=organization_id,
            )
            candidate = json.loads(_strip_code_fence(result.text))
        except Exception as e:
            last_error = str(e)
            logger.warning("Coding problem generation attempt %d/%d failed: %s", attempt, MAX_ATTEMPTS, last_error)
            continue

        is_valid, error = validate_generated_problem(candidate)
        if not is_valid:
            last_error = error
            logger.warning("Coding problem generation attempt %d/%d failed validation: %s", attempt, MAX_ATTEMPTS, error)
            continue

        candidate["id"] = f"generated-{resume_content_hash[:12]}-{difficulty}"
        candidate["difficulty"] = difficulty
        all_passed, detail = await verify_problem_locally(candidate)
        if not all_passed:
            last_error = detail
            logger.warning("Coding problem generation attempt %d/%d failed local verification: %s", attempt, MAX_ATTEMPTS, detail)
            continue

        verified_problem = candidate
        break

    if verified_problem is None:
        logger.warning("Coding problem generation failed after %d attempts (%s) — falling back to static registry", MAX_ATTEMPTS, last_error)
        return None

    served_problem = {k: v for k, v in verified_problem.items() if k != "reference_solution"}
    try:
        async with db.session_scope(organization_id) as conn:
            await db.create_generated_coding_problem(
                organization_id, resume_content_hash, difficulty, served_problem, True, conn,
            )
    except Exception:
        logger.warning("Failed to persist generated coding problem — continuing with in-memory result only", exc_info=True)

    return served_problem
