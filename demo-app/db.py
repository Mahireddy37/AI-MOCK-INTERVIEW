"""Postgres persistence for the demo (asyncpg).

Keyed by user_id so one user's data never mixes with another's:
- users     : accounts
- resumes   : one row per upload + the AI-generated QUESTION BANKS for that
              resume — a large interview-question bank (easy→hard) and a
              coding-problem bank (each self-verified). Sessions sample from these.
- sessions  : one row per attempt — the sampled plan, transcript, coding
              results, proctoring observations, report, score.

DB + tables are created/upgraded automatically on startup.
"""
from __future__ import annotations

import json
import os

import asyncpg

PG_HOST = os.environ.get("PGHOST", "localhost")
PG_PORT = int(os.environ.get("PGPORT", "5432"))
PG_USER = os.environ.get("PGUSER", "postgres")
PG_PASSWORD = os.environ.get("PGPASSWORD", "")   # set PGPASSWORD (env or demo-app/.env); never hard-code
PG_DB = os.environ.get("PGDATABASE", "mock_interview_demo")

_pool: asyncpg.Pool | None = None


async def _ensure_database() -> None:
    conn = await asyncpg.connect(user=PG_USER, password=PG_PASSWORD, host=PG_HOST, port=PG_PORT, database="postgres")
    try:
        if not await conn.fetchval("SELECT 1 FROM pg_database WHERE datname=$1", PG_DB):
            await conn.execute(f'CREATE DATABASE "{PG_DB}"')
    finally:
        await conn.close()


SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  full_name TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE IF NOT EXISTS resumes (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  filename TEXT,
  extraction JSONB NOT NULL,
  q_bank_interview JSONB,
  q_bank_coding JSONB,
  coding_ready BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sessions (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  resume_id INT REFERENCES resumes(id) ON DELETE SET NULL,
  mode TEXT NOT NULL,
  coding BOOLEAN DEFAULT FALSE,
  status TEXT DEFAULT 'in_progress',
  score INT,
  plan JSONB,
  transcript JSONB,
  coding_result JSONB,
  proctoring JSONB,
  report JSONB,
  started_at TIMESTAMPTZ DEFAULT now(),
  completed_at TIMESTAMPTZ
);
-- upgrades for DBs created by an earlier version
ALTER TABLE resumes  ADD COLUMN IF NOT EXISTS q_bank_interview JSONB;
ALTER TABLE resumes  ADD COLUMN IF NOT EXISTS q_bank_coding JSONB;
ALTER TABLE resumes  ADD COLUMN IF NOT EXISTS coding_ready BOOLEAN DEFAULT FALSE;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS plan JSONB;
"""


async def init() -> None:
    global _pool
    await _ensure_database()
    _pool = await asyncpg.create_pool(user=PG_USER, password=PG_PASSWORD, host=PG_HOST, port=PG_PORT,
                                      database=PG_DB, min_size=1, max_size=8)
    async with _pool.acquire() as conn:
        await conn.execute(SCHEMA)


def _j(v):
    return json.dumps(v) if v is not None else None


def _parse(d: dict, keys):
    for k in keys:
        if isinstance(d.get(k), str):
            try:
                d[k] = json.loads(d[k])
            except Exception:
                pass
    return d


# ---- users ----
async def create_user(username, password_hash, full_name):
    async with _pool.acquire() as conn:
        row = await conn.fetchrow(
            "INSERT INTO users(username,password_hash,full_name) VALUES($1,$2,$3) RETURNING id,username,full_name",
            username, password_hash, full_name)
    return dict(row)


async def get_user_by_username(username):
    async with _pool.acquire() as conn:
        row = await conn.fetchrow("SELECT * FROM users WHERE username=$1", username)
    return dict(row) if row else None


async def get_user(user_id):
    async with _pool.acquire() as conn:
        row = await conn.fetchrow("SELECT id,username,full_name FROM users WHERE id=$1", user_id)
    return dict(row) if row else None


# ---- resumes ----
async def create_resume(user_id, filename, extraction, q_bank_interview, q_bank_coding, coding_ready):
    async with _pool.acquire() as conn:
        return await conn.fetchval(
            """INSERT INTO resumes(user_id,filename,extraction,q_bank_interview,q_bank_coding,coding_ready)
               VALUES($1,$2,$3,$4,$5,$6) RETURNING id""",
            user_id, filename, _j(extraction), _j(q_bank_interview), _j(q_bank_coding), coding_ready)


async def update_coding_bank(resume_id, q_bank_coding):
    async with _pool.acquire() as conn:
        await conn.execute("UPDATE resumes SET q_bank_coding=$1, coding_ready=TRUE WHERE id=$2",
                           _j(q_bank_coding), resume_id)


async def update_interview_bank(resume_id, q_bank_interview):
    async with _pool.acquire() as conn:
        await conn.execute("UPDATE resumes SET q_bank_interview=$1 WHERE id=$2",
                           _j(q_bank_interview), resume_id)


async def get_latest_resume(user_id):
    async with _pool.acquire() as conn:
        row = await conn.fetchrow("SELECT * FROM resumes WHERE user_id=$1 ORDER BY created_at DESC LIMIT 1", user_id)
    return _parse(dict(row), ("extraction", "q_bank_interview", "q_bank_coding")) if row else None


async def get_resume(resume_id):
    async with _pool.acquire() as conn:
        row = await conn.fetchrow("SELECT * FROM resumes WHERE id=$1", resume_id)
    return _parse(dict(row), ("extraction", "q_bank_interview", "q_bank_coding")) if row else None


# ---- sessions ----
async def create_session(user_id, resume_id, mode, coding, plan):
    async with _pool.acquire() as conn:
        return await conn.fetchval(
            "INSERT INTO sessions(user_id,resume_id,mode,coding,plan) VALUES($1,$2,$3,$4,$5) RETURNING id",
            user_id, resume_id, mode, coding, _j(plan))


async def complete_session(session_id, user_id, score, transcript, coding_result, proctoring, report):
    async with _pool.acquire() as conn:
        await conn.execute(
            """UPDATE sessions SET status='completed',score=$1,transcript=$2,coding_result=$3,
               proctoring=$4,report=$5,completed_at=now() WHERE id=$6 AND user_id=$7""",
            score, _j(transcript), _j(coding_result), _j(proctoring), _j(report), session_id, user_id)


async def update_session_plan(session_id, user_id, plan):
    async with _pool.acquire() as conn:
        await conn.execute("UPDATE sessions SET plan=$1 WHERE id=$2 AND user_id=$3", _j(plan), session_id, user_id)


async def get_session_for_user(session_id, user_id):
    async with _pool.acquire() as conn:
        row = await conn.fetchrow("SELECT * FROM sessions WHERE id=$1 AND user_id=$2", session_id, user_id)
    return _parse(dict(row), ("plan", "transcript", "coding_result", "proctoring", "report")) if row else None


async def delete_session(session_id, user_id):
    """Delete one of the user's own attempts. Returns True if a row was removed."""
    async with _pool.acquire() as conn:
        res = await conn.execute("DELETE FROM sessions WHERE id=$1 AND user_id=$2", session_id, user_id)
    return res.endswith(" 1")


async def list_sessions(user_id):
    async with _pool.acquire() as conn:
        rows = await conn.fetch(
            """SELECT id,mode,coding,status,score,started_at,completed_at
               FROM sessions WHERE user_id=$1 ORDER BY started_at DESC LIMIT 50""", user_id)
    return [dict(r) for r in rows]
