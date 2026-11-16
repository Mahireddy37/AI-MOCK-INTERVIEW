"""
Generated-content self-verification — end-to-end buildout phase (2026-09-25).
Formalized as a permanent regression test rather than a scratch run, same
"worth keeping" reasoning as the three existing files in this directory:
this guards against EXACTLY the bug class that actually bit this project
twice before (the hardcoded Two Sum fixture's wrong expected-answer, and a
SQL/Python argument-count mismatch in create_evaluation) — a superficially
plausible generated/hand-authored artifact that's actually wrong, caught
only by RUNNING it, not by reading it. This file exercises that same
discipline against shared/question_generator.py's and
server/coding_problem_generator.py's validators, plus a REAL local
subprocess execution of a correct and an incorrect coding-problem reference
solution.

Pure — no live infra, no API keys, no network calls (the local subprocess
calls run python3/node directly, same as coding_problems.py's own existing
verification approach). Run with:

    python tests/test_generated_content_verification.py
"""
import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "shared"))
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "server"))

import question_generator as qg  # noqa: E402
import coding_problem_generator as cpg  # noqa: E402


def test_question_set_validation() -> None:
    good_q = {"difficulty": "easy", "tags": ["x"], "prompt": "p", "reference_answer": "r"}
    good_set = {"stack_fundamentals": [good_q], "scenario": [good_q], "assignment_pool": [good_q]}

    ok, err = qg.validate_question_set_response(good_set)
    assert ok, f"a well-formed question set must validate: {err}"

    ok, err = qg.validate_question_set_response("not a dict")
    assert not ok and "not a JSON object" in err

    ok, err = qg.validate_question_set_response({"stack_fundamentals": [good_q], "scenario": [good_q]})
    assert not ok and "missing required key 'assignment_pool'" in err

    bad_difficulty = {**good_q, "difficulty": "impossible"}
    ok, err = qg.validate_question_set_response({**good_set, "stack_fundamentals": [bad_difficulty]})
    assert not ok and "difficulty" in err

    # boundary: every real difficulty tier individually accepted
    for tier in ("easy", "medium", "hard"):
        ok, err = qg.validate_question_set_response({**good_set, "stack_fundamentals": [{**good_q, "difficulty": tier}]})
        assert ok, f"tier {tier} should be accepted: {err}"

    print("PASS: question-set validation boundary cases")


def test_coding_problem_validation() -> None:
    good = {
        "title": "T", "statement": "S",
        "function_name": {"python": "f", "javascript": "f"},
        "arg_order": ["a"],
        "comparison": "exact",
        "test_cases": [{"args": {"a": 1}, "expected": 1}, {"args": {"a": 2}, "expected": 2}, {"args": {"a": 3}, "expected": 3}],
        "starter_code": {"python": "def f(a): pass", "javascript": "function f(a) {}"},
        "reference_solution": {"python": "def f(a): return a", "javascript": "function f(a) { return a; }"},
    }
    ok, err = cpg.validate_generated_problem(good)
    assert ok, f"a well-formed coding problem must validate: {err}"

    ok, err = cpg.validate_generated_problem({k: v for k, v in good.items() if k != "reference_solution"})
    assert not ok and "reference_solution" in err

    ok, err = cpg.validate_generated_problem({**good, "comparison": "fuzzy"})
    assert not ok and "comparison" in err

    ok, err = cpg.validate_generated_problem({**good, "test_cases": good["test_cases"][:2]})
    assert not ok and "at least 3" in err

    missing_arg_case = {**good, "test_cases": [{"args": {}, "expected": 1}] * 3}
    ok, err = cpg.validate_generated_problem(missing_arg_case)
    assert not ok and "missing declared arg" in err

    print("PASS: coding-problem validation boundary cases")


def test_coding_problem_reference_solution_execution() -> None:
    """The core guard this file exists for: a reference solution's own
    correctness is confirmed by ACTUALLY RUNNING it against its own test
    cases, in both supported languages, via a real local subprocess — the
    exact mechanism that caught the hardcoded Two Sum fixture's bug, applied
    here to LLM-generated content instead of hand-authored content."""
    correct_problem = {
        "id": "x", "difficulty": "medium",
        "function_name": {"python": "double_it", "javascript": "doubleIt"},
        "arg_order": ["n"],
        "comparison": "exact",
        "test_cases": [{"args": {"n": 1}, "expected": 2}, {"args": {"n": 0}, "expected": 0}, {"args": {"n": -3}, "expected": -6}],
        "reference_solution": {
            "python": "def double_it(n):\n    return n * 2\n",
            "javascript": "function doubleIt(n) {\n  return n * 2;\n}\n",
        },
    }
    ok, detail = asyncio.run(cpg.verify_problem_locally(correct_problem))
    assert ok, f"a genuinely correct reference solution must pass local verification: {detail}"

    wrong_problem = {**correct_problem, "reference_solution": {
        "python": "def double_it(n):\n    return n * 3\n",  # deliberately wrong
        "javascript": "function doubleIt(n) {\n  return n * 2;\n}\n",
    }}
    ok, detail = asyncio.run(cpg.verify_problem_locally(wrong_problem))
    assert not ok, "a reference solution that fails its OWN test cases must be rejected, not silently trusted"
    assert "python" in detail, f"the failure detail should name which language failed: {detail}"

    print("PASS: coding-problem reference-solution execution (correct accepted, wrong rejected)")


def test_get_problem_merge_prefers_generated() -> None:
    from coding_problems import CODING_PROBLEMS

    generated = {"id": "generated-x", "difficulty": "medium", "title": "Generated"}
    assert cpg.get_problem("medium", generated=generated) == generated, "a verified generated problem must be preferred over the static registry"

    static_fallback = cpg.get_problem("medium", generated=None)
    assert static_fallback["difficulty"] == "medium"
    assert static_fallback["id"] in CODING_PROBLEMS

    try:
        cpg.get_problem("nonexistent-difficulty", generated=None)
        assert False, "an unknown difficulty with no generated problem must raise, not silently return something wrong"
    except ValueError:
        pass

    print("PASS: get_problem() merge helper prefers generated over static registry")


if __name__ == "__main__":
    test_question_set_validation()
    test_coding_problem_validation()
    test_coding_problem_reference_solution_execution()
    test_get_problem_merge_prefers_generated()
    print("ALL GENERATED-CONTENT VERIFICATION CHECKS PASSED")
