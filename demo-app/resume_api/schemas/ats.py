from pydantic import BaseModel, Field


class StructureCheck(BaseModel):
    name: str
    passed: bool
    detail: str


class KeywordCoverage(BaseModel):
    jd_keyword_coverage_pct: float = 0.0
    required_keyword_coverage_pct: float = 0.0
    relevant_skill_coverage_pct: float = 0.0
    matched_keywords: list[str] = Field(default_factory=list)
    missing_required_keywords: list[str] = Field(default_factory=list)


class FormattingIssue(BaseModel):
    issue: str
    severity: str = "warning"  # "warning" | "error"
    detail: str


class ATSValidation(BaseModel):
    """'ATS Compatibility Analysis' — a deterministic heuristic check, not a vendor ATS score."""

    structure_checks: list[StructureCheck] = Field(default_factory=list)
    parseability_checks: list[StructureCheck] = Field(default_factory=list)
    keyword_coverage: KeywordCoverage = Field(default_factory=KeywordCoverage)
    formatting_issues: list[FormattingIssue] = Field(default_factory=list)
    overall_compatibility_score: float = 0.0
    disclaimer: str = (
        "This is a heuristic ATS Compatibility Analysis, not a guaranteed score from any "
        "specific proprietary applicant tracking system."
    )
