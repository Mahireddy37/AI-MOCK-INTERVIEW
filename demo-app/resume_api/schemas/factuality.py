from enum import Enum

from pydantic import BaseModel, Field


class ClaimType(str, Enum):
    EMPLOYER = "employer"
    JOB_TITLE = "job_title"
    DATE = "date"
    DEGREE = "degree"
    CERTIFICATION = "certification"
    SKILL = "skill"
    TECHNOLOGY = "technology"
    PROJECT = "project"
    ACHIEVEMENT = "achievement"
    METRIC = "metric"
    RESPONSIBILITY = "responsibility"
    AWARD = "award"


class FlaggedClaim(BaseModel):
    claim_type: ClaimType
    text: str
    location: str  # e.g. "experience[0].bullets[2]"
    reason: str
    auto_removed: bool = False


class FactualityReport(BaseModel):
    flagged_claims: list[FlaggedClaim] = Field(default_factory=list)
    is_clean: bool = True
    checked_items: int = 0
