import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";

import type { ATSValidation } from "@/types/analysis";

function ScoreRing({ score }: { score: number }) {
  const color = score >= 75 ? "text-emerald-600" : score >= 50 ? "text-amber-600" : "text-red-600";
  return (
    <div className={`flex h-20 w-20 items-center justify-center rounded-full border-4 border-current ${color}`}>
      <span className="text-xl font-bold">{Math.round(score)}</span>
    </div>
  );
}

function CheckRow({ name, passed, detail }: { name: string; passed: boolean; detail: string }) {
  return (
    <li className="flex items-start gap-2 text-sm">
      {passed ? <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600" /> : <XCircle size={16} className="mt-0.5 shrink-0 text-red-500" />}
      <span>
        <span className="font-medium text-slate-700">{name}</span>
        <span className="block text-xs text-slate-500">{detail}</span>
      </span>
    </li>
  );
}

export default function AtsPanel({ ats, label }: { ats: ATSValidation; label: string }) {
  return (
    <div className="card space-y-4 p-5">
      <div className="flex items-center gap-4">
        <ScoreRing score={ats.overall_compatibility_score} />
        <div>
          <h3 className="font-semibold text-slate-800">{label}</h3>
          <p className="text-xs text-slate-500">{ats.disclaimer}</p>
        </div>
      </div>

      <div>
        <p className="mb-1 text-xs font-semibold uppercase text-slate-400">Structure</p>
        <ul className="space-y-1">
          {ats.structure_checks.map((c) => (
            <CheckRow key={c.name} {...c} />
          ))}
        </ul>
      </div>

      <div>
        <p className="mb-1 text-xs font-semibold uppercase text-slate-400">Parseability</p>
        <ul className="space-y-1">
          {ats.parseability_checks.map((c) => (
            <CheckRow key={c.name} {...c} />
          ))}
        </ul>
      </div>

      <div>
        <p className="mb-1 text-xs font-semibold uppercase text-slate-400">Keyword coverage</p>
        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          <div className="rounded bg-slate-50 p-2">
            <p className="text-lg font-bold text-slate-800">{ats.keyword_coverage.jd_keyword_coverage_pct.toFixed(0)}%</p>
            JD keywords
          </div>
          <div className="rounded bg-slate-50 p-2">
            <p className="text-lg font-bold text-slate-800">{ats.keyword_coverage.required_keyword_coverage_pct.toFixed(0)}%</p>
            Required
          </div>
          <div className="rounded bg-slate-50 p-2">
            <p className="text-lg font-bold text-slate-800">{ats.keyword_coverage.relevant_skill_coverage_pct.toFixed(0)}%</p>
            Relevant skills
          </div>
        </div>
      </div>

      {ats.formatting_issues.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-semibold uppercase text-slate-400">Formatting notes</p>
          <ul className="space-y-1">
            {ats.formatting_issues.map((f, i) => (
              <li key={i} className="flex items-start gap-2 text-xs text-amber-700">
                <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                <span>
                  <span className="font-medium">{f.issue}:</span> {f.detail}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
