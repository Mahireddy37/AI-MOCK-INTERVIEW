from resume_api.schemas.resume import EducationEntry, ResumeAnalysis


def test_newline_joined_string_coerced_to_list():
    entry = EducationEntry(details="Coursework: Data Structures\nGPA: 3.8")
    assert entry.details == ["Coursework: Data Structures", "GPA: 3.8"]


def test_bare_string_coerced_to_single_item_list():
    entry = EducationEntry(details="Graduated with honors")
    assert entry.details == ["Graduated with honors"]


def test_bullet_prefixes_are_stripped():
    entry = EducationEntry(details="- Dean's list\n- Honor society")
    assert entry.details == ["Dean's list", "Honor society"]


def test_none_coerces_to_empty_list():
    entry = EducationEntry(details=None)
    assert entry.details == []


def test_actual_list_passes_through_unchanged():
    entry = EducationEntry(details=["A", "B"])
    assert entry.details == ["A", "B"]


def test_other_sections_dict_with_string_values_coerced():
    resume = ResumeAnalysis(other_sections={"professional_summary": "Line one\nLine two"})
    assert resume.other_sections == {"professional_summary": ["Line one", "Line two"]}
