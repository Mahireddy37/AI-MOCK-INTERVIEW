from datetime import datetime

from pydantic import BaseModel, ConfigDict

from resume_api.schemas.ats import ATSValidation
from resume_api.schemas.changes import ChangeSet
from resume_api.schemas.factuality import FactualityReport
from resume_api.schemas.jd import JDAnalysis
from resume_api.schemas.match import MatchAnalysis
from resume_api.schemas.resume import ResumeAnalysis, TailoredResume


class SessionSummary(BaseModel):
    id: str
    title: str
    status: str
    created_at: datetime
    updated_at: datetime
    resume_filename: str | None = None
    jd_job_title: str | None = None

    model_config = ConfigDict(from_attributes=True)


class SessionDetail(BaseModel):
    id: str
    title: str
    status: str
    created_at: datetime
    updated_at: datetime

    resume_filename: str | None = None
    resume_raw_text: str | None = None
    resume_extraction_meta: dict | None = None

    jd_source: str | None = None
    jd_filename: str | None = None
    jd_raw_text: str | None = None

    resume_analysis: ResumeAnalysis | None = None
    jd_analysis: JDAnalysis | None = None
    match_analysis: MatchAnalysis | None = None

    generated_resume: TailoredResume | None = None
    edited_resume: TailoredResume | None = None
    change_set: ChangeSet | None = None
    factuality_report: FactualityReport | None = None

    ats_validation_original: ATSValidation | None = None
    ats_validation_generated: ATSValidation | None = None

    model_config = ConfigDict(from_attributes=True)


class JDTextInput(BaseModel):
    text: str


class RegenerateRequest(BaseModel):
    target: str  # "summary" | "skills" | "experience" | "section:<name>" | "bullet"
    section: str | None = None
    entry_index: int | None = None
    bullet_index: int | None = None
    instruction: str | None = None


class EditResumeRequest(BaseModel):
    edited_resume: TailoredResume
