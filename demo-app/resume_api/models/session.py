import uuid
from datetime import datetime, timezone

from sqlalchemy import JSON, DateTime, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from resume_api.db.session import Base


def _uuid() -> str:
    return uuid.uuid4().hex


def _now() -> datetime:
    return datetime.now(timezone.utc)


class TailoringSession(Base):
    """One end-to-end resume-tailoring run: source resume + JD through to final export."""

    __tablename__ = "tailoring_sessions"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    # Owner = the signed-in user of the host application (shared authentication).
    # Nullable only so pre-integration rows can still be loaded; they belong to nobody.
    user_id: Mapped[int | None] = mapped_column(Integer, index=True, nullable=True)
    title: Mapped[str] = mapped_column(String(200), default="Untitled session")
    status: Mapped[str] = mapped_column(String(30), default="draft")

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now, onupdate=_now)

    # --- Resume input ---
    resume_filename: Mapped[str | None] = mapped_column(String(200), nullable=True)
    resume_raw_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    resume_extraction_meta: Mapped[dict | None] = mapped_column(JSON, nullable=True)

    # --- JD input ---
    jd_source: Mapped[str | None] = mapped_column(String(20), nullable=True)  # "pasted" | "uploaded"
    jd_filename: Mapped[str | None] = mapped_column(String(200), nullable=True)
    jd_raw_text: Mapped[str | None] = mapped_column(Text, nullable=True)

    # --- Analysis ---
    resume_analysis: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    jd_analysis: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    match_analysis: Mapped[dict | None] = mapped_column(JSON, nullable=True)

    # --- Generation ---
    generated_resume: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    edited_resume: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    change_set: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    factuality_report: Mapped[dict | None] = mapped_column(JSON, nullable=True)

    # --- ATS validation ---
    ats_validation_original: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    ats_validation_generated: Mapped[dict | None] = mapped_column(JSON, nullable=True)
