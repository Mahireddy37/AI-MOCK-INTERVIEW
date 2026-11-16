import { Loader2, Sparkles } from "lucide-react";
import { useEffect, useRef } from "react";

import { useSessionStore } from "@/store/sessionStore";

export default function GenerateStep({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const { session, generate, loading, error } = useSessionStore();
  const started = useRef(false);

  const alreadyGenerated = !!session?.generated_resume;

  useEffect(() => {
    if (!alreadyGenerated && !started.current) {
      started.current = true;
      generate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (alreadyGenerated) onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alreadyGenerated]);

  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center gap-4 py-20 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-50">
        {loading ? <Loader2 className="animate-spin text-brand-600" size={28} /> : <Sparkles className="text-brand-600" size={28} />}
      </div>
      <h1 className="text-xl font-semibold text-slate-900">Generating your tailored resume...</h1>
      <p className="max-w-md text-sm text-slate-500">
        Rewriting your resume to align with the job description, then double-checking every claim
        against your original resume so nothing gets fabricated.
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
                generate();
                started.current = true;
              }}
            >
              Retry generation
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
