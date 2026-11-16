import { Download, FileEdit, Gauge, LayoutTemplate, Maximize2, ShieldCheck, Sparkles, Target } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { api } from "@/api/client";
import ChangesReview from "@/components/compare/ChangesReview";
import DownloadModal from "@/components/compare/DownloadModal";
import FullscreenCompare from "@/components/compare/FullscreenCompare";
import ResumePreview from "@/components/compare/ResumePreview";
import { LoadingOverlay } from "@/components/layout/AppShell";
import ResumeEditor from "@/components/editor/ResumeEditor";
import { buildChangeCards } from "@/lib/changes";
import { useSessionStore } from "@/store/sessionStore";
import type { DiffResponse } from "@/types/analysis";
import type { TailoredResume } from "@/types/resume";

type View = "compare" | "preview" | "edit" | "changes";
type CompareMode = "original" | "tailored" | "side-by-side";

export default function ReviewStep() {
  const { session, updateEditedResume, resetEdits, regenerate, loading } = useSessionStore();
  const [view, setView] = useState<View>("compare");
  const [compareMode, setCompareMode] = useState<CompareMode>("side-by-side");
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const [diff, setDiff] = useState<DiffResponse | null>(null);
  const [localResume, setLocalResume] = useState<TailoredResume | null>(session?.edited_resume ?? null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!session) return;
    api.getDiff(session.id).then(setDiff);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.id, session?.change_set]);

  useEffect(() => {
    setLocalResume(session?.edited_resume ?? null);
    setDirty(false);
  }, [session?.edited_resume]);

  const changeCount = useMemo(() => (session && diff ? buildChangeCards(session, diff).length : 0), [session, diff]);

  if (!session?.generated_resume || !session?.edited_resume) return null;

  const jobTitle = session.jd_analysis?.job_title || "this role";
  const company = session.jd_analysis?.company;

  const handleSaveEdit = async () => {
    if (localResume) await updateEditedResume(localResume);
    setDirty(false);
    setView("compare");
  };

  return (
    <div className="space-y-6 pt-4">
      {view !== "edit" && view !== "changes" && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              {view === "preview" ? "Final preview" : "Your tailored resume is ready"}
            </h1>
            <p className="text-sm text-slate-500">
              {view === "preview"
                ? "This is how your resume will look when exported."
                : `Built for the ${jobTitle} role${company ? ` at ${company}` : ""}.`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn-secondary btn-sm" onClick={() => setView("edit")}>
              <FileEdit size={13} /> Edit
            </button>
            {view === "preview" ? (
              <>
                <button
                  className="btn-secondary btn-sm"
                  onClick={() => {
                    setCompareMode("tailored");
                    setFullscreenOpen(true);
                  }}
                >
                  <Maximize2 size={13} /> Expand
                </button>
                <button className="btn-secondary btn-sm" onClick={() => setView("changes")}>
                  <Sparkles size={13} /> See Changes
                </button>
                <button className="btn-secondary btn-sm" onClick={() => api.downloadExport(session.id, "docx").catch((e) => alert(e instanceof Error ? e.message : "Download failed"))}>
                  <Download size={13} /> Export DOCX
                </button>
                <button className="btn-primary btn-sm" onClick={() => api.downloadExport(session.id, "pdf").catch((e) => alert(e instanceof Error ? e.message : "Download failed"))}>
                  <Download size={13} /> Download PDF
                </button>
              </>
            ) : (
              <>
                <button className="btn-secondary btn-sm" onClick={() => setView("preview")}>
                  <LayoutTemplate size={13} /> Preview
                </button>
                <button className="btn-secondary btn-sm" onClick={() => setView("changes")}>
                  <Sparkles size={13} /> See Changes
                </button>
                <button className="btn-primary btn-sm" onClick={() => setDownloadOpen(true)}>
                  <Download size={13} /> Download
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {(view === "compare" || view === "preview") && (
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <MiniStat
            icon={Target}
            tone="bg-brand-50 text-brand-600"
            value={session.match_analysis ? `${Math.round(session.match_analysis.overall_match_score)}%` : "—"}
            label="Overall match"
          />
          <MiniStat
            icon={Gauge}
            tone="bg-teal-50 text-teal-600"
            value={session.match_analysis ? `${Math.round(session.match_analysis.required_coverage_pct)}%` : "—"}
            label="Required coverage"
          />
          <MiniStat
            icon={ShieldCheck}
            tone="bg-accent-50 text-accent-600"
            value={session.ats_validation_generated ? `${Math.round(session.ats_validation_generated.overall_compatibility_score)}%` : "—"}
            label="ATS compatibility"
          />
        </div>
      )}

      {view === "compare" && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button className="badge border border-slate-200 bg-white text-slate-500 hover:border-slate-300" onClick={() => setView("changes")}>
              <Sparkles size={12} className="text-brand-500" /> {changeCount} improvements made &middot; <span className="text-brand-600">See Changes</span>
            </button>
            <div className="flex items-center gap-2">
              <div className="flex overflow-hidden rounded-lg border border-slate-200 text-xs font-medium">
                {(["original", "tailored", "side-by-side"] as CompareMode[]).map((m) => (
                  <button
                    key={m}
                    onClick={() => setCompareMode(m)}
                    className={`px-3 py-1.5 ${compareMode === m ? "bg-brand-600 text-white" : "bg-white text-slate-500 hover:bg-slate-50"}`}
                  >
                    {m === "side-by-side" ? "Side-by-side" : m.charAt(0).toUpperCase() + m.slice(1)}
                  </button>
                ))}
              </div>
              <button
                className="btn-secondary btn-sm"
                onClick={() => setFullscreenOpen(true)}
                title="Expand to full screen"
              >
                <Maximize2 size={13} /> Expand
              </button>
            </div>
          </div>

          {compareMode === "side-by-side" ? (
            <div className="grid gap-6 lg:grid-cols-2">
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Original resume</p>
                {session.resume_analysis && <ResumePreview resume={session.resume_analysis} scale="large" />}
              </div>
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-brand-600">Tailored resume</p>
                <ResumePreview resume={session.edited_resume} scale="large" />
              </div>
            </div>
          ) : (
            <div className="mx-auto w-full">
              <ResumePreview resume={compareMode === "original" ? session.resume_analysis! : session.edited_resume} scale="large" />
            </div>
          )}
        </>
      )}

      {view === "preview" && (
        <div className="mx-auto w-full max-w-4xl">
          <ResumePreview resume={session.edited_resume} scale="large" />
        </div>
      )}

      {view === "edit" && localResume && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Edit your resume</h1>
              <p className="text-sm text-slate-500">Fine-tune anything before exporting.</p>
            </div>
            <div className="flex gap-2">
              <button className="btn-secondary" onClick={() => setView("compare")}>
                Cancel
              </button>
              <button className="btn-primary" onClick={handleSaveEdit} disabled={loading || !dirty}>
                Save &amp; return
              </button>
            </div>
          </div>
          <ResumeEditor
            resume={localResume}
            onChange={(r) => {
              setLocalResume(r);
              setDirty(true);
            }}
            regenerating={loading}
            onRegenerateSummary={() => regenerate({ target: "summary" })}
            onRegenerateSkills={() => regenerate({ target: "skills" })}
            onRegenerateBullet={(entryIndex, bulletIndex) => regenerate({ target: "bullet", entry_index: entryIndex, bullet_index: bulletIndex })}
          />
          <div className="flex justify-end gap-2">
            <button className="btn-secondary" onClick={() => resetEdits()}>
              Restore generated version
            </button>
          </div>
        </div>
      )}

      {view === "changes" &&
        (diff ? (
          <ChangesReview session={session} diff={diff} onBack={() => setView("compare")} onOpenDownload={() => setDownloadOpen(true)} />
        ) : (
          <LoadingOverlay label="Loading changes..." />
        ))}

      {downloadOpen && <DownloadModal sessionId={session.id} onClose={() => setDownloadOpen(false)} />}

      {fullscreenOpen && (
        <FullscreenCompare
          original={session.resume_analysis}
          tailored={session.edited_resume}
          mode={compareMode}
          onModeChange={setCompareMode}
          onClose={() => setFullscreenOpen(false)}
          onDownload={() => setDownloadOpen(true)}
        />
      )}
    </div>
  );
}

function MiniStat({ icon: Icon, tone, value, label }: { icon: typeof Target; tone: string; value: string; label: string }) {
  return (
    <div className="card flex items-center gap-3 px-3 py-3 sm:px-4">
      <span className={`icon-badge shrink-0 ${tone}`}>
        <Icon size={15} />
      </span>
      <div className="min-w-0">
        <p className="text-lg font-bold leading-tight text-slate-800">{value}</p>
        <p className="truncate text-[11px] text-slate-400">{label}</p>
      </div>
    </div>
  );
}
