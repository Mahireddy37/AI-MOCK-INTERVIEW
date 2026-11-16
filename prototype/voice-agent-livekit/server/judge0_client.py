"""
Judge0 execution client — DPR §16.1/§25.

Self-hosted Judge0 already queues submissions internally via its own
redis+workers (see infra/docker-compose.yml, infra/judge0.conf) — this
client uses Judge0's synchronous `wait=true` mode rather than building a
second queue layer on top of one that already exists.

Language IDs are Judge0's own stable public constants (documented at
https://judge0.com/ and via GET /languages on a running instance) — widely-
referenced values for Python 3 and Node.js, not guessed.

HTTP plumbing (request shape, `wait=true` synchronous response parsing)
confirmed correct against a real Judge0 instance (2026-09-23, via
`docker compose up` in ../infra — after fixing a real bug this run caught:
../infra/judge0.conf had REDIS_HOST=redis instead of the actual
docker-compose service name judge0-redis).

Actual code EXECUTION via that instance remains blocked, not by this client's
code but by a genuine Judge0/Docker Desktop-for-Windows platform limitation:
judge0/judge0:1.13.0's `isolate` sandbox requires cgroup v1; Docker Desktop's
WSL2 VM only ever mounts cgroup v2 for containers, and `privileged: true`
does not work around it. Confirmed against an exact-match upstream issue,
https://github.com/judge0/judge0/issues/583. Two fixes were tried and ruled
out: a newer image tag (none exists past 1.13.1, same era, same dependency)
and forcing WSL2 to cgroup v1 via `.wslconfig`'s kernelCommandLine (the
kernel parameter took effect but Docker Desktop's own non-systemd init
inside its VM ignores it). A Linux Docker host would not have this problem —
this is specific to Docker Desktop for Windows. See HANDOVER.md's "Live-infra
verification" section for the full diagnosis. The exact source code this
client sends to Judge0 was independently verified correct by actually
executing it locally with python/node (see coding_problems.py's test run) —
so the remaining gap is purely "does Judge0's own sandboxing work on this
host," not "is the submitted code correct."
"""
import os

import httpx

JUDGE0_URL = os.environ.get("JUDGE0_URL", "http://localhost:2358")

LANGUAGE_IDS = {
    "python": 71,       # Python (3.8.1)
    "javascript": 63,   # JavaScript (Node.js 12.14.0)
}


async def execute(language: str, source_code: str, stdin: str = "", timeout: float = 15.0) -> dict:
    """Submits source_code to Judge0 and waits synchronously for the result.
    Returns Judge0's own response dict (stdout, stderr, status, time, memory)."""
    if language not in LANGUAGE_IDS:
        raise ValueError(f"unsupported language {language!r} — supported: {sorted(LANGUAGE_IDS)}")

    async with httpx.AsyncClient(timeout=timeout) as client:
        resp = await client.post(
            f"{JUDGE0_URL}/submissions",
            params={"base64_encoded": "false", "wait": "true"},
            json={"language_id": LANGUAGE_IDS[language], "source_code": source_code, "stdin": stdin},
        )
    resp.raise_for_status()
    return resp.json()
