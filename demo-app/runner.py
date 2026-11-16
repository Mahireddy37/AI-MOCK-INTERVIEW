"""Local code execution — a Judge0 stand-in for the demo.

Runs candidate code (and AI reference solutions) in a short-lived python/node
subprocess with a timeout. NOT sandboxed — fine for a trusted local demo; swap
for Judge0 when isolation is required (see README).
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import tempfile

_ANSI = re.compile(r"\x1b\[[0-9;]*m")


def _run(source: str, suffix: str, argv0: list[str], timeout: float = 8.0):
    tmp = None
    try:
        with tempfile.NamedTemporaryFile("w", suffix=suffix, delete=False, encoding="utf-8") as f:
            f.write(source)
            tmp = f.name
        p = subprocess.run(argv0 + [tmp], capture_output=True, text=True, timeout=timeout)
        return _ANSI.sub("", p.stdout or ""), _ANSI.sub("", p.stderr or ""), None
    except subprocess.TimeoutExpired:
        return "", "", "timeout"
    except FileNotFoundError:
        return "", "", "runtime_missing"
    except Exception as e:  # noqa: BLE001
        return "", "", str(e)
    finally:
        if tmp:
            try:
                os.unlink(tmp)
            except OSError:
                pass


def compute_expected(ref_python: str, fn: str, inputs: list) -> list | None:
    """Run an AI-provided reference solution to derive correct expected outputs.
    Returns None if it doesn't run cleanly — caller then rejects the problem."""
    harness = (
        ref_python
        + "\nimport json as __j\n"
        + f"__ins = __j.loads({json.dumps(json.dumps(inputs))})\n"
        + "__out = []\n"
        + "for __a in __ins:\n"
        + f"    __out.append({fn}(*__a))\n"
        + "print('EXPECTED', __j.dumps(__out))\n"
    )
    out, err, status = _run(harness, ".py", [sys.executable])
    if status:
        return None
    for line in out.splitlines():
        if line.startswith("EXPECTED"):
            try:
                return json.loads(line[len("EXPECTED"):].strip())
            except json.JSONDecodeError:
                return None
    return None


def _py_harness(code: str, fn: str, tests: list, unordered: bool) -> str:
    return (
        code
        + "\nimport json as __j, sys as __sys, traceback as __tb\n"
        + f"__tests = __j.loads({json.dumps(json.dumps(tests))})\n"
        + f"__unordered = {unordered}\n__passed = 0\n__err = None\n"
        + "for __t in __tests:\n"
        + f"    try:\n        __r = {fn}(*__t['args'])\n        __e = __t['expected']\n"
        + "        if __unordered and isinstance(__r,(list,tuple)) and isinstance(__e,(list,tuple)):\n"
        + "            __ok = sorted(__r)==sorted(__e)\n"
        + "        else:\n            __ok = __r==__e\n"
        + "        if __ok: __passed += 1\n"
        + "    except Exception:\n"
        + "        if __err is None: __err = __tb.format_exc()\n"
        + "if __err: __sys.stderr.write(__err)\n"       # surface the first runtime error
        + "print('RESULT', __passed, len(__tests))\n"
    )


def _js_harness(code: str, fn: str, tests: list, unordered: bool) -> str:
    return (
        code
        + "\nconst __tests = " + json.dumps(tests) + ";\n"
        + f"const __unordered = {str(unordered).lower()};\nlet __passed = 0; let __err = null;\n"
        + "for (const __t of __tests) {\n  try {\n"
        + f"    let __r = {fn}(...__t.args);\n    let __e = __t.expected;\n    let __ok;\n"
        + "    if (__unordered && Array.isArray(__r) && Array.isArray(__e)) {\n"
        + "      __ok = JSON.stringify([...__r].sort())===JSON.stringify([...__e].sort());\n"
        + "    } else { __ok = JSON.stringify(__r)===JSON.stringify(__e); }\n"
        + "    if (__ok) __passed++;\n  } catch(e) { if(!__err) __err = (e && e.stack) ? e.stack : String(e); }\n}\n"
        + "if (__err) console.error(__err);\n"
        + "console.log('RESULT ' + __passed + ' ' + __tests.length);\n"
    )


def run_candidate(language: str, code: str, fn: str, tests: list, unordered: bool = False) -> dict:
    if language == "python":
        source, suffix, argv = _py_harness(code, fn, tests, unordered), ".py", [sys.executable]
    elif language == "javascript":
        source, suffix, argv = _js_harness(code, fn, tests, unordered), ".js", ["node"]
    else:
        return {"passed": 0, "total": len(tests), "status": "Unsupported language", "stderr": ""}

    out, err, status = _run(source, suffix, argv)
    if status == "timeout":
        return {"passed": 0, "total": len(tests), "status": "Time Limit Exceeded", "stderr": "Exceeded 8s.", "stdout": ""}
    if status == "runtime_missing":
        return {"passed": 0, "total": len(tests), "status": "Runtime Unavailable",
                "stderr": f"No interpreter for {language}.", "stdout": ""}
    if status:
        return {"passed": 0, "total": len(tests), "status": "Error", "stderr": status, "stdout": ""}

    passed, total = 0, len(tests)
    for line in out.splitlines():
        if line.startswith("RESULT"):
            parts = line.split()
            if len(parts) >= 3:
                try:
                    passed, total = int(parts[1]), int(parts[2])
                except ValueError:
                    pass
    # hide the internal temp filename so errors read as if they're about the user's own code
    err = re.sub(r'File "[^"]*tmp[^"]*"', 'File "<your code>"', err or "")
    err = re.sub(r'[A-Za-z]:\\[^\s"]*tmp\w+\.(py|js)', '<your code>', err)
    ok = passed == total and total > 0
    return {"passed": passed, "total": total,
            "status": "Accepted" if ok else ("Wrong Answer" if not err.strip() else "Runtime Error"),
            "stdout": out[-2000:], "stderr": err[-2000:]}
