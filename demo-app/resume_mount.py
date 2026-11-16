"""Mounts the AI Resume Builder backend (the `resume_api` package) into this server.

Single process, single port, single login:
  * `resume_api` is the former standalone resume backend, mounted at RESUME_MOUNT_PATH
    (default /resume-api).
  * Every request to it must carry the same Bearer token the interview app issues, so
    authentication/session persistence is shared. The verified user id is placed in the ASGI
    scope and resume sessions are stored per user.
  * Its own database (SQLite) lives in demo-app/resume_data/.
  * The React UI is NOT served from here: it is compiled to web/resume/resume-module.js and
    mounted into the host page (see web/app.js).

Configuration (environment or demo-app/.env):
  RESUME_MOUNT_PATH  where the API is mounted           (default /resume-api)
  RESUME_API_BASE    base URL the browser should call   (default = RESUME_MOUNT_PATH)
  AI_PROVIDER / OPENAI_* / ANTHROPIC_* ...  AI provider settings (see .env.example)
"""
from __future__ import annotations

import logging
import os
from pathlib import Path

from fastapi import FastAPI
from starlette.responses import JSONResponse

import auth
import db

logger = logging.getLogger("resume-mount")

HERE = Path(__file__).resolve().parent
DATA_DIR = HERE / "resume_data"


def mount_path() -> str:
    return "/" + os.environ.get("RESUME_MOUNT_PATH", "/resume-api").strip("/")


def public_config() -> dict:
    """Non-secret settings the browser needs to reach the integrated resume API."""
    module = HERE / "web" / "resume" / "resume-module.js"
    version = int(module.stat().st_mtime) if module.exists() else 0   # cache-buster: changes on every rebuild
    return {"resume_api_base": os.environ.get("RESUME_API_BASE", mount_path()), "resume_module_version": version}


class HostAuthMiddleware:
    """Pure-ASGI guard: only requests with a valid host token reach the resume API."""

    def __init__(self, asgi_app):
        self.app = asgi_app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        headers = {k.decode().lower(): v.decode() for k, v in scope["headers"]}
        authz = headers.get("authorization", "")
        uid = auth.verify_token(authz.removeprefix("Bearer ").strip()) if authz else None
        user = await db.get_user(uid) if uid is not None else None
        if user is None:
            response = JSONResponse({"detail": "Not signed in"}, status_code=401)
            return await response(scope, receive, send)
        scope["host_user_id"] = user["id"]
        return await self.app(scope, receive, send)


def _load_environment() -> None:
    try:
        from dotenv import load_dotenv
        load_dotenv(HERE / ".env", override=False)
    except ImportError:
        logger.warning("python-dotenv is not installed; demo-app/.env was not loaded")
    # Absolute paths, independent of the directory the server was started from.
    os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{(DATA_DIR / 'app.db').as_posix()}"
    os.environ["UPLOAD_DIR"] = str(DATA_DIR / "uploads")


def mount_resume_builder(app: FastAPI) -> bool:
    """Attach the resume API to `app` (call before the catch-all '/' static mount)."""
    _load_environment()
    try:
        from resume_api.main import app as resume_api
    except Exception:
        logger.exception("Resume Builder backend failed to import - the module will be unavailable")
        return False
    app.mount(mount_path(), HostAuthMiddleware(resume_api), name="resume-api")
    logger.info("Resume Builder API mounted at %s", mount_path())
    return True


async def init_resume_db() -> None:
    """Mounted sub-apps do not run their lifespan, so create/upgrade the tables from the host."""
    from resume_api.db.session import init_db

    await init_db()
