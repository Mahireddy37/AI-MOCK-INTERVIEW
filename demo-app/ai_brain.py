"""The AI 'brain': resume understanding + question/coding-problem generation.

Runs on local Ollama (llama3.2:3b). Every generator has a deterministic
fallback so the flow never hangs. Coding problems are SELF-VERIFIED: the model
supplies a reference solution, and the server executes it to derive the correct
expected outputs — the model is never trusted to state expected answers itself.
"""
from __future__ import annotations

import asyncio
import json
import logging
import os

import httpx

import runner

logger = logging.getLogger("ai-brain")

OLLAMA_URL = os.environ.get("OLLAMA_BASE_URL", "http://localhost:11434")
OLLAMA_MODEL = os.environ.get("DEMO_LLM_MODEL", "gpt-oss:120b-cloud")

# Optional: use any OpenAI-compatible API instead of Ollama (OpenRouter, Groq, ...). Set all three:
#   LLM_BASE_URL=https://openrouter.ai/api/v1   LLM_API_KEY=...   LLM_MODEL=openai/gpt-oss-120b:free
# When LLM_BASE_URL is empty, Ollama is used exactly as before.
LLM_BASE_URL = os.environ.get("LLM_BASE_URL", "").strip().rstrip("/")
LLM_API_KEY = os.environ.get("LLM_API_KEY", "").strip()
if LLM_BASE_URL:
    OLLAMA_MODEL = os.environ.get("LLM_MODEL", "").strip() or OLLAMA_MODEL   # name shown in /api/health + logs

# The local model serves one request at a time. Serialize all calls, AND give
# interactive work (interview, answer scoring, report) priority over the background
# coding-bank generation: the background job (priority="low") waits while any
# interactive call is pending, then resumes — so it's never cancelled, just paused.
# Local Ollama serves one request at a time; a hosted API (LLM_BASE_URL) can run many in parallel.
# Override with LLM_CONCURRENCY. Watch your provider's rate limits.
_OLLAMA_SEM = asyncio.Semaphore(int(os.environ.get("LLM_CONCURRENCY", "8" if LLM_BASE_URL else "1")))
_interactive_count = 0
_no_interactive = asyncio.Event()
_no_interactive.set()


async def ollama_complete(prompt: str, *, system: str = "", timeout: float = 300.0,
                          temperature: float = 0.6, num_predict: int = 700,
                          priority: str = "high") -> str | None:
    global _interactive_count
    body = {"model": OLLAMA_MODEL, "prompt": prompt, "system": system, "stream": False,
            "options": {"temperature": temperature, "num_predict": num_predict}}
    if priority == "low":
        # yield to interactive work: wait until nothing interactive is pending
        while not _no_interactive.is_set():
            await _no_interactive.wait()
    else:
        _interactive_count += 1
        _no_interactive.clear()
    try:
        async with _OLLAMA_SEM:
            async with httpx.AsyncClient(timeout=timeout) as client:
                if LLM_BASE_URL:
                    messages = ([{"role": "system", "content": system}] if system else []) + [{"role": "user", "content": prompt}]
                    r = await client.post(
                        f"{LLM_BASE_URL}/chat/completions",
                        headers={"Authorization": f"Bearer {LLM_API_KEY}"},
                        # gpt-oss is a reasoning model: its hidden reasoning counts toward max_tokens, so leave headroom.
                        json={"model": OLLAMA_MODEL, "messages": messages, "temperature": temperature,
                              "max_tokens": num_predict + 2000},
                    )
                    r.raise_for_status()
                    return ((r.json()["choices"][0]["message"].get("content")) or "").strip()
                r = await client.post(f"{OLLAMA_URL}/api/generate", json=body)
                r.raise_for_status()
                return (r.json() or {}).get("response", "").strip()
    except Exception as e:  # noqa: BLE001
        logger.warning("LLM call failed (%s)", e)
        return None
    finally:
        if priority != "low":
            _interactive_count -= 1
            if _interactive_count <= 0:
                _interactive_count = 0
                _no_interactive.set()


