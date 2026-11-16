import { ArrowRight, Minus, Repeat } from "lucide-react";

import type { KeywordChangeSet } from "@/types/analysis";

const STATUS_LABEL: Record<string, string> = {
  directly_supported: "Directly supported by your resume",
  terminology_normalization: "Terminology rephrasing of existing experience",
  not_added_unsupported: "Not added — unsupported by your resume",
};

export default function KeywordChanges({ changes }: { changes: KeywordChangeSet }) {
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="card p-4">
        <h3 className="mb-3 flex items-center gap-2 font-medium text-emerald-700">
          <ArrowRight size={16} /> Added ({changes.added.length})
        </h3>
        <ul className="space-y-2">
          {changes.added.map((k, i) => (
            <li key={i} className="text-sm">
              <span className="badge bg-emerald-50 text-emerald-700">{k.keyword}</span>
              <p className="mt-0.5 text-xs text-slate-500">{STATUS_LABEL[k.status]}</p>
            </li>
          ))}
          {changes.added.length === 0 && <p className="text-xs text-slate-400">No new keywords introduced.</p>}
        </ul>
      </div>

      <div className="card p-4">
        <h3 className="mb-3 flex items-center gap-2 font-medium text-slate-700">
          <Repeat size={16} /> Retained ({changes.retained.length})
        </h3>
        <div className="flex flex-wrap gap-1.5">
          {changes.retained.map((k, i) => (
            <span key={i} className="badge bg-slate-100 text-slate-600">
              {k}
            </span>
          ))}
          {changes.retained.length === 0 && <p className="text-xs text-slate-400">Nothing to show.</p>}
        </div>
      </div>

      <div className="card p-4">
        <h3 className="mb-3 flex items-center gap-2 font-medium text-red-600">
          <Minus size={16} /> Removed ({changes.removed.length})
        </h3>
        <div className="flex flex-wrap gap-1.5">
          {changes.removed.map((k, i) => (
            <span key={i} className="badge bg-red-50 text-red-600">
              {k}
            </span>
          ))}
          {changes.removed.length === 0 && <p className="text-xs text-slate-400">Nothing removed.</p>}
        </div>
      </div>
    </div>
  );
}
