from resume_api.schemas.jd import JDAnalysis
from resume_api.schemas.resume import ContactInfo, ExperienceEntry, ResumeAnalysis
from resume_api.services.ats_validator import validate_ats


def test_missing_sections_are_flagged():
    resume = ResumeAnalysis()  # nothing at all
    result = validate_ats(resume, raw_text="")
    failing = {c.name for c in result.structure_checks if not c.passed}
    assert "Name present" in failing
    assert "Experience section" in failing
    assert "Contact information present" in failing


def test_complete_resume_passes_structure_checks():
    resume = ResumeAnalysis(
        contact=ContactInfo(name="Jane Doe", email="jane@example.com"),
        skills=["Python"],
        experience=[ExperienceEntry(title="Engineer", company="Acme", bullets=["Did things."])],
        education=[],
    )
    result = validate_ats(resume, raw_text="Jane Doe jane@example.com Python Engineer Acme " * 20)
    failing = {c.name for c in result.structure_checks if not c.passed}
    assert "Name present" not in failing
    assert "Contact information present" not in failing
    assert "Experience section" not in failing


def test_table_and_image_detection_produce_formatting_issues():
    resume = ResumeAnalysis(contact=ContactInfo(name="Jane"))
    result = validate_ats(resume, raw_text="some text", has_tables=True, has_images=True)
    issues = {i.issue for i in result.formatting_issues}
    assert "Tables detected" in issues
    assert "Images detected" in issues


def test_keyword_coverage_against_jd():
    resume = ResumeAnalysis(skills=["Python", "PostgreSQL"], technical_skills=["Docker"])
    jd = JDAnalysis(required_skills=["Python", "Docker"], preferred_skills=["Kubernetes"])
    result = validate_ats(resume, raw_text=None, jd=jd)
    assert result.keyword_coverage.required_keyword_coverage_pct == 100.0
    assert "Kubernetes" not in result.keyword_coverage.matched_keywords


def test_suspicious_keyword_repetition_detected():
    spammy_text = ("python developer python engineer python python python python python python python ") * 5
    resume = ResumeAnalysis(contact=ContactInfo(name="Jane"), skills=["Python"])
    result = validate_ats(resume, raw_text=spammy_text)
    assert any(i.issue == "Possible keyword stuffing" for i in result.formatting_issues)


def test_overall_score_is_bounded():
    resume = ResumeAnalysis()
    result = validate_ats(resume, raw_text="")
    assert 0 <= result.overall_compatibility_score <= 100