async def warm_up() -> None:
    """Fire a tiny generation so the model is loaded before the first real
    request — avoids the cold-start timeout on the first resume upload."""
    if LLM_BASE_URL:
        return  # hosted API: nothing to load, and warm-up calls would waste rate limit
    await ollama_complete("Reply with 'ok'.", num_predict=1, timeout=180.0)


async def ollama_up() -> bool:
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            if LLM_BASE_URL:
                r = await client.get(f"{LLM_BASE_URL}/models", headers={"Authorization": f"Bearer {LLM_API_KEY}"})
                return r.status_code == 200
            return (await client.get(f"{OLLAMA_URL}/api/tags")).status_code == 200
    except Exception:
        return False


def _repair_json(s: str) -> str:
    """Close any strings/brackets the model left open (truncated output)."""
    depth, in_str, esc, out = [], False, False, []
    for ch in s:
        out.append(ch)
        if in_str:
            if esc: esc = False
            elif ch == "\\": esc = True
            elif ch == '"': in_str = False
            continue
        if ch == '"': in_str = True
        elif ch in "{[": depth.append(ch)
        elif ch in "}]":
            if depth: depth.pop()
    if in_str: out.append('"')
    for opener in reversed(depth):
        out.append("}" if opener == "{" else "]")
    return "".join(out)


def extract_json(raw: str):
    """Robust: ignores prose around the JSON and repairs truncated output.
    Uses raw_decode so trailing text after the value doesn't fail the parse."""
    if not raw:
        return None
    raw = raw.strip()
    if raw.startswith("```"):
        raw = raw.strip("`")
        if "\n" in raw:
            first, rest = raw.split("\n", 1)
            if first.strip().lower() in ("json", ""):
                raw = rest
    starts = [i for i in (raw.find("{"), raw.find("[")) if i != -1]
    if not starts:
        return None
    snippet = raw[min(starts):]
    dec = json.JSONDecoder()
    for candidate in (snippet, _repair_json(snippet)):
        try:
            obj, _ = dec.raw_decode(candidate)
            return obj
        except json.JSONDecodeError:
            continue
    return None


# --------------------------------------------------------------- resume
RESUME_SYS = "You extract structured data from resumes. Respond with ONLY a JSON object, no prose."
RESUME_PROMPT = """From the resume text below, return JSON exactly shaped like:
{{"candidate_name": string|null, "declared_stack": string, "skills": [string,...],
  "projects": [{{"name": string, "description": string, "technologies": [string,...]}}]}}
Keep skills to the 10 most important. Keep projects to at most 4.

Resume text:
---
{text}
---"""


async def extract_resume(text: str) -> dict:
    raw = await ollama_complete(RESUME_PROMPT.format(text=text[:9000]), system=RESUME_SYS,
                                temperature=0.2, num_predict=1200, timeout=120.0)
    parsed = extract_json(raw or "")
    if isinstance(parsed, dict) and parsed.get("skills") is not None:
        parsed.setdefault("candidate_name", None)
        parsed.setdefault("declared_stack", "")
        parsed.setdefault("projects", [])
        parsed["_source"] = "ollama"
        return parsed
    lowered = text.lower()
    known = ["python", "java", "javascript", "typescript", "react", "node", "django", "flask",
             "fastapi", "spring", "sql", "mongodb", "postgres", "aws", "docker", "kubernetes",
             "c++", "go", "rust", "html", "css", "redux", "express"]
    found = [k for k in known if k in lowered][:10]
    return {"candidate_name": None, "declared_stack": ", ".join(found[:3]) or "General software",
            "skills": found or ["Problem solving"], "projects": [], "_source": "fallback"}


# --------------------------------------------------------------- interview bank
Q_SYS = "You are a senior technical interviewer. Respond with ONLY a JSON array, no prose."
Q_PROMPT = """Generate {n} distinct spoken technical interview questions for this candidate,
grounded in their actual stack, skills, and projects. Cover a wide range of topics and
increasing depth. Assign each a difficulty level.
Return ONLY a JSON array of {n} objects, each: {{"question": string, "level": "easy"|"medium"|"hard"}}
Roughly 40% easy, 35% medium, 25% hard.

Candidate stack: {stack}
Skills: {skills}
Projects: {projects}"""

