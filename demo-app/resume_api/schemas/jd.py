from pydantic import BaseModel, Field

from resume_api.schemas.coerce import StrList


class JDAnalysis(BaseModel):
    """Structured extraction of a target job description."""

    job_title: str | None = None
    company: str | None = None

    required_skills: StrList = Field(default_factory=list)
    preferred_skills: StrList = Field(default_factory=list)
    technical_requirements: StrList = Field(default_factory=list)
    soft_skills: StrList = Field(default_factory=list)

    years_experience_required: str | None = None
    education_requirements: StrList = Field(default_factory=list)
    certifications: StrList = Field(default_factory=list)

    responsibilities: StrList = Field(default_factory=list)
    tools_technologies: StrList = Field(default_factory=list)
    domain_knowledge: StrList = Field(default_factory=list)

    keywords: StrList = Field(default_factory=list)
    key_phrases: StrList = Field(default_factory=list)
    seniority: str | None = None
