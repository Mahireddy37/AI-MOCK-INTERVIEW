import { AlertTriangle, CheckCircle2, RotateCcw, Save } from "lucide-react";
import { useEffect, useState } from "react";

import ResumeEditor from "@/components/editor/ResumeEditor";
import { useSessionStore } from "@/store/sessionStore";
import type { TailoredResume } from "@/types/resume";

export default function EditStep({ onNext, onBack }: { onNext: () => void; onBack: () => void }) {
  const { session, updateEditedResume, resetEdits, regenerate, loading } = useSessionStore();
  const [local, setLocal] = useState<TailoredResume | null>(session?.edited_resume || null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    setLocal(session?.edited_resume || null);
    setDirty(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.edited_resume]);

  if (!local) return null;

  const factuality = session?.factuality_report;
  const removedClaims = factuality?.flagged_claims.filter((c) => c.auto_removed) || [];
  const flaggedOnly = factuality?.flagged_claims.filter((c) => !c.auto_removed) || [];

  const handleChange = (resume: TailoredResume) => {
    setLocal(resume);
    setDirty(true);
  };

  const handleSave = async () => {
    await updateEditedResume(local);
    setDirty(false);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Step 6 · Review & edit</h1>
          <p className="mt-1 text-slate-500">Fine-tune the generated resume before comparing and exporting.</p>
        </div>
        <div className="flex gap-2">
          <button className="btn-secondary" onClick={() => resetEdits()} disabled={loading}>
            <RotateCcw size={14} /> Restore generated version
          </button>
          <button className="btn-primary" onClick={handleSave} disabled={!dirty || loading}>
            <Save size={14} /> Save changes
          </button>
        </div>
      </div>

      {factuality && (
        <div className="card p-4">
          {factuality.is_clean ? (
            <div className="flex items-center gap-2 text-sm text-emerald-700">
              <CheckCircle2 size={16} /> No unsupported claims detected — everything traces back to your original resume.
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-medium text-amber-700">
                <AlertTriangle size={16} /> Factuality check found {factuality.flagged_claims.length} item(s) needing attention
              </div>
              {removedClaims.length > 0 && (
                <p className="text-xs text-slate-500">
                  Automatically removed (no support found in your original resume): {removedClaims.map((c) => c.text).join("; ")}
                </p>
              )}
              {flaggedOnly.length > 0 && (
                <ul className="list-inside list-disc text-xs text-slate-500">
                  {flaggedOnly.map((c, i) => (
                    <li key={i}>
                      <span className="font-medium">{c.claim_type}:</span> "{c.text}" — {c.reason}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      <ResumeEditor
        resume={local}
        onChange={handleChange}
        regenerating={loading}
        onRegenerateSummary={() => regenerate({ target: "summary" })}
        onRegenerateSkills={() => regenerate({ target: "skills" })}
        onRegenerateBullet={(entryIndex, bulletIndex) => regenerate({ target: "bullet", entry_index: entryIndex, bullet_index: bulletIndex })}
      />

      <div className="flex justify-between pb-10">
        <button className="btn-ghost" onClick={onBack}>
          Back to analysis
        </button>
        <button
          className="btn-primary"
          onClick={async () => {
            if (dirty) await handleSave();
            onNext();
          }}
        >
          Continue to comparison
        </button>
      </div>
    </div>
  );
}
