# Permanent regression tests

Batch 10 of the 2026-09-24 DPR gap-closure plan, extended in the end-to-end buildout phase
(2026-09-25). This repo's day-to-day convention (see `HANDOVER.md`'s working conventions) is
scratch `_test_*.py`/`_harness_*.py` scripts, run once against real infra and then deleted — most
verification in this project happens that way, and still does. The files here are the exceptions:
checks worth keeping as permanent regression tests rather than one-off scratch runs, because they
guard against exactly the kind of bug this project has actually hit before (real RLS bypasses,
roster duplication, a silently-swallowed datetime type mismatch).

Not pytest — this codebase has never used a test framework anywhere, and introducing one for five
files isn't worth the new dependency. Each file is a standalone script with `assert` + prints, same
shape as every other test run in this project; run it directly:

```bash
python tests/test_tenancy_isolation.py
python tests/test_roster_idempotency.py
python tests/test_prompt_injection_wrapping.py
python tests/test_generated_content_verification.py
python tests/test_session_scoped_proctoring.py
```

| File | Needs live infra? | What it guards against |
|---|---|---|
| `test_tenancy_isolation.py` | Yes (Postgres) | The exact two RLS bugs Batch 1 found by actually running this: a superuser DB role silently bypassing RLS, and a cross-tenant read/write succeeding when it should be denied. DPR §29's Phase 1 exit criterion. |
| `test_roster_idempotency.py` | Yes (Postgres) | DPR §8.3: re-uploading the same roster CSV must never create duplicate candidate rows. |
| `test_prompt_injection_wrapping.py` | No (pure) | DPR §25: an embedded fake instruction in resume text or submitted code stays structurally CONTAINED inside its `<candidate_*_data>` delimiter, with the guard sentence preceding it — for both untrusted-data channels this prototype has. |
| `test_generated_content_verification.py` | No (pure, but shells out to a real local `python3`/`node`) | `shared/question_generator.py`'s and `server/coding_problem_generator.py`'s validators, plus the core self-verification guard: a generated coding problem's reference solution is only ever trusted after ACTUALLY RUNNING it against its own test cases — a correct one is accepted, a deliberately wrong one is rejected. |
| `test_session_scoped_proctoring.py` | Yes (Postgres) | Cross-tenant AND cross-SESSION isolation for the new `proctoring_events` table (replacing the old global in-memory event list). Also caught, and now guards against regressing, a real bug this test found the first time it ran live: `client_timestamp` arriving as a JSON string from the browser was silently failing to insert (asyncpg rejects a raw string for a TIMESTAMPTZ column) — main.py's own "never crash the interview" try/except was swallowing the error, so NO proctoring event was ever actually being persisted until this was fixed (see `server/main.py`'s `ProctoringEvent.client_timestamp` field, now typed `datetime` so Pydantic parses it at the API boundary). |

**Not covered here, and not fabricated:**
- Whether a real LLM actually OBEYS the guard sentence — there is no live LLM key in this sandbox
  to test that against (see `HANDOVER.md`'s "Sandbox limitations"). The wrapping test above confirms
  the mechanism is structurally sound, not that GPT/Claude/Llama behavior is guaranteed.
- A live STT word-error-rate test — no real audio pipeline exists in this sandbox to run one against.
- Every other pure function in this codebase (stage transitions, escalation, coding harness
  generation, evaluator response validation, etc.) already has its own scratch test coverage,
  described per-module in this repo's `README.md` — those aren't duplicated here.

Run these against a live stack the same way the rest of this repo's live-infra checks do:
`docker compose up -d` in `infra/` first (see the top-level `HANDOVER.md`'s "How to run it").
Not wired into any CI — this prototype has no CI configured at all yet.
