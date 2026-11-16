"""
Coding problem bank — DPR §16.1, PLAN.md §12. Extended this phase (2026-09-24
requirements review) beyond DPR §16.1's original "one problem per session"
scope: the coding stage now progresses MEDIUM -> HARD within a single
session's coding block, score-driven — the candidate starts on a medium
problem and, only if they solve it completely with meaningful time still
left in the block, gets a harder second problem. A candidate who doesn't
finish medium, or finishes with little time left, just stays there — this
is a deliberate product decision layered on top of DPR's original scope, not
a misreading of it; documented here and in agent.py's escalation wiring.

Deviation, still true and documented from before: DPR §16.1 lists Java/C/
C++/JavaScript/Python/SQL. This registry supports Python and JavaScript
only — the other four each need their own starter code + test harness (a
per-language authoring cost DPR itself treats as "a standing cost line,"
§15.1, applied here to code instead of interview questions).

build_test_harness()/parse_test_result() are pure string-building/parsing —
fully unit-testable without Judge0, and further verified by actually RUNNING
the generated harness locally with python/node against both correct and
incorrect candidate solutions for EVERY problem in this registry (see the
repo's test runs for this phase, deleted after passing per this repo's
convention).
"""
import json
import re

CODING_PROBLEMS = {
    "two_sum": {
        "id": "two_sum",
        "title": "Two Sum",
        "difficulty": "medium",
        "statement": (
            "Given a list of integers `nums` and an integer `target`, return the indices of the "
            "two numbers that add up to `target`. Assume exactly one valid answer exists, and you "
            "may not use the same element twice."
        ),
        "function_name": {"python": "two_sum", "javascript": "twoSum"},
        "arg_order": ["nums", "target"],
        "comparison": "unordered_list",  # index order doesn't matter, which two indices does
        "test_cases": [
            {"args": {"nums": [2, 7, 11, 15], "target": 9}, "expected": [0, 1]},
            {"args": {"nums": [3, 2, 4], "target": 6}, "expected": [1, 2]},
            {"args": {"nums": [3, 3], "target": 6}, "expected": [0, 1]},
            {"args": {"nums": [1, 5, 3, 8], "target": 11}, "expected": [2, 3]},
            {"args": {"nums": [-3, 4, 3, 90], "target": 0}, "expected": [0, 2]},
        ],
        "starter_code": {
            "python": "def two_sum(nums, target):\n    # write your solution here\n    pass\n",
            "javascript": "function twoSum(nums, target) {\n  // write your solution here\n}\n",
        },
    },
    "longest_substring": {
        "id": "longest_substring",
        "title": "Longest Substring Without Repeating Characters",
        "difficulty": "hard",
        "statement": (
            "Given a string `s`, return the length of the longest substring that contains no "
            "repeating characters."
        ),
        "function_name": {"python": "longest_substring", "javascript": "longestSubstring"},
        "arg_order": ["s"],
        "comparison": "exact",
        "test_cases": [
            {"args": {"s": "abcabcbb"}, "expected": 3},
            {"args": {"s": "bbbbb"}, "expected": 1},
            {"args": {"s": "pwwkew"}, "expected": 3},
            {"args": {"s": ""}, "expected": 0},
            {"args": {"s": "dvdf"}, "expected": 3},
        ],
        "starter_code": {
            "python": "def longest_substring(s):\n    # write your solution here\n    pass\n",
            "javascript": "function longestSubstring(s) {\n  // write your solution here\n}\n",
        },
    },
}

SUPPORTED_LANGUAGES = ("python", "javascript")

# DPR-scope-extending escalation heuristic (2026-09-24 requirements review).
# Fraction of the coding stage's own time budget that must still remain for
# an all-tests-passed medium submission to earn the harder problem — below
# this, a candidate wouldn't have a fair shot at it, so they just stay on
# medium for the rest of the block.
MIN_REMAINING_FRACTION_TO_ESCALATE = 0.3


def should_escalate_to_hard(tests_passed: int, tests_total: int, elapsed_seconds: float, budget_seconds: float) -> bool:
    """Pure. See module docstring for the product decision this implements."""
    if tests_total == 0 or tests_passed < tests_total:
        return False
    if budget_seconds <= 0:
        return False
    remaining_fraction = (budget_seconds - elapsed_seconds) / budget_seconds
    return remaining_fraction >= MIN_REMAINING_FRACTION_TO_ESCALATE


def build_test_harness(language: str, candidate_code: str, problem: dict) -> str:
    """Wraps the candidate's code with a test runner that prints
    RESULT:<passed>/<total> — parsed by parse_test_result() below. Generic
    across every problem in CODING_PROBLEMS: each problem supplies its own
    function_name/arg_order/comparison mode rather than this function
    hardcoding Two Sum's shape specifically (the previous, single-problem
    version of this file did exactly that)."""
    if language not in SUPPORTED_LANGUAGES:
        raise ValueError(f"unsupported language {language!r} — supported: {SUPPORTED_LANGUAGES}")

    fn = problem["function_name"][language]
    arg_order = problem["arg_order"]
    test_cases_json = json.dumps(problem["test_cases"])

    if language == "python":
        compare_expr = (
            "sorted(_result) == sorted(_tc['expected'])"
            if problem["comparison"] == "unordered_list"
            else "_result == _tc['expected']"
        )
        return f'''{candidate_code}

import json as _json
_test_cases = _json.loads({test_cases_json!r})
_passed = 0
for _tc in _test_cases:
    try:
        _result = {fn}(**_tc["args"])
        _ok = {compare_expr}
    except Exception:
        _ok = False
    if _ok:
        _passed += 1
print(f"RESULT:{{_passed}}/{{len(_test_cases)}}")
'''

    arg_list_js = ", ".join(f"_tc.args.{a}" for a in arg_order)
    compare_expr = (
        "JSON.stringify([..._result].sort((a,b)=>a-b)) === JSON.stringify([..._tc.expected].sort((a,b)=>a-b))"
        if problem["comparison"] == "unordered_list"
        else "JSON.stringify(_result) === JSON.stringify(_tc.expected)"
    )
    return f'''{candidate_code}

const _testCases = {test_cases_json};
let _passed = 0;
for (const _tc of _testCases) {{
  try {{
    const _result = {fn}({arg_list_js});
    const _ok = {compare_expr};
    if (_ok) _passed++;
  }} catch (e) {{}}
}}
console.log(`RESULT:${{_passed}}/${{_testCases.length}}`);
'''


_RESULT_RE = re.compile(r"RESULT:(\d+)/(\d+)")


def parse_test_result(stdout: str | None) -> tuple[int, int] | None:
    """Extracts (tests_passed, tests_total) from the harness's stdout line.
    Returns None if the pattern isn't found — e.g. the candidate's code
    crashed before the harness could print anything, or an infinite loop got
    killed by Judge0's time limit and stdout never arrived."""
    if not stdout:
        return None
    match = _RESULT_RE.search(stdout)
    if not match:
        return None
    return int(match.group(1)), int(match.group(2))
