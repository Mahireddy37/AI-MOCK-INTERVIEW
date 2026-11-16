from pydantic import BaseModel, Field

from resume_api.schemas.coerce import StrList, StrListDict


class ContactInfo(BaseModel):
    name: str | None = None
    email: str | None = None
    phone: str | None = None
    location: str | None = None
    linkedin: str | None = None
    github: str | None = None
    portfolio: str | None = None


class ExperienceEntry(BaseModel):
    title: str | None = None
    company: str | None = None
    location: str | None = None
    start_date: str | None = None
    end_date: str | None = None
    is_current: bool = False
    bullets: StrList = Field(default_factory=list)


class ProjectEntry(BaseModel):
    name: str | None = None
    description: str | None = None
    technologies: StrList = Field(default_factory=list)
    bullets: StrList = Field(default_factory=list)


class EducationEntry(BaseModel):
    degree: str | None = None
    institution: str | None = None
    location: str | None = None
    start_date: str | None = None
    end_date: str | None = None
    details: StrList = Field(default_factory=list)


class ResumeAnalysis(BaseModel):
    """Structured extraction of a candidate resume. Absent sections are simply omitted/empty."""

    contact: ContactInfo = Field(default_factory=ContactInfo)
    summary: str | None = None
    skills: StrList = Field(default_factory=list)
    technical_skills: StrList = Field(default_factory=list)
    experience: list[ExperienceEntry] = Field(default_factory=list)
    projects: list[ProjectEntry] = Field(default_factory=list)
    education: list[EducationEntry] = Field(default_factory=list)
    certifications: StrList = Field(default_factory=list)
    awards: StrList = Field(default_factory=list)
    other_sections: StrListDict = Field(default_factory=dict)
    extraction_warnings: StrList = Field(default_factory=list)


class TailoredResume(ResumeAnalysis):
    """Same shape as ResumeAnalysis, plus section ordering for rendering/export."""

    section_order: list[str] = Field(
        default_factory=lambda: [
            "summary",
            "skills",
            "experience",
            "projects",
            "education",
            "certifications",
            "awards",
        ]
    )
