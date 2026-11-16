"""
Resume-grounded question-ladder generation — end-to-end buildout phase.

The product ask this closes: an "AI brain" that actually reads the
candidate's resume and prepares interview questions, simple->hardest,
instead of the interviewer improvising everything live. This is layered ON
TOP of the existing live Director/escalation machinery (agent/director.py,
InterviewState.record_answer_quality), not a replacement for it — the
Director still decides in real time whether to probe/advance/wrap/clarify,
it just now has resume-grounded, difficulty-tiered content to draw from
instead of improvising from nothing (agent/stage_machine.py's
build_default_stages() prefers this over the curated question_bank.py
content, which in turn beats plain improvisation — see that module's
updated docstring for the full priority order).

Deliberately a genuine 3-tier scale (easy/medium/hard), NOT the curated
question_bank.py table's medium/hard-only CHECK constraint — that constraint
was a deliberate 2026-09-24 product decision for the platform-wide CURATED
content (Java+Spring/MERN), not being reopened here. This is different
content: per-resume, LLM-generated, stored in its own `generated_question_sets`
JSONB table (schema.sql), so a 3-tier scale here doesn't touch that decision
at all.

Cached by resume content_hash (shared/db.py's create_generated_question_set/
get_generated_question_set) — a candidate re-interviewing against the SAME
resume reuses the same generated set rather than re-paying for the LLM call,
same convention resumes/resume_extractions already use. One row per resume,
not per mode (see schema.sql's table comment) — a single generation call
produces all three lists (`stack_fundamentals`, `scenario`,
`assignment_pool`) regardless of which mode's session first triggered it,
since discussion/coding/drill/assignment can all end up drawing from the
same resume's content.

Validated with a strict schema check (validate_question_set_response, same
(is_valid, error) tuple style as evaluator/evaluate_session.py's
validate_evaluation_response) and ONE corrective retry on failure — final
failure returns {} (never raises), so agent.py's entrypoint() falls back to
today's bank-or-improvise behavior exactly as if this module didn't exist.

Verified without a real LLM key (none available in this sandbox):
prompt-building and the validator are unit-tested directly against
synthetic responses covering every rejection case (missing top-level key,
wrong type, an out-of-set difficulty value, a missing required field per
question) and the accepting case, mirroring evaluate_session.py's own
10-scenario validation style. The full get_or_generate_question_set() flow
is tested with llm_client.complete mocked, confirming: cache hit skips the
LLM entirely, a malformed response on attempt 1 retries once and can still
succeed on attempt 2, and two failed attempts return {} rather than raising.
Not verified: real model output quality — whether a real free/cheap model
actually produces good interview questions for a given resume needs a live
key this sandbox doesn't have, same caveat as Director/Interviewer/Evaluator.
"""
import hashlib
import json
import logging

import db
import llm_client

logger = logging.getLogger("question_generator")

MAX_ATTEMPTS = 2
DIFFICULTIES = ("easy", "medium", "hard")
QUESTIONS_PER_LIST = 6  # per stack_fundamentals/scenario/assignment_pool list

QUESTION_GENERATION_PROMPT_TEMPLATE = """You are preparing technical interview questions for a candidate, grounded \
entirely in THEIR OWN resume below — never generic questions unrelated to their declared stack, skills, or projects.

Candidate's declared stack: {declared_stack}
Candidate's skills: {skills}
Candidate's projects: {projects}

Produce a JSON object (no markdown fences, no commentary) with EXACTLY these three keys, each a list of question \
objects:

{{
  "stack_fundamentals": [ {{"difficulty": "easy"|"medium"|"hard", "tags": ["string", ...], "prompt": "string", "reference_answer": "string"}}, ... ],
  "scenario": [ ... same shape ... ],
  "assignment_pool": [ ... same shape ... ]
}}

Requirements:
- Each list must have exactly {questions_per_list} questions, spanning ALL THREE difficulty tiers (roughly even split,
  easy questions first conceptually — this is a SIMPLE-TO-HARDEST ladder, not a random assortment).
- "stack_fundamentals" tests core concepts of the candidate's declared stack.
- "scenario" poses a realistic on-the-job scenario/design question relevant to their projects.
- "assignment_pool" is a broader mixed pool (fundamentals + scenario style combined) for an unsupervised written
  assignment — no live interviewer present, so make each question fully self-contained.
- "reference_answer" is what a strong candidate's answer should cover, used to judge the spoken answer against —
  never read aloud to the candidate.
- Ground every question in the candidate's ACTUAL declared stack/skills/projects above — do not invent unrelated
  technologies.
"""


