from enum import Enum

from pydantic import BaseModel, Field


class MatchCategory(str, Enum):
    MATCHED = "matched"
    PARTIALLY_MATCHED = "partially_matched"
    MISSING = "missing"
    UNSUPPORTED = "unsupported"


class RequirementLevel(str, Enum):
    REQUIRED = "required"
    PREFERRED = "preferred"
    CONTEXTUAL = "contextual"


class MatchItem(BaseModel):
    requirement: str
    level: RequirementLevel = RequirementLevel.CONTEXTUAL
    category: MatchCategory
    evidence: str | None = None
    note: str | None = None


class MatchAnalysis(BaseModel):
    matched: list[MatchItem] = Field(default_factory=list)
    partially_matched: list[MatchItem] = Field(default_factory=list)
    missing: list[MatchItem] = Field(default_factory=list)
    unsupported: list[MatchItem] = Field(default_factory=list)

    overall_match_score: float = 0.0
    required_coverage_pct: float = 0.0
    preferred_coverage_pct: float = 0.0
