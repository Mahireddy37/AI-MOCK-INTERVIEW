from enum import Enum

from pydantic import BaseModel, Field


class KeywordStatus(str, Enum):
    SUPPORTED = "directly_supported"
    REPHRASED = "terminology_normalization"
    UNSUPPORTED_OMITTED = "not_added_unsupported"


class KeywordChange(BaseModel):
    keyword: str
    status: KeywordStatus
    note: str | None = None


class KeywordChangeSet(BaseModel):
    added: list[KeywordChange] = Field(default_factory=list)
    retained: list[str] = Field(default_factory=list)
    removed: list[str] = Field(default_factory=list)


class BulletChange(BaseModel):
    section: str
    entry_label: str | None = None
    original: str
    tailored: str
    reason: str | None = None
    is_meaningful: bool = True


class ChangeSet(BaseModel):
    summary_original: str | None = None
    summary_tailored: str | None = None
    summary_reason: str | None = None

    bullet_changes: list[BulletChange] = Field(default_factory=list)
    keyword_changes: KeywordChangeSet = Field(default_factory=KeywordChangeSet)
