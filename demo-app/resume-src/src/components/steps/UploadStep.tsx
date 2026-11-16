import { AlertTriangle, CheckCircle2, FileUp, UploadCloud } from "lucide-react";
import { useRef, useState } from "react";

import { useSessionStore } from "@/store/sessionStore";

const QUALITY_COPY: Record<string, { label: string; tone: string }> = {
  good: { label: "Looks good — the text was extracted cleanly.", tone: "text-emerald-700 bg-emerald-50 border-emerald-200" },
  fair: { label: "Extraction is usable but a little thin — double-check the text below.", tone: "text-amber-700 bg-amber-50 border-amber-200" },
  poor: { label: "Extraction quality looks poor. Review carefully before continuing — the generated resume may be based on incomplete information.", tone: "text-red-700 bg-red-50 border-red-200" },
  empty: { label: "No text could be extracted from this file. Please try a different file.", tone: "text-red-700 bg-red-50 border-red-200" },
};

export default function UploadStep({ onNext }: { onNext: () => void }) {
  const { session, uploadResume, loading } = useSessionStore();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const handleFile = async (file: File) => {
    await uploadResume(file);
  };

  const meta = session?.resume_extraction_meta;
  const quality = meta?.quality ? QUALITY_COPY[meta.quality] : null;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Step 1 · Upload your resume</h1>
        <p className="mt-1 text-slate-500">We support PDF and DOCX. Your file stays on this server and is only sent to your configured AI provider for analysis.</p>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const file = e.dataTransfer.files?.[0];
          if (file) handleFile(file);
        }}
        onClick={() => inputRef.current?.click()}
        className={`card flex cursor-pointer flex-col items-center gap-3 border-2 border-dashed p-10 text-center transition-colors ${
          dragOver ? "border-brand-500 bg-brand-50" : "border-slate-300"
        }`}
      >
        <UploadCloud size={36} className="text-brand-500" />
        <p className="font-medium text-slate-700">Drag & drop your resume here, or click to browse</p>
        <p className="text-xs text-slate-400">PDF or DOCX, up to 10MB</p>
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.docx"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleFile(file);
          }}
        />
      </div>

      {loading && <p className="text-sm text-slate-500">Processing document...</p>}

      {session?.resume_filename && (
        <div className="card p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-medium text-slate-700">
              <FileUp size={16} className="text-brand-600" />
              {session.resume_filename}
            </div>
          </div>

          {quality && (
            <div className={`mt-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${quality.tone}`}>
              {meta?.quality === "good" ? <CheckCircle2 size={16} className="mt-0.5 shrink-0" /> : <AlertTriangle size={16} className="mt-0.5 shrink-0" />}
              <span>{quality.label}</span>
            </div>
          )}

          {meta?.warnings && meta.warnings.length > 0 && (
            <ul className="mt-2 list-inside list-disc text-xs text-slate-500">
              {meta.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          )}

          <p className="mb-1 mt-4 text-xs font-medium uppercase tracking-wide text-slate-400">
            Extracted content — verify this matches your resume
          </p>
          <pre className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
            {session.resume_raw_text}
          </pre>
        </div>
      )}

      <div className="flex justify-end">
        <button className="btn-primary" disabled={!session?.resume_raw_text} onClick={onNext}>
          Continue to job description
        </button>
      </div>
    </div>
  );
}
