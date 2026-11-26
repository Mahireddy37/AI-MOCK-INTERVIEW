"""Concurrent-user load test (no LLM needed).

Usage:  python loadtest.py [base_url] [users]
Each virtual user: signup -> login -> /api/me -> /api/sessions (x5), all at the same moment.
A separate probe pings /api/health the whole time to show whether the server stays responsive.
Run it against a THROWAWAY database (PGDATABASE=loadtest_db), not your real one.
"""
import asyncio
import statistics
import sys
import time
import uuid

import httpx

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8765"
USERS = int(sys.argv[2]) if len(sys.argv) > 2 else 40
RUN = uuid.uuid4().hex[:6]
lat: dict[str, list[float]] = {}
errors: list[str] = []


async def timed(client, name, method, url, **kw):
    t = time.perf_counter()
    try:
        r = await client.request(method, BASE + url, **kw)
        lat.setdefault(name, []).append(time.perf_counter() - t)
        if r.status_code >= 400:
            errors.append(f"{name} -> {r.status_code}")
        return r
    except Exception as e:  # noqa: BLE001
        errors.append(f"{name} -> {type(e).__name__}")


async def user(i: int, start: asyncio.Event):
    async with httpx.AsyncClient(timeout=60) as c:
        await start.wait()
        name, pw = f"lt{RUN}_{i}", "pass1234"
        r = await timed(c, "signup", "POST", "/api/signup", json={"username": name, "password": pw, "full_name": f"LT {i}"})
        r = await timed(c, "login", "POST", "/api/login", json={"username": name, "password": pw})
        if not r or r.status_code != 200:
            return
        h = {"Authorization": f"Bearer {r.json()['token']}"}
        for _ in range(5):
            await timed(c, "me", "GET", "/api/me", headers=h)
            await timed(c, "sessions", "GET", "/api/sessions", headers=h)


async def probe(stop: asyncio.Event):
    async with httpx.AsyncClient(timeout=60) as c:
        while not stop.is_set():
            await timed(c, "health_probe", "GET", "/api/config")
            await asyncio.sleep(0.05)


async def main():
    start, stop = asyncio.Event(), asyncio.Event()
    users = [asyncio.create_task(user(i, start)) for i in range(USERS)]
    pr = asyncio.create_task(probe(stop))
    await asyncio.sleep(0.5)
    t0 = time.perf_counter()
    start.set()
    await asyncio.gather(*users)
    wall = time.perf_counter() - t0
    stop.set()
    await pr
    print(f"\n{USERS} simultaneous users finished in {wall:.2f}s, errors: {len(errors)}")
    print(f"{'endpoint':<14}{'n':>5}{'median':>9}{'p95':>9}{'max':>9}  (seconds)")
    for k, v in lat.items():
        v.sort()
        p95 = v[min(len(v) - 1, int(len(v) * 0.95))]
        print(f"{k:<14}{len(v):>5}{statistics.median(v):>9.3f}{p95:>9.3f}{v[-1]:>9.3f}")
    if errors:
        print("errors:", sorted(set(errors))[:10])


asyncio.run(main())
