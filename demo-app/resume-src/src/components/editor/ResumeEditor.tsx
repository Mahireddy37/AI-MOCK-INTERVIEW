import { ArrowDown, ArrowUp, Plus, Sparkles, Trash2 } from "lucide-react";
import type { ReactNode } from "react";

import type { TailoredResume } from "@/types/resume";

interface ResumeEditorProps {
  resume: TailoredResume;
  onChange: (resume: TailoredResume) => void;
  onRegenerateSummary: () => void;
  onRegenerateSkills: () => void;
  onRegenerateBullet: (entryIndex: number, bulletIndex: number) => void;
  regenerating: boolean;
}

const SECTION_LABELS: Record<string, string> = {
  summary: "Professional Summary",
  skills: "Skills",
  experience: "Experience",
  projects: "Projects",
  education: "Education",
  certifications: "Certifications",
  awards: "Awards",
};

function update<T>(arr: T[], index: number, value: T): T[] {
  const copy = [...arr];
  copy[index] = value;
  return copy;
}

function removeAt<T>(arr: T[], index: number): T[] {
  return arr.filter((_, i) => i !== index);
}

export default function ResumeEditor({
  resume,
  onChange,
  onRegenerateSummary,
  onRegenerateSkills,
  onRegenerateBullet,
  regenerating,
}: ResumeEditorProps) {
  const moveSection = (index: number, dir: -1 | 1) => {
    const order = [...resume.section_order];
    const target = index + dir;
    if (target < 0 || target >= order.length) return;
    [order[index], order[target]] = [order[target], order[index]];
    onChange({ ...resume, section_order: order });
  };

  const renderSection = (section: string, index: number) => {
    const controls = (
      <div className="flex items-center gap-1">
        <button className="rounded p-1 text-slate-400 hover:bg-slate-100" onClick={() => moveSection(index, -1)} title="Move up">
          <ArrowUp size={14} />
        </button>
        <button className="rounded p-1 text-slate-400 hover:bg-slate-100" onClick={() => moveSection(index, 1)} title="Move down">
          <ArrowDown size={14} />
        </button>
      </div>
    );

    if (section === "summary") {
      return (
        <SectionCard key={section} title={SECTION_LABELS.summary} controls={controls}>
          <textarea
            className="input min-h-[90px]"
            value={resume.summary || ""}
            onChange={(e) => onChange({ ...resume, summary: e.target.value })}
          />
          <button className="btn-ghost mt-2 text-xs" disabled={regenerating} onClick={onRegenerateSummary}>
            <Sparkles size={12} /> Regenerate summary
          </button>
        </SectionCard>
      );
    }

    if (section === "skills") {
      return (
        <SectionCard key={section} title={SECTION_LABELS.skills} controls={controls}>
          <TagEditor
            values={[...resume.technical_skills, ...resume.skills.filter((s) => !resume.technical_skills.includes(s))]}
            onChange={(values) => onChange({ ...resume, skills: values, technical_skills: resume.technical_skills.filter((s) => values.includes(s)) })}
          />
          <button className="btn-ghost mt-2 text-xs" disabled={regenerating} onClick={onRegenerateSkills}>
            <Sparkles size={12} /> Regenerate skills prioritization
          </button>
        </SectionCard>
      );
    }

    if (section === "experience") {
      return (
        <SectionCard key={section} title={SECTION_LABELS.experience} controls={controls}>
          <div className="space-y-5">
            {resume.experience.map((exp, expIndex) => (
              <div key={expIndex} className="rounded-lg border border-slate-200 p-3">
                <div className="mb-2 grid gap-2 sm:grid-cols-2">
                  <input
                    className="input"
                    placeholder="Title"
                    value={exp.title || ""}
                    onChange={(e) =>
                      onChange({ ...resume, experience: update(resume.experience, expIndex, { ...exp, title: e.target.value }) })
                    }
                  />
                  <input
                    className="input"
                    placeholder="Company"
                    value={exp.company || ""}
                    onChange={(e) =>
                      onChange({ ...resume, experience: update(resume.experience, expIndex, { ...exp, company: e.target.value }) })
                    }
                  />
                </div>
                <ul className="space-y-2">
                  {exp.bullets.map((bullet, bIndex) => (
                    <li key={bIndex} className="flex items-start gap-2">
                      <textarea
                        className="input flex-1 text-sm"
                        value={bullet}
                        onChange={(e) => {
                          const bullets = update(exp.bullets, bIndex, e.target.value);
                          onChange({ ...resume, experience: update(resume.experience, expIndex, { ...exp, bullets }) });
                        }}
                      />
                      <button
                        className="rounded p-1.5 text-brand-500 hover:bg-brand-50"
                        title="Improve this bullet"
                        disabled={regenerating}
                        onClick={() => onRegenerateBullet(expIndex, bIndex)}
                      >
                        <Sparkles size={14} />
                      </button>
                      <button
                        className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-500"
                        title="Remove bullet"
                        onClick={() => {
                          const bullets = removeAt(exp.bullets, bIndex);
                          onChange({ ...resume, experience: update(resume.experience, expIndex, { ...exp, bullets }) });
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </li>
                  ))}
                </ul>
                <button
                  className="btn-ghost mt-2 text-xs"
                  onClick={() => {
                    const bullets = [...exp.bullets, ""];
                    onChange({ ...resume, experience: update(resume.experience, expIndex, { ...exp, bullets }) });
                  }}
                >
                  <Plus size={12} /> Add bullet
                </button>
              </div>
            ))}
          </div>
        </SectionCard>
      );
    }

    if (section === "projects" && resume.projects.length > 0) {
      return (
        <SectionCard key={section} title={SECTION_LABELS.projects} controls={controls}>
          <div className="space-y-4">
            {resume.projects.map((proj, pIndex) => (
              <div key={pIndex} className="rounded-lg border border-slate-200 p-3">
                <input
                  className="input mb-2"
                  value={proj.name || ""}
                  onChange={(e) => onChange({ ...resume, projects: update(resume.projects, pIndex, { ...proj, name: e.target.value }) })}
                />
                <ul className="space-y-2">
                  {proj.bullets.map((bullet, bIndex) => (
                    <li key={bIndex}>
                      <textarea
                        className="input text-sm"
                        value={bullet}
                        onChange={(e) => {
                          const bullets = update(proj.bullets, bIndex, e.target.value);
                          onChange({ ...resume, projects: update(resume.projects, pIndex, { ...proj, bullets }) });
                        }}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </SectionCard>
      );
    }

    if (section === "education" && resume.education.length > 0) {
      return (
        <SectionCard key={section} title={SECTION_LABELS.education} controls={controls}>
          {resume.education.map((edu, eIndex) => (
            <div key={eIndex} className="mb-2 grid gap-2 sm:grid-cols-2">
              <input
                className="input"
                value={edu.degree || ""}
                onChange={(e) => onChange({ ...resume, education: update(resume.education, eIndex, { ...edu, degree: e.target.value }) })}
              />
              <input
                className="input"
                value={edu.institution || ""}
                onChange={(e) => onChange({ ...resume, education: update(resume.education, eIndex, { ...edu, institution: e.target.value }) })}
              />
            </div>
          ))}
        </SectionCard>
      );
    }

    if (section === "certifications" && resume.certifications.length > 0) {
      return (
        <SectionCard key={section} title={SECTION_LABELS.certifications} controls={controls}>
          <TagEditor values={resume.certifications} onChange={(values) => onChange({ ...resume, certifications: values })} />
        </SectionCard>
      );
    }

    if (section === "awards" && resume.awards.length > 0) {
      return (
        <SectionCard key={section} title={SECTION_LABELS.awards} controls={controls}>
          <TagEditor values={resume.awards} onChange={(values) => onChange({ ...resume, awards: values })} />
        </SectionCard>
      );
    }

    return null;
  };

  return (
    <div className="space-y-4">
      <div className="card p-5">
        <h2 className="mb-3 font-semibold text-slate-800">Contact</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          <input
            className="input"
            placeholder="Name"
            value={resume.contact.name || ""}
            onChange={(e) => onChange({ ...resume, contact: { ...resume.contact, name: e.target.value } })}
          />
          <input
            className="input"
            placeholder="Email"
            value={resume.contact.email || ""}
            onChange={(e) => onChange({ ...resume, contact: { ...resume.contact, email: e.target.value } })}
          />
          <input
            className="input"
            placeholder="Phone"
            value={resume.contact.phone || ""}
            onChange={(e) => onChange({ ...resume, contact: { ...resume.contact, phone: e.target.value } })}
          />
          <input
            className="input"
            placeholder="Location"
            value={resume.contact.location || ""}
            onChange={(e) => onChange({ ...resume, contact: { ...resume.contact, location: e.target.value } })}
          />
        </div>
      </div>

      {resume.section_order.map((section, index) => renderSection(section, index))}
    </div>
  );
}

function SectionCard({ title, controls, children }: { title: string; controls: ReactNode; children: ReactNode }) {
  return (
    <div className="card p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold text-slate-800">{title}</h2>
        {controls}
      </div>
      {children}
    </div>
  );
}

function TagEditor({ values, onChange }: { values: string[]; onChange: (values: string[]) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {values.map((v, i) => (
        <span key={i} className="badge border border-slate-200 bg-slate-50 text-slate-700">
          {v}
          <button className="text-slate-400 hover:text-red-500" onClick={() => onChange(removeAt(values, i))}>
            &times;
          </button>
        </span>
      ))}
    </div>
  );
}
