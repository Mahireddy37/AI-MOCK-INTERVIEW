import { Download, Minimize2 } from "lucide-react";
import { useEffect } from "react";

import ResumePreview from "@/components/compare/ResumePreview";
import type { ResumeAnalysis, TailoredResume } from "@/types/resume";

type CompareMode = "original" | "tailored" | "side-by-side";

interface FullscreenCompareProps {
  original: ResumeAnalysis | null;
  tailored: TailoredResume;
  mode: CompareMode;
  onModeChange: (mode: CompareMode) => void;
  onClose: () => void;
  onDownload: () => void;
}

/** Full-viewport overlay for the compare view, with larger typography and more width than the
 * inline cards — this is what "expand" opens, and it also requests real browser fullscreen so
 * the OS chrome gets out of the way too (falls back gracefully if that's blocked). */
export default function FullscreenCompare({ original, tailored, mode, onModeChange, onClose, onDownload }: FullscreenCompareProps) {
  useEffect(() => {
    document.documentElement.requestFullscreen?.().catch(() => {
      // Fullscreen can be blocked (permissions, embedded contexts) — the overlay still works.
    });

    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) onClose();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener("keydown", handleKeyDown);
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-slate-50">
      <div className="page-backdrop" />

      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white/80 px-6 py-3 backdrop-blur">
        <button className="btn-ghost btn-sm" onClick={onClose}>
          <Minimize2 size={13} /> Exit full screen
        </button>

        <div className="flex overflow-hidden rounded-lg border border-slate-200 text-xs font-medium">
          {(["original", "tailored", "side-by-side"] as CompareMode[]).map((m) => (
            <button
              key={m}
              onClick={() => onModeChange(m)}
              className={`px-3 py-1.5 ${mode === m ? "bg-brand-600 text-white" : "bg-white text-slate-500 hover:bg-slate-50"}`}
            >
              {m === "side-by-side" ? "Side-by-side" : m.charAt(0).toUpperCase() + m.slice(1)}
            </button>
          ))}
        </div>

        <button className="btn-primary btn-sm" onClick={onDownload}>
          <Download size={13} /> Download
        </button>
      </div>

      <div className="relative z-10 flex-1 overflow-y-auto px-6 py-6">
        {mode === "side-by-side" ? (
          <div className="mx-auto grid max-w-[1600px] gap-6 lg:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Original resume</p>
              {original && <ResumePreview resume={original} scale="large" />}
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-brand-600">Tailored resume</p>
              <ResumePreview resume={tailored} scale="large" />
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-4xl">
            <ResumePreview resume={mode === "original" ? original! : tailored} scale="large" />
          </div>
        )}
      </div>
    </div>
  );
}
