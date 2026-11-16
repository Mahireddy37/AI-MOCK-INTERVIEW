import { AlertCircle, ArrowLeft, ArrowRight, Ban, CheckCircle2, CircleDashed, Download, Sparkles } from "lucide-react";
import clsx from "clsx";
import type { ReactNode } from "react";
import { useMemo, useState } from "react";

import ResumePreview from "@/components/compare/ResumePreview";
import { applyChangeOverride, buildChangeCards, type ChangeCard } from "@/lib/changes";
import { useSessionStore } from "@/store/sessionStore";
import type { DiffResponse, MatchItem } from "@/types/analysis";
import type { SessionDetail } from "@/types/session";

const BADGE_TONE: Record<ChangeCard["badge"], string> = {
  Rewritten: "bg-slate-100 text-slate-600",
  Added: "bg-emerald-50 text-emerald-700",
  Improved: "bg-brand-50 text-brand-700",
};

function sectionsImproved(cards: ChangeCard[]): number {
  return new Set(cards.map((c) => c.section)).size;
}

export default function ChangesReview({
  session,
  diff,
  onBack,
  onOpenDownload,
}: {
  session: SessionDetail;
  diff: DiffResponse;
  onBack: () => void;
  onOpenDownload: () => void;
}) {
  const { updateEditedResume } = useSessionStore();
  const cards = useMemo(() => buildChangeCards(session, diff), [session, diff]);
  const [selectedId, setSelectedId] = useState<string | null>(cards[0]?.id ?? null);
  const [overrides, setOverrides] = useState<Record<string, "original" | "tailored">>({});

  const original = session.resume_analysis;
  const generated = session.generated_resume;
  const selected = cards.find((c) => c.id === selectedId) ?? cards[0] ?? null;

  const previewResume = useMemo(() => {
    if (!generated) return null;
    let result = generated;
    for (const card of cards) {
      const choice = overrides[card.id];
      if (choice === "original" && original) {
        result = applyChangeOverride(result, original, generated, card, "original");
      }
    }
    return result;
  }, [cards, overrides, generated, original]);

  const requirementsAddressed = session.match_analysis?.matched.length ?? 0;

  const handleChoice = async (card: ChangeCard, choice: "original" | "tailored") => {
    if (!original || !generated) return;
    const nextOverrides = { ...overrides, [card.id]: choice };
    setOverrides(nextOverrides);
    let result = generated;
    for (const c of cards) {
      const cChoice = nextOverrides[c.id];
      if (cChoice === "original") {
        result = applyChangeOverride(result, original, generated, c, "original");
      }
    }
    await updateEditedResume(result);
  };

  if (!original || !generated || !previewResume) return null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <button className="mb-1 flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-slate-600" onClick={onBack}>
            <ArrowLeft size={13} /> Back to resume
          </button>
          <h1 className="text-2xl font-bold text-slate-900">What we improved</h1>
          <p className="text-sm text-slate-500">Review the changes made to better align your resume with this role.</p>
        </div>
        <button className="btn-primary" onClick={onOpenDownload}>
          <Download size={14} /> Download
        </button>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="stat-chip">
          <span className="text-base font-bold text-slate-800">{cards.length}</span> changes
        </div>
        <div className="stat-chip">
          <span className="text-base font-bold text-slate-800">{sectionsImproved(cards)}</span> sections improved
        </div>
        <div className="stat-chip">
          <span className="text-base font-bold text-slate-800">{requirementsAddressed}</span> job requirements addressed
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-brand-100 bg-brand-50 px-4 py-3 text-sm text-brand-800">
        <Sparkles size={16} className="mt-0.5 shrink-0" />
        <div>
          <p className="font-medium">We don't add experience you don't have.</p>
          <p className="text-xs text-brand-700/80">AI suggestions are based on your existing resume and the job description. Review every change before applying.</p>
        </div>
      </div>

      {cards.length === 0 ? (
        <div className="card p-8 text-center text-sm text-slate-500">
          No meaningful wording changes were made — the tailored resume mostly reordered and reprioritized existing content.
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="max-h-[70vh] space-y-3 overflow-y-auto pr-1">
            {cards.map((card) => (
              <button
                key={card.id}
                onClick={() => setSelectedId(card.id)}
                className={clsx(
                  "w-full rounded-xl border p-4 text-left transition-colors",
                  selected?.id === card.id ? "border-brand-400 ring-1 ring-brand-300" : "border-slate-200 hover:border-slate-300"
                )}
              >
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-400">
                    {String(card.number).padStart(2, "0")} &nbsp;{card.title}
                  </span>
                  <span className={clsx("badge", BADGE_TONE[card.badge])}>{card.badge}</span>
                </div>
                <p className="text-xs text-slate-400 line-through">{truncate(card.original, 90)}</p>
                <p className="flex items-start gap-1 text-xs text-slate-700">
                  <ArrowRight size={11} className="mt-0.5 shrink-0 text-slate-400" />
                  {truncate(card.tailored, 90)}
                </p>
                {card.why && <p className="mt-1.5 text-xs text-slate-400">Why: {card.why}</p>}
              </button>
            ))}
          </div>

          <div className="space-y-4">
            {selected && (
              <div className="card p-4">
                <div className="mb-3 flex items-center justify-between">
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
                    <Sparkles size={14} className="text-brand-500" /> {selected.title}
                  </p>
                  <div className="flex overflow-hidden rounded-lg border border-slate-200">
                    <button
                      className={clsx(
                        "px-3 py-1.5 text-xs font-medium",
                        (overrides[selected.id] ?? "tailored") === "original" ? "bg-slate-100 text-slate-700" : "bg-white text-slate-500"
                      )}
                      onClick={() => handleChoice(selected, "original")}
                    >
                      Keep original
                    </button>
                    <button
                      className={clsx(
                        "flex items-center gap-1 px-3 py-1.5 text-xs font-medium",
                        (overrides[selected.id] ?? "tailored") === "tailored" ? "bg-brand-600 text-white" : "bg-white text-slate-500"
                      )}
                      onClick={() => handleChoice(selected, "tailored")}
                    >
                      <CheckCircle2 size={12} /> Keep change
                    </button>
                  </div>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="rounded-lg bg-slate-50 p-3">
                    <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">Original</p>
                    <p className="text-xs text-slate-600">{selected.original}</p>
                  </div>
                  <div className="rounded-lg bg-brand-50 p-3">
                    <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-brand-500">AI version</p>
                    <p className="text-xs text-brand-800">{selected.tailored}</p>
                  </div>
                </div>
              </div>
            )}

            <ResumePreview
              resume={previewResume}
              highlight={selected ? { section: selected.section, entryLabel: selected.entryLabel } : undefined}
            />
          </div>
        </div>
      )}

      {session.match_analysis && <RequirementCoverage match={session.match_analysis} />}
    </div>
  );
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

