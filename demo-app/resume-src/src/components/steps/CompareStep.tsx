import { useEffect, useState } from "react";

import { api } from "@/api/client";
import AtsPanel from "@/components/compare/AtsPanel";
import DiffText from "@/components/compare/DiffText";
import KeywordChanges from "@/components/compare/KeywordChanges";
import ResumePreview from "@/components/compare/ResumePreview";
import { LoadingOverlay } from "@/components/layout/AppShell";
import { useSessionStore } from "@/store/sessionStore";
import type { ATSValidation, DiffResponse } from "@/types/analysis";

const TABS = ["visual", "text-diff", "sections", "keywords", "ats"] as const;
type Tab = (typeof TABS)[number];

const TAB_LABELS: Record<Tab, string> = {
  visual: "Visual comparison",
  "text-diff": "Text diff",
  sections: "Section comparison",
  keywords: "Keyword changes",
  ats: "ATS compatibility",
};

export default function CompareStep({ onNext, onBack }: { onNext: () => void; onBack: () => void }) {
  const { session } = useSessionStore();
  const [tab, setTab] = useState<Tab>("visual");
  const [diff, setDiff] = useState<DiffResponse | null>(null);
  const [ats, setAts] = useState<{ original: ATSValidation; generated: ATSValidation } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!session) return;
    setLoading(true);
    Promise.all([api.getDiff(session.id), api.getAts(session.id)])
      .then(([diffRes, atsRes]) => {
        setDiff(diffRes);
        setAts(atsRes as { original: ATSValidation; generated: ATSValidation });
      })
      .finally(() => setLoading(false));
  }, [session?.id, session?.change_set]);

  if (!session?.generated_resume || !session?.edited_resume) return null;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Step 7 · Compare original vs. tailored</h1>
        <p className="mt-1 text-slate-500">See exactly what changed, and why.</p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${tab === t ? "bg-brand-600 text-white" : "text-slate-600 hover:bg-slate-100"}`}
          >
            {TAB_LABELS[t]}
          </button>
        ))}
      </div>

      {loading ? (
        <LoadingOverlay label="Loading comparison..." />
      ) : (
        <>
          {tab === "visual" && session.resume_analysis && (
            <div className="grid gap-4 lg:grid-cols-2">
              <div>
                <p className="mb-2 text-xs font-semibold uppercase text-slate-400">Original</p>
                <ResumePreview resume={session.resume_analysis} />
              </div>
              <div>
                <p className="mb-2 text-xs font-semibold uppercase text-slate-400">Tailored</p>
                <ResumePreview resume={session.edited_resume} />
              </div>
            </div>
          )}

          {tab === "text-diff" && diff && (
            <div className="card divide-y divide-slate-100 p-5">
              {diff.bullet_diffs.length === 0 && <p className="text-sm text-slate-400">No wording changes detected.</p>}
              {diff.bullet_diffs.map((d, i) => (
                <div key={i} className="py-3 first:pt-0 last:pb-0">
                  <p className="mb-1 text-xs font-semibold uppercase text-brand-600">{d.section}</p>
                  <DiffText tokens={d.tokens} />
                  {d.reason && <p className="mt-1 text-xs italic text-slate-500">Why: {d.reason}</p>}
                </div>
              ))}
            </div>
          )}

          {tab === "sections" && diff && (
            <div className="space-y-4">
              {diff.sections.map((group) => (
                <div key={group.section} className="card p-5">
                  <h3 className="mb-3 font-semibold capitalize text-slate-800">{group.section}</h3>
                  <div className="space-y-3">
                    {group.changes.map((c, i) => (
                      <div key={i} className="rounded-lg bg-slate-50 p-3">
                        <DiffText tokens={c.tokens} />
                        {c.reason && <p className="mt-1 text-xs italic text-slate-500">Why: {c.reason}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === "keywords" && diff && <KeywordChanges changes={diff.keyword_changes} />}

          {tab === "ats" && ats && (
            <div className="grid gap-4 lg:grid-cols-2">
              <AtsPanel ats={ats.original} label="Original resume" />
              <AtsPanel ats={ats.generated} label="Tailored resume" />
            </div>
          )}
        </>
      )}

      <div className="flex justify-between pb-10">
        <button className="btn-ghost" onClick={onBack}>
          Back to editor
        </button>
        <button className="btn-primary" onClick={onNext}>
          Continue to export
        </button>
      </div>
    </div>
  );
}
