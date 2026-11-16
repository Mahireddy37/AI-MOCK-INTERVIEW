import json

import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import create_async_engine

from resume_api.core.config import get_settings
from resume_api.db import session as db_session_module
from resume_api.services.ai.base import LLMProvider


class FakeLLMProvider(LLMProvider):
    """Deterministic stand-in for a real provider, keyed off distinctive prompt markers so
    tests never need network access or API keys."""

    async def complete(self, system_prompt: str, user_prompt: str) -> str:
        if "RESUME TEXT:" in user_prompt:
            return json.dumps(FAKE_RESUME_ANALYSIS)
        if "JOB DESCRIPTION TEXT:" in user_prompt:
            return json.dumps(FAKE_JD_ANALYSIS)
        if "explanations" in system_prompt.lower() or "PAIRS (index" in user_prompt:
            return json.dumps({"explanations": [{"index": 0, "reason": "Aligned wording with JD terminology."}]})
        if "CURRENT VALUE OF THE TARGET" in user_prompt:
            if '"summary"' in user_prompt.split("CURRENT VALUE")[-1]:
                return json.dumps({"summary": "Backend engineer experienced with Node.js REST APIs and PostgreSQL."})
            return json.dumps({"bullet": "Developed REST APIs and backend services using Node.js."})
        # Full generation
        return json.dumps(FAKE_TAILORED_RESUME)


FAKE_RESUME_ANALYSIS = {
    "contact": {
        "name": "Jordan Rivera",
        "email": "jordan.rivera.demo@example.com",
        "phone": "(555) 123-4567",
        "location": "Austin, TX",
        "linkedin": "linkedin.com/in/jordanrivera-demo",
        "github": "github.com/jrivera-demo",
        "portfolio": None,
    },
    "summary": "Backend-focused software engineer with 5 years of experience building web services and APIs.",
    "skills": ["Python", "JavaScript", "Node", "SQL", "Docker", "Git", "REST APIs", "PostgreSQL", "Redis", "Linux"],
    "technical_skills": ["Python", "Node", "PostgreSQL", "Docker"],
    "experience": [
        {
            "title": "Software Engineer",
            "company": "Northwind Logistics",
            "location": "Austin, TX",
            "start_date": "March 2022",
            "end_date": None,
            "is_current": True,
            "bullets": [
                "Built backend services using Node to manage shipment tracking for internal dispatch tools.",
                "Designed PostgreSQL schemas for order and inventory data, reducing query times by 35%.",
                "Wrote automated tests with Jest, increasing backend test coverage from 40% to 78%.",
            ],
        }
    ],
    "projects": [
        {
            "name": "Shift Scheduler",
            "description": "Built a small web app for coordinating volunteer shift schedules using Flask and SQLite.",
            "technologies": ["Flask", "SQLite"],
            "bullets": ["Implemented conflict detection so overlapping shifts are flagged automatically."],
        }
    ],
    "education": [
        {
            "degree": "B.S. in Computer Science",
            "institution": "University of Texas at Austin",
            "location": "Austin, TX",
            "start_date": None,
            "end_date": "May 2019",
            "details": [],
        }
    ],
    "certifications": ["AWS Certified Cloud Practitioner"],
    "awards": [],
    "other_sections": {},
    "extraction_warnings": [],
}

FAKE_JD_ANALYSIS = {
    "job_title": "Senior Backend Engineer",
    "company": "Cascade Systems Inc.",
    "required_skills": ["Node.js", "REST APIs", "PostgreSQL", "Docker"],
    "preferred_skills": ["Kubernetes", "Redis", "AWS"],
    "technical_requirements": ["Node.js", "PostgreSQL"],
    "soft_skills": ["mentoring", "collaboration"],
    "years_experience_required": "4+ years",
    "education_requirements": [],
    "certifications": ["AWS"],
    "responsibilities": ["Design and implement scalable backend services and REST APIs."],
    "tools_technologies": ["Node.js", "Docker", "PostgreSQL", "Kubernetes", "Redis"],
    "domain_knowledge": ["order management"],
    "keywords": ["Node.js", "REST APIs", "PostgreSQL", "Docker", "Kubernetes", "Redis", "AWS"],
    "key_phrases": ["scalable backend services", "REST API contracts"],
    "seniority": "Senior",
}

FAKE_TAILORED_RESUME = {
    **FAKE_RESUME_ANALYSIS,
    "summary": "Senior backend engineer with 5 years of experience designing scalable REST APIs and PostgreSQL data models.",
    "experience": [
        {
            "title": "Software Engineer",
            "company": "Northwind Logistics",
            "location": "Austin, TX",
            "start_date": "March 2022",
            "end_date": None,
            "is_current": True,
            "bullets": [
                "Developed REST APIs and backend services using Node.js to manage shipment tracking for internal dispatch tools.",
                "Designed PostgreSQL schemas for order and inventory data, reducing query times by 35%.",
                "Wrote automated tests with Jest, increasing backend test coverage from 40% to 78%.",
            ],
        }
    ],
    "section_order": ["summary", "skills", "experience", "projects", "education", "certifications", "awards"],
}


@pytest_asyncio.fixture()
async def app_and_client(tmp_path, monkeypatch):
    db_path = tmp_path / "test.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite+aiosqlite:///{db_path}")
    monkeypatch.setenv("UPLOAD_DIR", str(tmp_path / "uploads"))
    get_settings.cache_clear()

    # Rebuild the module-level engine/sessionmaker against the test database.
    settings = get_settings()
    test_engine = create_async_engine(settings.database_url, echo=False, future=True)
    db_session_module.engine = test_engine
    db_session_module.SessionLocal = db_session_module.async_sessionmaker(
        test_engine, expire_on_commit=False, class_=db_session_module.AsyncSession
    )

    from resume_api.api import deps
    from resume_api.db.session import init_db
    from resume_api.main import create_app

    await init_db()

    app = create_app()
    app.dependency_overrides[deps.get_llm_provider] = lambda: FakeLLMProvider()
    app.dependency_overrides[deps.get_current_user_id] = lambda: 1  # signed-in host user

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        yield app, client

    await test_engine.dispose()
    get_settings.cache_clear()