function RequirementCoverage({ match }: { match: NonNullable<SessionDetail["match_analysis"]> }) {
  return (
    <details className="card p-5">
      <summary className="cursor-pointer text-sm font-semibold text-slate-800">Job requirement coverage</summary>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MatchList title="Matched" items={match.matched} icon={<CheckCircle2 size={14} />} tone="text-emerald-700" />
        <MatchList title="Partially matched" items={match.partially_matched} icon={<CircleDashed size={14} />} tone="text-amber-700" />
        <MatchList title="Missing" items={match.missing} icon={<AlertCircle size={14} />} tone="text-slate-600" />
        <MatchList title="Unsupported (not added)" items={match.unsupported} icon={<Ban size={14} />} tone="text-red-600" />
      </div>
    </details>
  );
}

function MatchList({ title, items, icon, tone }: { title: string; items: MatchItem[]; icon: ReactNode; tone: string }) {
  return (
    <div>
      <p className={clsx("mb-2 flex items-center gap-1.5 text-xs font-semibold", tone)}>
        {icon} {title} <span className="text-slate-400">({items.length})</span>
      </p>
      <ul className="space-y-1">
        {items.slice(0, 6).map((item, i) => (
          <li key={i} className="text-xs text-slate-500">
            {item.requirement}
          </li>
        ))}
        {items.length === 0 && <li className="text-xs text-slate-300">None</li>}
      </ul>
    </div>
  );
}
