from resume_api.schemas.changes import BulletChange, ChangeSet, KeywordChange, KeywordChangeSet, KeywordStatus
from resume_api.services.diff_service import build_bullet_diffs, group_by_section, word_diff


def test_word_diff_detects_insert_delete_equal():
    tokens = word_diff("Built backend services using Node.", "Developed REST APIs using Node.js.")
    ops = {t.op for t in tokens}
    assert "delete" in ops
    assert "insert" in ops
    assert any(t.op == "equal" and "using" in t.text for t in tokens)


def test_word_diff_identical_text_is_all_equal():
    tokens = word_diff("Same text here.", "Same text here.")
    assert all(t.op == "equal" for t in tokens)


def test_build_bullet_diffs_includes_summary_change():
    change_set = ChangeSet(
        summary_original="Worked on web apps.",
        summary_tailored="Developed web applications aligned with frontend requirements.",
        summary_reason="Rephrased for JD alignment.",
        bullet_changes=[
            BulletChange(
                section="experience",
                entry_label="experience[0]",
                original="Worked on React.",
                tailored="Developed React-based UI components.",
                reason="Aligned with JD terminology.",
            )
        ],
        keyword_changes=KeywordChangeSet(
            added=[KeywordChange(keyword="React.js", status=KeywordStatus.REPHRASED)],
            retained=["JavaScript"],
            removed=[],
        ),
    )
    diffs = build_bullet_diffs(change_set)
    assert any(d.section == "summary" for d in diffs)
    assert any(d.section == "experience" for d in diffs)


def test_no_diff_when_summary_unchanged():
    change_set = ChangeSet(summary_original="Same.", summary_tailored="Same.")
    diffs = build_bullet_diffs(change_set)
    assert not any(d.section == "summary" for d in diffs)


def test_group_by_section_orders_known_sections_first():
    change_set = ChangeSet(
        bullet_changes=[
            BulletChange(section="projects", original="a", tailored="b"),
            BulletChange(section="experience", original="c", tailored="d"),
        ]
    )
    diffs = build_bullet_diffs(change_set)
    groups = group_by_section(diffs)
    section_names = [g.section for g in groups]
    assert section_names.index("experience") < section_names.index("projects")
