import { describe, expect, it } from "vitest";

import { applyChangeOverride, buildChangeCards } from "./changes";
import type { DiffResponse } from "@/types/analysis";
import type { ResumeAnalysis, TailoredResume } from "@/types/resume";
import type { SessionDetail } from "@/types/session";

const contact = { name: "Jane Doe", email: null, phone: null, location: null, linkedin: null, github: null, portfolio: null };

function makeOriginal(): ResumeAnalysis {
  return {
    contact,
    summary: "Built things using Node.",
    skills: ["Node", "SQL"],
    technical_skills: ["Node"],
    experience: [{ title: "Engineer", company: "Acme", location: null, start_date: null, end_date: null, is_current: false, bullets: ["Built backend services using Node."] }],
    projects: [],
    education: [],
    certifications: [],
    awards: [],
    other_sections: {},
    extraction_warnings: [],
  };
}

function makeGenerated(): TailoredResume {
  return {
    ...makeOriginal(),
    summary: "Built scalable backend services using Node.js.",
    skills: ["Node.js", "SQL"],
    technical_skills: ["Node.js"],
    experience: [{ title: "Engineer", company: "Acme", location: null, start_date: null, end_date: null, is_current: false, bullets: ["Developed REST APIs and backend services using Node.js."] }],
    section_order: ["summary", "skills", "experience", "projects", "education", "certifications", "awards"],
  };
}

function makeSession(): SessionDetail {
  const original = makeOriginal();
  const generated = makeGenerated();
  return {
    id: "s1",
    title: "Test",
    status: "generated",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    resume_filename: "resume.pdf",
    resume_raw_text: "raw",
    resume_extraction_meta: null,
    jd_source: "pasted",
    jd_filename: null,
    jd_raw_text: "jd",
    resume_analysis: original,
    jd_analysis: null,
    match_analysis: { matched: [], partially_matched: [], missing: [], unsupported: [], overall_match_score: 0, required_coverage_pct: 0, preferred_coverage_pct: 0 },
    generated_resume: generated,
    edited_resume: generated,
    change_set: null,
    factuality_report: null,
    ats_validation_original: null,
    ats_validation_generated: null,
  };
}

const diff: DiffResponse = {
  bullet_diffs: [
    {
      section: "summary",
      entry_label: "summary",
      original: "Built things using Node.",
      tailored: "Built scalable backend services using Node.js.",
      reason: "Expanded on scope.",
      is_meaningful: true,
      tokens: [],
    },
    {
      section: "experience",
      entry_label: "experience[0] Engineer @ Acme::bullet[0]",
      original: "Built backend services using Node.",
      tailored: "Developed REST APIs and backend services using Node.js.",
      reason: "Aligned with JD terminology.",
      is_meaningful: true,
      tokens: [],
    },
  ],
  sections: [],
  keyword_changes: { added: [], retained: [], removed: [] },
};

describe("buildChangeCards", () => {
  it("includes a skills card when the skill list changed", () => {
    const cards = buildChangeCards(makeSession(), diff);
    expect(cards.some((c) => c.section === "skills")).toBe(true);
  });

  it("includes summary and experience bullet cards from the diff", () => {
    const cards = buildChangeCards(makeSession(), diff);
    expect(cards.some((c) => c.section === "summary")).toBe(true);
    expect(cards.some((c) => c.section === "experience" && c.entryLabel?.includes("bullet[0]"))).toBe(true);
  });

  it("numbers cards sequentially starting at 1", () => {
    const cards = buildChangeCards(makeSession(), diff);
    expect(cards.map((c) => c.number)).toEqual(cards.map((_, i) => i + 1));
  });
});

describe("applyChangeOverride", () => {
  it("reverts the summary to the original when choice is 'original'", () => {
    const session = makeSession();
    const cards = buildChangeCards(session, diff);
    const summaryCard = cards.find((c) => c.section === "summary")!;
    const result = applyChangeOverride(session.generated_resume!, session.resume_analysis!, session.generated_resume!, summaryCard, "original");
    expect(result.summary).toBe("Built things using Node.");
  });

  it("reverts a specific experience bullet without touching others", () => {
    const session = makeSession();
    const cards = buildChangeCards(session, diff);
    const bulletCard = cards.find((c) => c.section === "experience")!;
    const result = applyChangeOverride(session.generated_resume!, session.resume_analysis!, session.generated_resume!, bulletCard, "original");
    expect(result.experience[0].bullets[0]).toBe("Built backend services using Node.");
    expect(result.summary).toBe(session.generated_resume!.summary);
  });

  it("reverts skills to the original list", () => {
    const session = makeSession();
    const cards = buildChangeCards(session, diff);
    const skillsCard = cards.find((c) => c.section === "skills")!;
    const result = applyChangeOverride(session.generated_resume!, session.resume_analysis!, session.generated_resume!, skillsCard, "original");
    expect(result.skills).toEqual(["Node", "SQL"]);
  });
});