_FALLBACK_BANK = [
    ("Tell me about a project you're proud of and your specific role in it.", "easy"),
    ("What is your primary tech stack and why did you choose it?", "easy"),
    ("Explain the difference between synchronous and asynchronous code.", "easy"),
    ("What is the difference between an array and a hash map, and when do you use each?", "easy"),
    ("What happens, step by step, when a user submits a form in a web app?", "easy"),
    ("How does HTTP differ from HTTPS?", "easy"),
    ("What is a REST API and what makes an endpoint RESTful?", "easy"),
    ("Explain the difference between SQL and NoSQL databases.", "easy"),
    ("What is version control and how do you use branches?", "easy"),
    ("What is the difference between a process and a thread?", "medium"),
    ("How would you debug an API endpoint that is intermittently slow in production?", "medium"),
    ("How do you prevent SQL injection in an application?", "medium"),
    ("Explain how indexing speeds up database queries and its trade-offs.", "medium"),
    ("How does authentication differ from authorization? Give an example.", "medium"),
    ("What is the event loop and how does it handle concurrency?", "medium"),
    ("How would you design pagination for a large API result set?", "medium"),
    ("Explain the difference between optimistic and pessimistic locking.", "medium"),
    ("How do you handle errors and retries when calling an unreliable service?", "medium"),
    ("Describe how you'd design a rate limiter for a public API.", "hard"),
    ("How would you keep a database and a cache consistent on a write?", "hard"),
    ("How would you scale a service from 100 to 1,000,000 users?", "hard"),
    ("Explain the CAP theorem and its practical implications.", "hard"),
    ("How would you design a URL-shortener that handles billions of URLs?", "hard"),
    ("How do you ensure exactly-once processing in a distributed queue?", "hard"),
    ("Walk me through diagnosing a memory leak in a long-running server.", "hard"),
]


async def gen_interview_bank(resume: dict, n: int = 35) -> list[dict]:
    """Large grounded question bank (easy→hard) — sessions sample from this."""
    stack = resume.get("declared_stack") or "general software engineering"
    skills = ", ".join(resume.get("skills", [])[:12]) or "general"
    projects = "; ".join(f"{p.get('name','')}: {p.get('description','')}"
                         for p in resume.get("projects", [])[:5]) or "none provided"
    raw = await ollama_complete(
        Q_PROMPT.format(n=n, stack=stack, skills=skills, projects=projects),
        system=Q_SYS, temperature=0.8, num_predict=3400, timeout=300.0,
    )
    parsed = extract_json(raw or "")
    bank: list[dict] = []
    if isinstance(parsed, list):
        for item in parsed:
            if isinstance(item, dict) and item.get("question"):
                lvl = str(item.get("level", "medium")).lower()
                bank.append({"question": str(item["question"]).strip(),
                             "level": lvl if lvl in ("easy", "medium", "hard") else "medium"})
            elif isinstance(item, str) and item.strip():
                bank.append({"question": item.strip(), "level": "medium"})
    # de-dupe, keep grounded ones; top up from fallback if the model under-delivered
    seen, out = set(), []
    for q in bank:
        key = q["question"].lower()[:50]
        if key not in seen:
            seen.add(key); out.append(q)
    if len(out) < 12:
        for q, lvl in _FALLBACK_BANK:
            if q.lower()[:50] not in seen:
                out.append({"question": q, "level": lvl})
    return out[:n] if out else [{"question": q, "level": l} for q, l in _FALLBACK_BANK]


