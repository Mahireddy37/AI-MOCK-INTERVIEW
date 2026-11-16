import { FileUp } from "lucide-react";
import { useRef, useState } from "react";

import { useSessionStore } from "@/store/sessionStore";

export default function JDStep({ onNext, onBack }: { onNext: () => void; onBack: () => void }) {
  const { session, setJdText, uploadJd, loading } = useSessionStore();
  const [mode, setMode] = useState<"paste" | "upload">("paste");
  const [text, setText] = useState(session?.jd_raw_text || "");
  const inputRef = useRef<HTMLInputElement>(null);

  const handleSave = async () => {
    if (text.trim()) await setJdText(text);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Step 2 · Add the target job description</h1>
        <p className="mt-1 text-slate-500">Paste the JD text, or upload the job posting as a document.</p>
      </div>

      <div className="flex gap-2">
        <button
          onClick={() => setMode("paste")}
          className={`btn ${mode === "paste" ? "btn-primary" : "btn-secondary"}`}
        >
          Paste text
        </button>
        <button
          onClick={() => setMode("upload")}
          className={`btn ${mode === "upload" ? "btn-primary" : "btn-secondary"}`}
        >
          Upload document
        </button>
      </div>

      {mode === "paste" ? (
        <div className="card space-y-3 p-5">
          <textarea
            className="input min-h-[220px] font-mono text-xs"
            placeholder="Paste the full job description here..."
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="flex justify-end">
            <button className="btn-secondary" onClick={handleSave} disabled={!text.trim() || loading}>
              Save job description
            </button>
          </div>
        </div>
      ) : (
        <div
          onClick={() => inputRef.current?.click()}
          className="card flex cursor-pointer flex-col items-center gap-3 border-2 border-dashed border-slate-300 p-10 text-center"
        >
          <FileUp size={32} className="text-brand-500" />
          <p className="font-medium text-slate-700">Click to select a JD file (PDF or DOCX)</p>
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,.docx"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) uploadJd(file);
            }}
          />
        </div>
      )}

      {loading && <p className="text-sm text-slate-500">Processing...</p>}

      {session?.jd_raw_text && (
        <div className="card p-5">
          <p className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-400">
            Extracted job description — verify this looks correct
          </p>
          <pre className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
            {session.jd_raw_text}
          </pre>
        </div>
      )}

      <div className="flex justify-between">
        <button className="btn-ghost" onClick={onBack}>
          Back
        </button>
        <button className="btn-primary" disabled={!session?.jd_raw_text} onClick={onNext}>
          Continue to analysis
        </button>
      </div>
    </div>
  );
}
