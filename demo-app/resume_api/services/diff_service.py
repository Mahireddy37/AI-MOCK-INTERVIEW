"""Text/section/keyword diff views for the comparison screen."""

import difflib
import re

from pydantic import BaseModel

from resume_api.schemas.changes import ChangeSet

_WORD_SPLIT_RE = re.compile(r"(\s+)")


class DiffToken(BaseModel):
    op: str  # "equal" | "insert" | "delete"
    text: str


class BulletDiff(BaseModel):
    section: str
    entry_label: str | None
    original: str
    tailored: str
    reason: str | None
    is_meaningful: bool
    tokens: list[DiffToken]


class SectionDiffGroup(BaseModel):
    section: str
    changes: list[BulletDiff]


def word_diff(original: str, tailored: str) -> list[DiffToken]:
    original_words = [w for w in _WORD_SPLIT_RE.split(original) if w]
    tailored_words = [w for w in _WORD_SPLIT_RE.split(tailored) if w]

    matcher = difflib.SequenceMatcher(a=original_words, b=tailored_words, autojunk=False)
    tokens: list[DiffToken] = []
    for tag, i1, i2, j1, j2 in matcher.get_opcodes():
        if tag == "equal":
            tokens.append(DiffToken(op="equal", text="".join(original_words[i1:i2])))
        elif tag == "delete":
            tokens.append(DiffToken(op="delete", text="".join(original_words[i1:i2])))
        elif tag == "insert":
            tokens.append(DiffToken(op="insert", text="".join(tailored_words[j1:j2])))
        elif tag == "replace":
            tokens.append(DiffToken(op="delete", text="".join(original_words[i1:i2])))
            tokens.append(DiffToken(op="insert", text="".join(tailored_words[j1:j2])))
    return tokens


def build_bullet_diffs(change_set: ChangeSet) -> list[BulletDiff]:
    diffs: list[BulletDiff] = []
    if change_set.summary_original is not None or change_set.summary_tailored is not None:
        original = change_set.summary_original or ""
        tailored = change_set.summary_tailored or ""
        if original.strip() != tailored.strip():
            diffs.append(
                BulletDiff(
                    section="summary",
                    entry_label="summary",
                    original=original,
                    tailored=tailored,
                    reason=change_set.summary_reason,
                    is_meaningful=True,
                    tokens=word_diff(original, tailored),
                )
            )

    for change in change_set.bullet_changes:
        diffs.append(
            BulletDiff(
                section=change.section,
                entry_label=change.entry_label,
                original=change.original,
                tailored=change.tailored,
                reason=change.reason,
                is_meaningful=change.is_meaningful,
                tokens=word_diff(change.original, change.tailored),
            )
        )
    return diffs


def group_by_section(diffs: list[BulletDiff]) -> list[SectionDiffGroup]:
    order = ["summary", "experience", "skills", "projects", "education", "certifications", "awards", "other"]
    grouped: dict[str, list[BulletDiff]] = {}
    for d in diffs:
        grouped.setdefault(d.section, []).append(d)

    result: list[SectionDiffGroup] = []
    for section in order:
        if section in grouped:
            result.append(SectionDiffGroup(section=section, changes=grouped.pop(section)))
    for section, changes in grouped.items():
        result.append(SectionDiffGroup(section=section, changes=changes))
    return result
