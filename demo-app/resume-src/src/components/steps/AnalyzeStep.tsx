import { BrainCircuit, Loader2 } from "lucide-react";
import { useEffect, useRef } from "react";

import { useSessionStore } from "@/store/sessionStore";

export default function AnalyzeStep({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const { session, runAnalysis, loading, error } = useSessionStore();
  const started = useRef(false);

  const alreadyAnalyzed = !!(session?.resume_analysis && session?.jd_analysis && session?.match_analysis);

  useEffect(() => {
    if (!alreadyAnalyzed && !started.current) {
      started.current = true;
      runAnalysis().then(() => {
        // navigation happens after store updates step; handled by caller via onDone below
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (alreadyAnalyzed) onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alreadyAnalyzed]);

  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center gap-4 py-20 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-50">
        {loading ? <Loader2 className="animate-spin text-brand-600" size={28} /> : <BrainCircuit className="text-brand-600" size={28} />}
      </div>
      <h1 className="text-xl font-semibold text-slate-900">Analyzing your resume and the job description...</h1>
      <p className="max-w-md text-sm text-slate-500">
        We're extracting structured information from both documents and comparing them to identify
        matched, missing, and unsupported requirements. This usually takes a few seconds.
      </p>

      {error && (
        <div className="mt-4 flex flex-col items-center gap-3">
          <p className="text-sm text-red-600">{error}</p>
          <div className="flex gap-3">
            <button className="btn-secondary" onClick={onBack}>
              Back
            </button>
            <button
              className="btn-primary"
              onClick={() => {
                started.current = false;
                runAnalysis();
                started.current = true;
              }}
            >
              Retry analysis
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
