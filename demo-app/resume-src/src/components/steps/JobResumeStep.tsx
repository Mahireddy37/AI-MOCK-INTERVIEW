import { AlertTriangle, Briefcase, CheckCircle2, FileUp, ShieldCheck, Sparkles, UploadCloud } from "lucide-react";
import { useRef, useState } from "react";

import { useSessionStore } from "@/store/sessionStore";

const SAMPLE_JD = `AI Developer — Fictional Company: Northstar Analytics Inc.

About the role
Northstar Analytics is hiring an AI Developer to build and ship LLM-powered features across our product suite, from prototyping to production.

Required Qualifications
- 3+ years of professional software engineering experience, with at least 1+ year working directly with LLMs or applied ML.
- Strong Python skills; experience building and consuming REST APIs.
- Hands-on experience with at least one major LLM provider API (OpenAI, Anthropic, or similar).
- Experience with prompt engineering and structured output validation (e.g. JSON schema, Pydantic).
- Familiarity with vector databases or retrieval-augmented generation (RAG) patterns.

Preferred Qualifications
- Experience fine-tuning or evaluating LLMs.
- Familiarity with LangChain, LlamaIndex, or similar orchestration frameworks.
- Experience with Docker and cloud deployment (AWS, GCP, or Azure).
- Exposure to MLOps practices (model versioning, monitoring, evaluation pipelines).

Responsibilities
- Design and implement AI-powered features end-to-end, from prompt design to production API.
- Build evaluation harnesses to catch regressions in model output quality.
- Collaborate with product and design to scope what is feasible with current LLM capabilities.
- Own reliability and cost/latency tradeoffs for AI-powered endpoints.
- Stay current with the LLM tooling landscape and bring in new techniques as they mature.

This is a mid-level individual contributor role reporting to the Head of Engineering.`;

const QUALITY_COPY: Record<string, { label: string; tone: string }> = {
  good: { label: "Extracted cleanly.", tone: "text-emerald-700 bg-emerald-50 border-emerald-200" },
  fair: { label: "Extraction is a little thin — double-check below.", tone: "text-amber-700 bg-amber-50 border-amber-200" },
  poor: { label: "Extraction quality looks poor — review carefully.", tone: "text-red-700 bg-red-50 border-red-200" },
  empty: { label: "No text could be extracted from this file.", tone: "text-red-700 bg-red-50 border-red-200" },
};