def build_question_generation_prompt(resume: dict, mode: str) -> str:
    """Pure — no I/O, fully unit-testable with synthetic resume dicts."""
    projects = resume.get("projects") or []
    projects_text = "; ".join(
        f"{p.get('name', 'unnamed project')} ({', '.join(p.get('technologies') or [])}): {p.get('description', '')}"
        for p in projects
    ) or "none listed"
    return QUESTION_GENERATION_PROMPT_TEMPLATE.format(
        declared_stack=resume.get("declared_stack") or "unknown",
        skills=", ".join(resume.get("skills") or []) or "none listed",
        projects=projects_text,
        questions_per_list=QUESTIONS_PER_LIST,
    )


PROMPT_VERSION = hashlib.sha256(QUESTION_GENERATION_PROMPT_TEMPLATE.encode()).hexdigest()[:16]

REQUIRED_LISTS = ("stack_fundamentals", "scenario", "assignment_pool")
REQUIRED_QUESTION_FIELDS = ("difficulty", "prompt", "reference_answer")


def validate_question_set_response(parsed) -> tuple[bool, str]:
    """Pure: strict-schema validation, same (is_valid, error) contract as
    evaluate_session.py's validate_evaluation_response. Deliberately does
    NOT enforce QUESTIONS_PER_LIST's exact count (a model that returns 5
    good questions instead of 6 is still usable content — only the
    structural contract downstream code actually indexes into is a hard
    requirement) or that `tags` is present (cosmetic)."""
    if not isinstance(parsed, dict):
        return False, "response is not a JSON object"

    for key in REQUIRED_LISTS:
        if key not in parsed:
            return False, f"missing required key '{key}'"
        if not isinstance(parsed[key], list) or not parsed[key]:
            return False, f"'{key}' must be a non-empty list"
        for i, q in enumerate(parsed[key]):
            if not isinstance(q, dict):
                return False, f"'{key}[{i}]' is not an object"
            for field in REQUIRED_QUESTION_FIELDS:
                if field not in q:
                    return False, f"'{key}[{i}]' missing required field '{field}'"
            if q["difficulty"] not in DIFFICULTIES:
                return False, f"'{key}[{i}].difficulty' must be one of {DIFFICULTIES}, got {q['difficulty']!r}"
            if not isinstance(q["prompt"], str) or not q["prompt"].strip():
                return False, f"'{key}[{i}].prompt' must be a non-empty string"
            if not isinstance(q["reference_answer"], str) or not q["reference_answer"].strip():
                return False, f"'{key}[{i}].reference_answer' must be a non-empty string"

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


async def get_or_generate_question_set(
    resume: dict, mode: str, resume_content_hash: str, *, organization_id: str | None = None,
) -> dict:
    """Returns {} on any failure (cache miss AND generation fails validation
    twice, or the LLM call itself raises) — callers fall back to their own
    existing bank-or-improvise behavior, never raise. `resume_content_hash`
    is required (the caller — agent.py's entrypoint() — only calls this when
    one exists; the "Skip" no-resume path never reaches here at all)."""
    try:
        async with db.session_scope(organization_id) as conn:
            cached = await db.get_generated_question_set(resume_content_hash, conn)
            if cached is not None:
                questions = cached["questions"]
                if isinstance(questions, str):
                    questions = json.loads(questions)
                logger.info("Question set cache hit for resume_content_hash=%s — skipping generation LLM call", resume_content_hash[:12])
                return questions
    except Exception:
        logger.warning("Question set cache lookup failed — proceeding as if uncached", exc_info=True)

    prompt = build_question_generation_prompt(resume, mode)
    last_error = ""
    parsed = None
    for attempt in range(1, MAX_ATTEMPTS + 1):
        try:
            # timeout=120s, not complete()'s 15s default — this call happens
            # once per resume (never per-turn), so it can afford to wait for
            # a slower cloud model OR a local Ollama model (see
            # llm_client.py's own note on real measured local-inference
            # latency); 15s was observed to spuriously fail even a
            # perfectly-working local call.
            result = await llm_client.complete(
                "question_generator", prompt, max_tokens=2000, temperature=0.4, timeout=120.0, organization_id=organization_id,
            )
            candidate = json.loads(_strip_code_fence(result.text))
        except Exception as e:
            last_error = str(e)
            logger.warning("Question set generation attempt %d/%d failed: %s", attempt, MAX_ATTEMPTS, last_error)
            continue

        is_valid, error = validate_question_set_response(candidate)
        if is_valid:
            parsed = candidate
            break
        last_error = error
        logger.warning("Question set generation attempt %d/%d failed validation: %s", attempt, MAX_ATTEMPTS, error)

    if parsed is None:
        logger.warning("Question set generation failed after %d attempts (%s) — falling back to bank/improvised content", MAX_ATTEMPTS, last_error)
        return {}

    try:
        async with db.session_scope(organization_id) as conn:
            await db.create_generated_question_set(
                organization_id, resume_content_hash, mode, parsed, None, PROMPT_VERSION, conn,
            )
    except Exception:
        logger.warning("Failed to persist generated question set — continuing with in-memory result only", exc_info=True)

    return parsed
