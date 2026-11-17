import { Check, FileSearch, Loader2, ShieldCheck, Sparkles, Wand2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { useSessionStore } from "@/store/sessionStore";

type Stage = "analyze" | "generate" | "finalize" | "done";

const STAGE_INFO: { key: Stage; label: string; detail: string; icon: typeof FileSearch }[] = [
  {
    key: "analyze",
    label: "Reading the role",
    detail: "Extracting requirements from the JD and matching them against your resume.",
    icon: FileSearch,
  },
  {
    key: "generate",
    label: "Reworking relevant experience",
    detail: "Rewriting bullets and your summary using only what's already in your resume.",
    icon: Wand2,
  },
  {
    key: "finalize",
    label: "Formatting your resume",
    detail: "Running a factuality check and scoring ATS compatibility.",
    icon: ShieldCheck,
  },
];

const TIPS = [
  "Tailoring reorders and rephrases — it never invents an employer, title, or skill.",
  "Every claim in the rewrite is cross-checked against your original resume afterward.",
  "You'll be able to accept or reject each individual change before exporting.",
  "The ATS score is a heuristic, not a guarantee of how any one vendor's system will parse it.",
];

function currentStage(session: ReturnType<typeof useSessionStore.getState>["session"]): Stage {
  if (!session) return "analyze";
  if (!session.resume_analysis || !session.jd_analysis || !session.match_analysis) return "analyze";
  if (!session.generated_resume) return "generate";
  return "finalize";
}

export default function ProcessingStep({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const { session, error, runAnalysis, generate } = useSessionStore();
  const [stage, setStage] = useState<Stage>(currentStage(session));
  const [tipIndex, setTipIndex] = useState(0);

  useEffect(() => {
    const next = currentStage(session);
    setStage(next);
    if (next === "finalize") {
      const t = setTimeout(() => {
        setStage("done");
        onDone();
      }, 700);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.resume_analysis, session?.generated_resume]);

  // The pipeline is started here (not only from the job form), so a session that already has a resume
  // and a job description - sample data, or one reopened from the dashboard - actually runs.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const s = useSessionStore.getState().session;
    if (!s || s.generated_resume) return;
    (async () => {
      if (!s.resume_analysis || !s.jd_analysis || !s.match_analysis) await runAnalysis();
      if (!useSessionStore.getState().error) await generate();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const t = setInterval(() => setTipIndex((i) => (i + 1) % TIPS.length), 4000);
    return () => clearInterval(t);
  }, []);

  const stageIndex = STAGE_INFO.findIndex((s) => s.key === stage);
  const progressPct = stage === "done" ? 100 : Math.round(((stageIndex + 0.5) / STAGE_INFO.length) * 100);

  const handleRetry = async () => {
    if (!session?.resume_analysis) {
      await runAnalysis();
      // If analysis failed, stop here so the real error stays visible (generating without it would
      // just replace it with a misleading "Run analysis before generating" message).
      if (useSessionStore.getState().error) return;
    }
    await generate();
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6 pt-8">
      <div>
        <span className="badge mb-3 border border-brand-100 bg-white text-brand-600 shadow-sm">
          <Sparkles size={12} /> Step 2 of 3
        </span>
        <h1 className="text-2xl font-bold text-slate-900">Tailor your resume for your next application</h1>
        <p className="mt-1 text-slate-500">
          We'll reshape the content around what the employer is actually looking for — without
          inventing experience.
        </p>
      </div>

      <div className="card p-6">
        <div className="mb-1 flex items-center justify-between">
          <p className="font-semibold text-slate-800">Building your tailored resume</p>
          <span className="text-xs font-medium text-brand-600">{progressPct}%</span>
        </div>
        <div className="mb-5 h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-gradient-to-r from-brand-400 to-brand-600 transition-all duration-700"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <ul className="space-y-3">
          {STAGE_INFO.map((s, i) => {
            const done = i < stageIndex || stage === "done";
            const active = i === stageIndex && stage !== "done";
            return (
              <li
                key={s.key}
                className={`flex items-start gap-3 rounded-xl border p-3 transition-colors ${
                  active ? "border-brand-200 bg-brand-50/60" : "border-transparent"
                }`}
              >
                <span
                  className={`icon-badge shrink-0 ${
                    done ? "bg-emerald-50 text-emerald-600" : active ? "bg-brand-100 text-brand-600" : "bg-slate-100 text-slate-400"
                  }`}
                >
                  {done ? <Check size={16} /> : active ? <Loader2 size={16} className="animate-spin" /> : <s.icon size={16} />}
                </span>
                <div>
                  <p className={`text-sm font-medium ${done || active ? "text-slate-800" : "text-slate-400"}`}>{s.label}</p>
                  <p className="text-xs text-slate-400">{s.detail}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="flex items-center gap-2.5 rounded-xl border border-dashed border-slate-200 bg-white/60 px-4 py-3">
        <span className="icon-badge h-7 w-7 shrink-0 bg-accent-50 text-accent-600">
          <Sparkles size={13} />
        </span>
        <p className="text-xs text-slate-500">{TIPS[tipIndex]}</p>
      </div>

      {error && (
        <div className="card space-y-3 p-6 text-center">
          <p className="text-sm text-red-600">{error}</p>
          <div className="flex justify-center gap-3">
            <button className="btn-secondary" onClick={onBack}>
              Back
            </button>
            <button className="btn-primary" onClick={handleRetry}>
              Retry
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
