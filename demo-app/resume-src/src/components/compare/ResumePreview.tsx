import clsx from "clsx";
import type { ReactNode } from "react";

import type { ResumeAnalysis, TailoredResume } from "@/types/resume";

const DEFAULT_ORDER = ["summary", "skills", "experience", "projects", "education", "certifications", "awards"];

export interface HighlightTarget {
  section: string;
  entryLabel?: string | null;
}

function isBulletHighlighted(highlight: HighlightTarget | undefined, section: string, expIndex: number, bulletIndex: number): boolean {
  if (!highlight || highlight.section !== section || !highlight.entryLabel) return false;
  const re = new RegExp(`^${section}\\[${expIndex}\\].*::bullet\\[${bulletIndex}\\]$`);
  return re.test(highlight.entryLabel);
}

export default function ResumePreview({
  resume,
  highlight,
  scale = "normal",
}: {
  resume: ResumeAnalysis | TailoredResume;
  highlight?: HighlightTarget;
  scale?: "normal" | "large";
}) {
  const order = "section_order" in resume ? resume.section_order : DEFAULT_ORDER;
  const large = scale === "large";

  return (
    <div
      className={clsx(
        // A4 aspect ratio (210:297) so the page reads as an actual document rather than a
        // stretched box — width is capped and centered, height (and therefore any extra white
        // space) follows from that ratio instead of the parent's full width.
        "mx-auto aspect-[210/297] w-full overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-sm",
        large ? "max-w-[900px] p-10 text-base leading-relaxed" : "max-w-[650px] p-6 text-sm"
      )}
    >
      <h3 className={clsx("font-bold text-slate-900", large ? "text-2xl" : "text-lg")}>{resume.contact.name || "Untitled"}</h3>
      <p className={clsx("mb-4 text-slate-500", large ? "text-sm" : "text-xs")}>
        {[resume.contact.email, resume.contact.phone, resume.contact.location].filter(Boolean).join(" | ")}
      </p>

      {order.map((section) => {
        if (section === "summary" && resume.summary) {
          return (
            <Section key={section} title="Profile">
              <p className={clsx("rounded-md", highlight?.section === "summary" && "-m-1.5 bg-brand-50 p-1.5 ring-1 ring-brand-200")}>
                {resume.summary}
              </p>
            </Section>
          );
        }
        if (section === "skills" && (resume.skills.length || resume.technical_skills.length)) {
          return (
            <Section key={section} title="Skills">
              <p className={clsx("rounded-md", highlight?.section === "skills" && "-m-1.5 bg-brand-50 p-1.5 ring-1 ring-brand-200")}>
                {[...new Set([...resume.technical_skills, ...resume.skills])].join(", ")}
              </p>
            </Section>
          );
        }
        if (section === "experience" && resume.experience.length > 0) {
          return (
            <Section key={section} title="Experience">
              {resume.experience.map((exp, i) => (
                <div key={i} className="mb-3">
                  <p className="font-semibold text-slate-800">
                    {exp.title} {exp.company ? `— ${exp.company}` : ""}
                  </p>
                  <ul className="ml-4 list-disc text-slate-600">
                    {exp.bullets.map((b, j) => (
                      <li
                        key={j}
                        className={clsx(
                          "rounded",
                          isBulletHighlighted(highlight, "experience", i, j) && "-ml-1 bg-brand-50 pl-1 ring-1 ring-brand-200"
                        )}
                      >
                        {b}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </Section>
          );
        }
        if (section === "projects" && resume.projects.length > 0) {
          return (
            <Section key={section} title="Selected Projects">
              {resume.projects.map((p, i) => (
                <div key={i} className="mb-2">
                  <p className="font-semibold text-slate-800">{p.name}</p>
                  <ul className="ml-4 list-disc text-slate-600">
                    {p.bullets.map((b, j) => (
                      <li
                        key={j}
                        className={clsx(
                          "rounded",
                          isBulletHighlighted(highlight, "projects", i, j) && "-ml-1 bg-brand-50 pl-1 ring-1 ring-brand-200"
                        )}
                      >
                        {b}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </Section>
          );
        }
        if (section === "education" && resume.education.length > 0) {
          return (
            <Section key={section} title="Education">
              {resume.education.map((e, i) => (
                <p key={i} className="text-slate-700">
                  {e.degree} — {e.institution}
                </p>
              ))}
            </Section>
          );
        }
        if (section === "certifications" && resume.certifications.length > 0) {
          return (
            <Section key={section} title="Certifications">
              <p>{resume.certifications.join(", ")}</p>
            </Section>
          );
        }
        if (section === "awards" && resume.awards.length > 0) {
          return (
            <Section key={section} title="Awards">
              <p>{resume.awards.join(", ")}</p>
            </Section>
          );
        }
        return null;
      })}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mb-4">
      <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">{title}</h4>
      {children}
    </div>
  );
}