# --------------------------------------------------------------- coding problem
# The reference solution is asked for as a SEPARATE python code block, NOT inside the
# JSON — LLMs routinely emit unescaped newlines/quotes when putting code in a JSON
# string, which corrupts the whole object. Parsing them independently is reliable.
CODE_SYS = "You are a coding-interview author. Follow the exact output format requested."
CODE_PROMPT = """Create ONE self-contained {difficulty} coding problem for a candidate with:
Stack: {stack}
Skills: {skills}
Relate it to their skills where reasonable (strings, arrays, hashing, math, logic).
It must be solvable as a single pure function with deterministic output.
{avoid}
Respond in EXACTLY these two parts and nothing else.

PART 1 — a JSON object (no code inside it):
{{"title": string, "statement": string, "function_name": string (snake_case),
  "params": [the function's parameter names only], "tests_inputs": [...]}}
Rules for tests_inputs: it is a list of 6 test cases. EACH element is itself the list
of positional arguments for ONE call. If the function takes ONE parameter, each element
is a one-item list. Do NOT put the expected output here — only the inputs.

PART 2 — the reference solution as a Python code block that defines exactly function_name:
```python
def <function_name>(<params>):
    ...
```

EXAMPLE (for a function sum_list(nums) that returns the sum of a list):
PART 1
{{"title": "Sum a List", "statement": "Return the sum of the integers in nums.", "function_name": "sum_list", "params": ["nums"], "tests_inputs": [[[1,2,3]], [[]], [[5,-2,7]], [[10]], [[-1,-1]], [[0,0,0]]]}}
PART 2
```python
def sum_list(nums):
    return sum(nums)
```
(Note: [[1,2,3]] is ONE call — sum_list([1,2,3]) — because the single argument is the list [1,2,3].)"""


def _extract_code_block(raw: str) -> str | None:
    """Pull the Python reference solution out of a ```python ... ``` block (or the
    first `def ...` onward as a fallback)."""
    import re
    if not raw:
        return None
    m = re.search(r"```(?:python|py)?\s*\n(.*?)```", raw, re.DOTALL)
    if m and "def " in m.group(1):
        return m.group(1)
    idx = raw.find("def ")
    return raw[idx:] if idx != -1 else None

FALLBACK_CODING = {
    "id": "two_sum", "title": "Two Sum", "difficulty": "medium", "function_name": "two_sum",
    "params": ["nums", "target"], "unordered": True,
    "statement": ("Given a list of integers `nums` and an integer `target`, return the indices of the "
                  "two numbers that add up to `target`. Exactly one solution exists."),
    "starter": {"python": "def two_sum(nums, target):\n    # return a list of two indices\n    pass\n",
                "javascript": "function two_sum(nums, target) {\n  // return an array of two indices\n}\n"},
    "tests": [{"args": [[2, 7, 11, 15], 9], "expected": [0, 1]},
              {"args": [[3, 2, 4], 6], "expected": [1, 2]},
              {"args": [[3, 3], 6], "expected": [0, 1]},
              {"args": [[1, 5, 8, 3], 11], "expected": [2, 3]}],
}

# A few distinct curated problems used as fallbacks so an assignment (coding-only)
# never repeats the same problem when AI generation isn't ready yet.
FALLBACK_POOL = [
    FALLBACK_CODING,
    {"id": "valid_parentheses", "title": "Valid Parentheses", "difficulty": "medium",
     "function_name": "is_valid", "params": ["s"], "unordered": False,
     "statement": "Given a string s containing only the characters ()[]{}, return True if every opening "
                  "bracket is closed by the matching type in the correct order, else False.",
     "starter": {"python": "def is_valid(s):\n    # return True or False\n    pass\n",
                 "javascript": "function is_valid(s) {\n  // return true or false\n}\n"},
     "tests": [{"args": ["()"], "expected": True}, {"args": ["()[]{}"], "expected": True},
               {"args": ["(]"], "expected": False}, {"args": ["([)]"], "expected": False},
               {"args": ["{[]}"], "expected": True}]},
    {"id": "reverse_words", "title": "Reverse Words", "difficulty": "easy",
     "function_name": "reverse_words", "params": ["s"], "unordered": False,
     "statement": "Given a sentence, return its words in reverse order, separated by single spaces "
                  "with no leading or trailing spaces.",
     "starter": {"python": "def reverse_words(s):\n    # return the reversed sentence\n    pass\n",
                 "javascript": "function reverse_words(s) {\n  // return the reversed sentence\n}\n"},
     "tests": [{"args": ["hello world"], "expected": "world hello"},
               {"args": ["  a b  c "], "expected": "c b a"},
               {"args": ["one"], "expected": "one"}]},
    {"id": "fizzbuzz_count", "title": "Count Multiples", "difficulty": "easy",
     "function_name": "count_multiples", "params": ["n", "k"], "unordered": False,
     "statement": "Return how many integers from 1 to n (inclusive) are divisible by k.",
     "starter": {"python": "def count_multiples(n, k):\n    # return an integer\n    pass\n",
                 "javascript": "function count_multiples(n, k) {\n  // return a number\n}\n"},
     "tests": [{"args": [10, 2], "expected": 5}, {"args": [15, 3], "expected": 5},
               {"args": [7, 5], "expected": 1}, {"args": [100, 10], "expected": 10}]},
]


