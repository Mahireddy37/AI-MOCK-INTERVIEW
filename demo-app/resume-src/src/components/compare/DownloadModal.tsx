import { Download, FileText, X } from "lucide-react";

import { api } from "@/api/client";

export default function DownloadModal({ sessionId, onClose }: { sessionId: string; onClose: () => void }) {
  const download = (format: "pdf" | "docx") => {
    api.downloadExport(sessionId, format).catch((e) => alert(e instanceof Error ? e.message : "Download failed"));
  };

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-sm card p-5" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-start justify-between">
          <div>
            <h3 className="font-semibold text-slate-800">Ready to download</h3>
            <p className="text-xs text-slate-500">Your tailored resume is formatted and ready to use.</p>
          </div>
          <button className="rounded p-1 text-slate-400 hover:bg-slate-100" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between rounded-xl border border-slate-200 p-3">
            <div className="flex items-center gap-2">
              <FileText size={18} className="text-brand-600" />
              <div>
                <p className="text-sm font-medium text-slate-800">PDF</p>
                <p className="text-xs text-slate-400">Best for applications</p>
              </div>
            </div>
            <button className="btn-primary btn-sm" onClick={() => download("pdf")}>
              <Download size={12} /> Download PDF
            </button>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-200 p-3">
            <div className="flex items-center gap-2">
              <FileText size={18} className="text-brand-600" />
              <div>
                <p className="text-sm font-medium text-slate-800">DOCX</p>
                <p className="text-xs text-slate-400">Best if you want to make final edits</p>
              </div>
            </div>
            <button className="btn-secondary btn-sm" onClick={() => download("docx")}>
              <Download size={12} /> Export DOCX
            </button>
          </div>
        </div>

        <p className="mt-4 text-center text-xs text-slate-400">Your original resume remains unchanged.</p>
      </div>
    </div>
  );
}
