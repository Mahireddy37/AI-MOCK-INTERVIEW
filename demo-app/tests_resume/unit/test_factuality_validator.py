from resume_api.schemas.resume import ExperienceEntry, ResumeAnalysis, TailoredResume
from resume_api.services.factuality_validator import validate_factuality


def _source() -> ResumeAnalysis:
    return ResumeAnalysis(
        summary="Backend engineer with experience in Python and PostgreSQL.",
        skills=["Python", "PostgreSQL", "Docker"],
        experience=[
            ExperienceEntry(
                title="Software Engineer",
                company="Acme Corp",
                bullets=["Built REST APIs in Python and optimized PostgreSQL queries, cutting latency by 20%."],
            )
        ],
        certifications=["AWS Certified Cloud Practitioner"],
    )


def test_supported_content_passes_untouched():
    source = _source()
    tailored = TailoredResume(**source.model_dump())
    result, report = validate_factuality(source, tailored)
    assert report.is_clean
    assert result.experience[0].company == "Acme Corp"


def test_fabricated_employer_is_auto_removed():
    source = _source()
    data = source.model_dump()
    data["experience"][0]["company"] = "Totally Fabricated Megacorp International Holdings"
    tailored = TailoredResume(**data)

    result, report = validate_factuality(source, tailored)

    assert not report.is_clean
    assert result.experience[0].company is None
    assert any(c.claim_type == "employer" and c.auto_removed for c in report.flagged_claims)


def test_fabricated_certification_is_removed():
    source = _source()
    data = source.model_dump()
    data["certifications"].append("Fictional Ultra Cloud Ninja Certification")
    tailored = TailoredResume(**data)

    result, report = validate_factuality(source, tailored)

    assert "Fictional Ultra Cloud Ninja Certification" not in result.certifications
    assert any(c.claim_type == "certification" for c in report.flagged_claims)


def test_inflection_only_rewrite_is_not_flagged():
    # Real case found in manual testing: "contributed"/"organization" rephrased as
    # "contributing"/"organizational" is the same words, just a different inflection.
    source = ResumeAnalysis(
        summary="Software engineer with full-stack MERN experience.",
        experience=[
            ExperienceEntry(
                title="Engineer",
                company="Acme",
                bullets=["Built fast paced projects that contributed to the growth of the organization."],
            )
        ],
    )
    data = source.model_dump()
    data["experience"][0]["bullets"][0] = "Delivered full-stack software solutions, contributing to organizational growth."
    tailored = TailoredResume(**data)

    _, report = validate_factuality(source, tailored)

    assert not any("organizational growth" in c.text for c in report.flagged_claims)


def test_permitted_terminology_rewrite_is_not_flagged():
    # "Node" -> "Node.js" is the exact allowed rephrasing example from the product spec.
    source = ResumeAnalysis(
        skills=["Node"],
        experience=[ExperienceEntry(title="Engineer", company="Acme", bullets=["Built services using Node."])],
    )
    data = source.model_dump()
    data["skills"] = ["Node.js"]
    data["experience"][0]["bullets"][0] = "Built REST APIs and backend services using Node.js."
    tailored = TailoredResume(**data)

    _, report = validate_factuality(source, tailored)

    assert not any(c.text == "Node.js" for c in report.flagged_claims)


def test_unseen_metric_is_flagged_not_silently_kept():
    source = _source()
    data = source.model_dump()
    data["experience"][0]["bullets"][0] = "Built REST APIs in Python, improving performance by 97%."
    tailored = TailoredResume(**data)

    _, report = validate_factuality(source, tailored)

    assert any(c.claim_type == "metric" for c in report.flagged_claims)
