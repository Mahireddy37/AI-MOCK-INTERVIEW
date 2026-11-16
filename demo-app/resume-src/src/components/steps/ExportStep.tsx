import { CheckCircle2, Download, FileText } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { api } from "@/api/client";
import ResumePreview from "@/components/compare/ResumePreview";
import { useSessionStore } from "@/store/sessionStore";

export default function ExportStep({ onBack }: { onBack: () => void }) {
  const { session } = useSessionStore();
  const navigate = useNavigate();

  if (!session?.edited_resume) return null;

  const download = (format: "pdf" | "docx") => {
    api.downloadExport(session.id, format).catch((e) => alert(e instanceof Error ? e.message : "Download failed"));
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-10">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Step 8 · Export your tailored resume</h1>
        <p className="mt-1 text-slate-500">Download the final version as a machine-readable, ATS-friendly document.</p>
      </div>

      <div className="card flex flex-col items-center gap-4 p-8 text-center">
        <CheckCircle2 className="text-emerald-500" size={40} />
        <p className="text-slate-600">Your tailored resume for {session.jd_analysis?.job_title || "this role"} is ready.</p>
        <div className="flex gap-3">
          <button className="btn-primary" onClick={() => download("pdf")}>
            <Download size={16} /> Download PDF
          </button>
          <button className="btn-secondary" onClick={() => download("docx")}>
            <Download size={16} /> Download DOCX
          </button>
        </div>
      </div>

      <div>
        <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase text-slate-400">
          <FileText size={14} /> Final preview
        </p>
        <ResumePreview resume={session.edited_resume} />
      </div>

      <div className="flex justify-between">
        <button className="btn-ghost" onClick={onBack}>
          Back to comparison
        </button>
        <button className="btn-secondary" onClick={() => navigate("/")}>
          Back to dashboard
        </button>
      </div>
    </div>
  );
}
