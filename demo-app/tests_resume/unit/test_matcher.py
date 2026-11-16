from resume_api.schemas.jd import JDAnalysis
from resume_api.schemas.match import MatchCategory
from resume_api.schemas.resume import ExperienceEntry, ResumeAnalysis
from resume_api.services.matcher import build_match_analysis


def _resume(**overrides) -> ResumeAnalysis:
    base = dict(
        skills=["Python", "SQL"],
        technical_skills=["Node", "Docker"],
        experience=[
            ExperienceEntry(
                title="Software Engineer",
                company="Acme",
                bullets=["Built REST APIs using Node for order management."],
            )
        ],
    )
    base.update(overrides)
    return ResumeAnalysis(**base)


def test_exact_skill_match():
    resume = _resume()
    jd = JDAnalysis(required_skills=["Python"])
    result = build_match_analysis(resume, jd)
    assert any(m.requirement == "Python" and m.category == MatchCategory.MATCHED for m in result.matched)


def test_synonym_match():
    resume = _resume()
    jd = JDAnalysis(required_skills=["Node.js"])
    result = build_match_analysis(resume, jd)
    assert any(m.requirement == "Node.js" for m in result.matched)


def test_missing_and_unsupported_requirement():
    resume = _resume()
    jd = JDAnalysis(required_skills=["Rust"])
    result = build_match_analysis(resume, jd)
    assert any(m.requirement == "Rust" for m in result.missing)
    assert any(m.requirement == "Rust" and m.category == MatchCategory.UNSUPPORTED for m in result.unsupported)


def test_partial_match_on_related_terminology():
    resume = _resume()
    jd = JDAnalysis(technical_requirements=["Node backend order management system"])
    result = build_match_analysis(resume, jd)
    categories = {m.category for m in (result.matched + result.partially_matched)}
    assert MatchCategory.PARTIALLY_MATCHED in categories or MatchCategory.MATCHED in categories


def test_coverage_scores_are_bounded():
    resume = _resume()
    jd = JDAnalysis(required_skills=["Python", "Rust"], preferred_skills=["Kubernetes"])
    result = build_match_analysis(resume, jd)
    assert 0 <= result.overall_match_score <= 100
    assert 0 <= result.required_coverage_pct <= 100
    assert 0 <= result.preferred_coverage_pct <= 100


def test_absence_of_keyword_does_not_claim_missing_skill_language():
    resume = _resume()
    jd = JDAnalysis(required_skills=["Rust"])
    result = build_match_analysis(resume, jd)
    note = result.unsupported[0].note
    assert "not present" in note.lower()
    assert "does not have" not in note.lower()