export default function JobResumeStep({ onNext }: { onNext: () => void }) {
  const { session, uploadResume, uploadJd, setJdText, loading } = useSessionStore();
  const resumeInputRef = useRef<HTMLInputElement>(null);
  const jdFileInputRef = useRef<HTMLInputElement>(null);
  const [jdText, setJdTextLocal] = useState(session?.jd_raw_text || "");
  const [dragOver, setDragOver] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const meta = session?.resume_extraction_meta;
  const quality = meta?.quality ? QUALITY_COPY[meta.quality] : null;

  const handleResumeFile = async (file: File) => {
    await uploadResume(file);
  };

  const handleUseSample = () => {
    setJdTextLocal(SAMPLE_JD);
  };

  const canSubmit = !!session?.resume_raw_text && jdText.trim().length > 0 && !submitting && !loading;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      if (jdText.trim() !== (session?.jd_raw_text || "").trim()) {
        await setJdText(jdText);
      }
      onNext(); // ProcessingStep starts the analysis + generation pipeline
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-6 pt-8">
      <div>
        <span className="badge mb-3 border border-brand-100 bg-white text-brand-600 shadow-sm">
          <Sparkles size={12} /> Step 1 of 3
        </span>
        <h1 className="text-3xl font-bold text-slate-900">Let's build your next resume.</h1>
        <p className="mt-1 text-slate-500">Start with the job description and the resume you already have.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <TipCard icon={Briefcase} tone="bg-brand-50 text-brand-600" text="Paste the full JD — more context means better matching." />
        <TipCard icon={ShieldCheck} tone="bg-teal-50 text-teal-600" text="Nothing is fabricated — every rewrite traces back to your resume." />
        <TipCard icon={FileUp} tone="bg-accent-50 text-accent-600" text="PDF or DOCX, up to 10MB — we'll show you exactly what we read." />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="card p-5">
          <p className="section-eyebrow">
            <Briefcase size={12} /> Job description
          </p>
          <p className="mb-3 mt-1 text-sm text-slate-500">What are they looking for?</p>
          <textarea
            className="input min-h-[260px] resize-none text-sm"
            placeholder="Paste the job description here..."
            value={jdText}
            onChange={(e) => setJdTextLocal(e.target.value)}
          />
          <div className="mt-2 flex items-center justify-between text-xs text-slate-400">
            <span>{jdText.length} characters</span>
            <div className="flex gap-3">
              <button className="text-brand-600 hover:underline" onClick={() => jdFileInputRef.current?.click()}>
                Upload a document instead
              </button>
              <button className="text-brand-600 hover:underline" onClick={handleUseSample}>
                Use sample role
              </button>
            </div>
          </div>
          <input
            ref={jdFileInputRef}
            type="file"
            accept=".pdf,.docx"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) uploadJd(file).then(() => setJdTextLocal(useSessionStore.getState().session?.jd_raw_text || ""));
            }}
          />
        </div>

        <div className="card p-5">
          <p className="section-eyebrow">
            <FileUp size={12} /> Current resume
          </p>
          <p className="mb-3 mt-1 text-sm text-slate-500">Start with the resume you already have.</p>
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
              if (file) handleResumeFile(file);
            }}
            onClick={() => resumeInputRef.current?.click()}
            className={`flex min-h-[260px] cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed text-center transition-colors ${
              dragOver ? "border-brand-500 bg-brand-50" : "border-slate-200"
            }`}
          >
            {session?.resume_filename ? (
              <div className="flex flex-col items-center gap-2 px-4">
                <FileUp size={28} className="text-brand-500" />
                <p className="text-sm font-medium text-slate-700">{session.resume_filename}</p>
                <p className="text-xs text-slate-400">Click to replace</p>
              </div>
            ) : (
              <>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50">
                  <UploadCloud size={20} className="text-brand-500" />
                </div>
                <p className="font-medium text-slate-700">Drop your resume here</p>
                <p className="text-xs text-slate-400">PDF or DOCX &middot; up to 10MB</p>
                <span className="btn-secondary btn-sm mt-1 pointer-events-none">Browse files</span>
              </>
            )}
            <input
              ref={resumeInputRef}
              type="file"
              accept=".pdf,.docx"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleResumeFile(file);
              }}
            />
          </div>

          {quality && (
            <div className={`mt-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${quality.tone}`}>
              {meta?.quality === "good" ? <CheckCircle2 size={14} className="mt-0.5 shrink-0" /> : <AlertTriangle size={14} className="mt-0.5 shrink-0" />}
              <span>{quality.label}</span>
            </div>
          )}
        </div>
      </div>

      {session?.resume_raw_text && (
        <details className="card p-5 text-sm text-slate-500">
          <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-slate-400">
            Extracted resume text — verify this looks right
          </summary>
          <pre className="mt-3 max-h-56 overflow-y-auto whitespace-pre-wrap text-xs text-slate-600">{session.resume_raw_text}</pre>
        </details>
      )}

      <div className="card flex items-center justify-between p-5">
        <p className="text-sm text-slate-500">Your resume will be tailored to this specific role.</p>
        <button className="btn-primary" disabled={!canSubmit} onClick={handleSubmit}>
          {submitting ? "Starting..." : "Generate tailored resume"}
          {!submitting && <span aria-hidden>&rarr;</span>}
        </button>
      </div>
    </div>
  );
}

function TipCard({ icon: Icon, tone, text }: { icon: typeof Briefcase; tone: string; text: string }) {
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white/70 p-3">
      <span className={`icon-badge h-7 w-7 shrink-0 ${tone}`}>
        <Icon size={13} />
      </span>
      <p className="text-xs leading-snug text-slate-500">{text}</p>
    </div>
  );
}
