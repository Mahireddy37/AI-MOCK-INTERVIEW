import type { DiffResponse } from "@/types/analysis";
import type { ResumeAnalysis, TailoredResume } from "@/types/resume";
import type { SessionDetail } from "@/types/session";

export interface ChangeCard {
  id: string;
  number: number;
  title: string;
  badge: "Rewritten" | "Added" | "Improved";
  original: string;
  tailored: string;
  why: string | null;
  section: string;
  entryLabel: string | null;
}

function sectionTitle(section: string, entryLabel: string | null): string {
  if (section === "summary") return "Profile";
  if (section === "experience") return "Experience";
  if (section === "projects") {
    const match = entryLabel?.match(/projects\[\d+\]\s*(.*?)(?:::bullet|$)/);
    const name = match?.[1]?.trim();
    return name ? `Project — ${name}` : "Project";
  }
  return section.charAt(0).toUpperCase() + section.slice(1);
}

/** Turn the backend's diff response + resume snapshots into the "what we improved" cards used by
 * the See Changes screen. Skills are diffed here (the backend diff endpoint only covers bullets),
 * everything else comes straight from `diff.bullet_diffs`. */
export function buildChangeCards(session: SessionDetail, diff: DiffResponse): ChangeCard[] {
  const cards: Omit<ChangeCard, "number">[] = [];

  const original = session.resume_analysis;
  const generated = session.generated_resume;
  if (original && generated) {
    const origSkills = [...original.technical_skills, ...original.skills.filter((s) => !original.technical_skills.includes(s))];
    const newSkills = [...generated.technical_skills, ...generated.skills.filter((s) => !generated.technical_skills.includes(s))];
    const same = origSkills.length === newSkills.length && origSkills.every((s) => newSkills.includes(s));
    if (!same && (origSkills.length || newSkills.length)) {
      cards.push({
        id: "skills",
        title: "Skills",
        badge: newSkills.length > origSkills.length ? "Added" : "Improved",
        original: origSkills.join(", ") || "(none listed)",
        tailored: newSkills.join(", ") || "(none listed)",
        why: "Reprioritized and filtered to the skills most relevant to this role — all already present in your resume.",
        section: "skills",
        entryLabel: null,
      });
    }
  }

  for (const d of diff.bullet_diffs) {
    if (!d.is_meaningful) continue;
    cards.push({
      id: `${d.section}-${d.entry_label ?? cards.length}`,
      title: sectionTitle(d.section, d.entry_label),
      badge: d.section === "summary" ? "Rewritten" : "Rewritten",
      original: d.original,
      tailored: d.tailored,
      why: d.reason,
      section: d.section,
      entryLabel: d.entry_label,
    });
  }

  return cards.map((c, i) => ({ ...c, number: i + 1 }));
}

/** Apply a "keep original" / "keep change" choice for one change card onto an edited resume,
 * returning a new resume object (never mutates the input). */
export function applyChangeOverride(
  edited: TailoredResume,
  originalResume: ResumeAnalysis,
  generatedResume: TailoredResume,
  card: ChangeCard,
  choice: "original" | "tailored"
): TailoredResume {
  const next: TailoredResume = JSON.parse(JSON.stringify(edited));

  if (card.section === "summary") {
    next.summary = choice === "original" ? originalResume.summary : generatedResume.summary;
    return next;
  }

  if (card.section === "skills") {
    const source = choice === "original" ? originalResume : generatedResume;
    next.skills = [...source.skills];
    next.technical_skills = [...source.technical_skills];
    return next;
  }

  const value = choice === "original" ? card.original : card.tailored;
  const label = card.entryLabel || "";

  const expMatch = label.match(/^experience\[(\d+)\].*::bullet\[(\d+)\]$/);
  if (expMatch) {
    const [, ei, bi] = expMatch;
    if (next.experience[Number(ei)]) {
      next.experience[Number(ei)].bullets[Number(bi)] = value;
    }
    return next;
  }

  const projMatch = label.match(/^projects\[(\d+)\].*::bullet\[(\d+)\]$/);
  if (projMatch) {
    const [, pi, bi] = projMatch;
    if (next.projects[Number(pi)]) {
      next.projects[Number(pi)].bullets[Number(bi)] = value;
    }
    return next;
  }

  return next;
}