def _starter(fn: str, params: list[str]) -> dict:
    p = ", ".join(params) if params else "*args"
    return {"python": f"def {fn}({p}):\n    # write your solution\n    pass\n",
            "javascript": f"function {fn}({', '.join(params) if params else ''}) {{\n  // write your solution\n}}\n"}


async def gen_coding_problem(resume: dict, difficulty: str = "medium", avoid_titles: list | None = None,
                             priority: str = "high") -> dict:
    stack = resume.get("declared_stack") or "general programming"
    skills = ", ".join(resume.get("skills", [])[:10]) or "general programming"
    avoid = f"Do NOT create any of these problems (already used): {', '.join(avoid_titles)}." if avoid_titles else ""
    raw = await ollama_complete(CODE_PROMPT.format(stack=stack, skills=skills, difficulty=difficulty, avoid=avoid),
                                system=CODE_SYS, temperature=0.6, num_predict=1500, timeout=180.0, priority=priority)
    meta = extract_json(raw or "")          # clean JSON (no code inside it)
    ref = _extract_code_block(raw or "")    # reference solution parsed separately
    try:
        if isinstance(meta, dict) and ref:
            fn = meta.get("function_name")
            params = meta.get("params") or []
            inputs = meta.get("tests_inputs")
            if fn and isinstance(inputs, list) and len(inputs) >= 3:
                inputs = [i if isinstance(i, list) else [i] for i in inputs]
                expected = await asyncio.to_thread(runner.compute_expected, ref, fn, inputs)   # run the ref to derive correct answers
                if expected and len(expected) == len(inputs):
                    tests = [{"args": a, "expected": e} for a, e in zip(inputs, expected)]
                    return {
                        "id": f"gen_{abs(hash(str(meta.get('title', '')))) % 100000}",
                        "title": str(meta.get("title", "Coding Problem")),
                        "difficulty": difficulty,
                        "function_name": fn, "params": params, "unordered": False,
                        "statement": str(meta.get("statement", "")),
                        "starter": _starter(fn, params), "tests": tests, "_source": "ollama",
                    }
    except Exception as e:  # noqa: BLE001
        logger.warning("Coding problem generation failed (%s)", e)
    return None  # signal failure so callers can retry; fallback is applied by gen_coding_bank


# --------------------------------------------------------------- coding bank
async def gen_coding_bank(resume: dict, n: int = 8, max_seconds: float | None = None, priority: str = "high") -> list[dict]:
    """Generate up to n self-verified coding problems, spread across difficulty and
    grounded in the candidate's skills. Each is verified by executing its reference
    solution, so served tests are always correct. De-duped by title; always returns
    at least one (fallback). `max_seconds` time-boxes generation so it can't block a
    resume upload for many minutes on a slow model — it returns whatever it has."""
    import time
    difficulties = ["easy", "medium", "medium", "hard", "medium", "hard"]
    bank, seen = [], set()
    attempts = 0
    start = time.monotonic()
    while len(bank) < n and attempts < n + 8:
        if max_seconds is not None and (time.monotonic() - start) >= max_seconds:
            break
        diff = difficulties[len(bank) % len(difficulties)]
        attempts += 1
        p = await gen_coding_problem(resume, difficulty=diff, avoid_titles=[b["title"] for b in bank], priority=priority)
        if not p:
            continue
        key = p.get("title", "").lower()
        if key and key not in seen:
            seen.add(key)
            bank.append(p)
    if not bank:
        bank.append({**FALLBACK_CODING, "_source": "fallback"})
    return bank
