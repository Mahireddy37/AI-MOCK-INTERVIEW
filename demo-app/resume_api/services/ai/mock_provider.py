"""A deterministic, offline stand-in for a real LLM provider.

Lets the app run end-to-end (analysis, generation, regeneration) with zero API keys configured,
so it can be tried immediately after setup. This is explicitly NOT real AI tailoring — it applies
simple rule-based extraction/rewriting so the rest of the pipeline (matching, factuality checks,
ATS validation, diff, export) can be exercised for real. Select it with AI_PROVIDER=mock.
"""

import json
import re

from resume_api.services.ai.base import LLMProvider


def _guess_name(text: str) -> str | None:
    for line in text.strip().splitlines()[:3]:
        line = line.strip()
        if line and len(line.split()) <= 5 and not re.search(r"[@\d]", line):
            return line
    return None


def _guess_email(text: str) -> str | None:
    match = re.search(r"[\w.+-]+@[\w-]+\.[\w.-]+", text)
    return match.group(0) if match else None


def _guess_phone(text: str) -> str | None:
    match = re.search(r"(\+?\d[\d\-.\s()]{7,}\d)", text)
    return match.group(0).strip() if match else None


def _lines(text: str) -> list[str]:
    return [l.strip() for l in text.splitlines() if l.strip()]


class MockProvider(LLMProvider):
    async def complete(self, system_prompt: str, user_prompt: str) -> str:
        if "RESUME TEXT:" in user_prompt:
            return self._mock_resume_analysis(user_prompt)
        if "JOB DESCRIPTION TEXT:" in user_prompt:
            return self._mock_jd_analysis(user_prompt)
        if "PAIRS (index" in user_prompt:
            return json.dumps({"explanations": []})
        if "CURRENT VALUE OF THE TARGET" in user_prompt:
            return self._mock_regeneration(user_prompt)
        return self._mock_generation(user_prompt)

    def _mock_resume_analysis(self, prompt: str) -> str:
        text = prompt.split("RESUME TEXT:", 1)[1].split("<<<END_DATA>>>", 1)[0]
        lines = _lines(text)
        return json.dumps(
            {
                "contact": {
                    "name": _guess_name(text),
                    "email": _guess_email(text),
                    "phone": _guess_phone(text),
                    "location": None,
                    "linkedin": None,
                    "github": None,
                    "portfolio": None,
                },
                "summary": next((l for l in lines if len(l.split()) > 8), None),
                "skills": [],
                "technical_skills": [],
                "experience": [
                    {
                        "title": "Experience (see original text)",
                        "company": None,
                        "location": None,
                        "start_date": None,
                        "end_date": None,
                        "is_current": False,
                        "bullets": [l for l in lines if l.startswith("-")][:8] or lines[:5],
                    }
                ],
                "projects": [],
                "education": [],
                "certifications": [],
                "awards": [],
                "other_sections": {},
                "extraction_warnings": [
                    "Generated using the offline MOCK provider (AI_PROVIDER=mock) — extraction is "
                    "a rough line-based approximation, not a real model. Configure a real provider "
                    "for accurate results."
                ],
            }
        )

    def _mock_jd_analysis(self, prompt: str) -> str:
        text = prompt.split("JOB DESCRIPTION TEXT:", 1)[1].split("<<<END_DATA>>>", 1)[0]
        lines = _lines(text)
        title = lines[0] if lines else None
        return json.dumps(
            {
                "job_title": title,
                "company": None,
                "required_skills": [],
                "preferred_skills": [],
                "technical_requirements": [],
                "soft_skills": [],
                "years_experience_required": None,
                "education_requirements": [],
                "certifications": [],
                "responsibilities": [l for l in lines if l.startswith("-")][:10],
                "tools_technologies": [],
                "domain_knowledge": [],
                "keywords": [],
                "key_phrases": [],
                "seniority": None,
            }
        )

    def _mock_generation(self, prompt: str) -> str:
        source_json = prompt.split("SOURCE RESUME (structured JSON, already extracted from the candidate's real resume):", 1)[1]
        source_json = source_json.split("TARGET JOB DESCRIPTION", 1)[0].strip()
        data = json.loads(source_json)
        data["section_order"] = ["summary", "skills", "experience", "projects", "education", "certifications", "awards"]
        return json.dumps(data)

    def _mock_regeneration(self, prompt: str) -> str:
        current_json = prompt.split("CURRENT VALUE OF THE TARGET (before this regeneration):", 1)[1]
        current_json = current_json.split("<<<END_DATA>>>", 1)[0].strip()
        current = json.loads(current_json)
        if "summary" in current:
            return json.dumps({"summary": current["summary"]})
        if "bullet" in current:
            return json.dumps({"bullet": current["bullet"]})
        return json.dumps(current)
