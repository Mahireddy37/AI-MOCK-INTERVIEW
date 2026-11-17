import {
  ArrowRight,
  FileSearch,
  FileText,
  FolderOpen,
  Layers,
  Plus,
  Sparkles,
  SplitSquareHorizontal,
  Trash2,
  UploadCloud,
  Wand2,
} from "lucide-react";
import type { MouseEvent } from "react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import { api, ApiError } from "@/api/client";
import type { SessionSummary } from "@/types/session";

const STATUS_LABEL: Record<string, string> = {
  draft: "Draft",
  analyzed: "Analyzed",
  generated: "Generated",
  edited: "Edited",
};

const STATUS_TONE: Record<string, string> = {
  draft: "bg-slate-100 text-slate-500",
  analyzed: "bg-amber-50 text-amber-700",
  generated: "bg-emerald-50 text-emerald-700",
  edited: "bg-brand-50 text-brand-700",
};

const STEPS = [
  {
    icon: UploadCloud,
    tone: "bg-brand-50 text-brand-600",
    title: "Upload & paste",
    body: "Drop in your resume and the job description you're targeting.",
  },
  {
    icon: FileSearch,
    tone: "bg-teal-50 text-teal-600",
    title: "We analyze the fit",
    body: "Matched, partially matched, missing, and unsupported requirements — clearly labeled.",
  },
  {
    icon: Wand2,
    tone: "bg-accent-50 text-accent-600",
    title: "Tailored, not invented",
    body: "A rewrite grounded entirely in what's already in your resume — nothing fabricated.",
  },
];

/** Turn an API failure into a message the user can act on (instead of failing silently). */
function describeError(e: unknown): string {
  if (e instanceof ApiError && (e.status === 404 || e.status === 405)) {
    return `The Resume Builder service isn't available on the server right now (error ${e.status}). Please contact the administrator.`;
  }
  if (e instanceof ApiError && e.status === 401) return "Your session has expired. Please sign out and sign in again.";
  if (e instanceof TypeError) return "Could not reach the server. Check your connection and try again.";
  return e instanceof Error && e.message ? e.message : "Something went wrong. Please try again.";
}

export default function DashboardPage() {
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  const load = async () => {
    setLoading(true);
    try {
      setSessions(await api.listSessions());
    } catch (e) {
      setError(describeError(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const stats = useMemo(() => {
    const generated = sessions.filter((s) => s.status === "generated" || s.status === "edited").length;
    const inProgress = sessions.length - generated;
    return { total: sessions.length, generated, inProgress };
  }, [sessions]);

  const handleNew = async () => {
    setCreating(true);
    setError(null);
    try {
      const session = await api.createSession();
      navigate(`/session/${session.id}/job`);
    } catch (e) {
      setError(describeError(e));
    } finally {
      setCreating(false);
    }
  };

  const handleDemo = async () => {
    setCreating(true);
    setError(null);
    try {
      const session = await api.createDemoSession();
      navigate(`/session/${session.id}/job`);
    } catch (e) {
      setError(describeError(e));
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: string, event: MouseEvent) => {
    event.stopPropagation();
    await api.deleteSession(id);
    setSessions((prev) => prev.filter((s) => s.id !== id));
  };

  return (
    <div className="relative min-h-screen bg-slate-50">
      <div className="page-backdrop" />

      <header className="relative z-10 flex items-center px-6 py-6">
        <div className="mx-auto flex w-full max-w-5xl items-center gap-2 text-sm font-semibold text-slate-700">
          <span className="icon-badge bg-brand-600 text-white shadow-sm shadow-brand-200">
            <FileText size={16} />
          </span>
          ATS Resume Tailor
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-5xl px-6 pb-20">
        <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr] lg:items-start">
          <div>
            <span className="badge mb-3 border border-brand-100 bg-white text-brand-600 shadow-sm">
              <Sparkles size={12} /> Factually grounded, AI-tailored
            </span>
            <h1 className="text-3xl font-bold leading-tight text-slate-900 sm:text-4xl">
              Let's get you your next resume.
            </h1>
            <p className="mt-2 max-w-xl text-slate-500">
              Upload your resume and a target job description. We'll analyze the fit, generate an
              ATS-optimized rewrite grounded entirely in your real experience, and show you exactly
              what changed and why.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <button onClick={handleNew} disabled={creating} className="btn-primary shadow-sm shadow-brand-200">
                <Plus size={16} /> New tailoring session
              </button>
              <button onClick={handleDemo} disabled={creating} className="btn-secondary">
                <Sparkles size={16} /> Try with sample data
              </button>
            </div>
            {error && (
              <div role="alert" className="mt-4 max-w-xl rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 lg:gap-3">
            <StatTile icon={Layers} value={stats.total} label="Sessions" tone="text-brand-600 bg-brand-50" />
            <StatTile icon={SplitSquareHorizontal} value={stats.inProgress} label="In progress" tone="text-amber-600 bg-amber-50" />
            <StatTile icon={Sparkles} value={stats.generated} label="Tailored" tone="text-emerald-600 bg-emerald-50" />
          </div>
        </div>

        <div className="my-10 grid gap-3 sm:grid-cols-3">
          {STEPS.map((s, i) => (
            <div key={s.title} className="card relative overflow-hidden p-4">
              <span className="absolute right-3 top-3 text-3xl font-bold text-slate-50">{`0${i + 1}`}</span>
              <span className={`icon-badge ${s.tone}`}>
                <s.icon size={16} />
              </span>
              <p className="relative mt-3 text-sm font-semibold text-slate-800">{s.title}</p>
              <p className="relative mt-1 text-xs leading-relaxed text-slate-500">{s.body}</p>
            </div>
          ))}
        </div>

        <div className="mb-4 flex items-center justify-between">
          <h2 className="section-eyebrow">
            <FolderOpen size={14} /> Previous sessions
          </h2>
        </div>

        {loading ? (
          <p className="text-sm text-slate-400">Loading sessions...</p>
        ) : sessions.length === 0 ? (
          <div className="card flex flex-col items-center gap-3 p-10 text-center">
            <span className="icon-badge h-14 w-14 bg-brand-50 text-brand-400">
              <FileText size={24} />
            </span>
            <p className="text-sm text-slate-500">No sessions yet. Start a new one above, or try the sample data.</p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {sessions.map((s) => (
              <button
                key={s.id}
                onClick={() => navigate(`/session/${s.id}/job`)}
                className="card group relative flex items-start gap-3 p-4 text-left transition-shadow hover:border-brand-200 hover:shadow-md"
              >
                <span className="icon-badge shrink-0 bg-slate-50 text-slate-400 group-hover:bg-brand-50 group-hover:text-brand-500">
                  <FileText size={16} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="pr-6 font-medium text-slate-800 line-clamp-2">{s.title}</p>
                  <p className="mt-1 truncate text-xs text-slate-400">
                    {s.resume_filename || "No resume yet"} {s.jd_job_title ? `· ${s.jd_job_title}` : ""}
                  </p>
                  <div className="mt-3 flex items-center justify-between">
                    <span className={`badge ${STATUS_TONE[s.status] ?? "bg-slate-100 text-slate-500"}`}>
                      {STATUS_LABEL[s.status] ?? s.status}
                    </span>
                    <span className="flex items-center gap-1 text-xs text-slate-400">
                      {new Date(s.updated_at).toLocaleDateString()}
                      <ArrowRight size={11} className="opacity-0 transition-opacity group-hover:opacity-100" />
                    </span>
                  </div>
                </div>
                <span
                  onClick={(e) => handleDelete(s.id, e)}
                  className="absolute right-3 top-3 hidden rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-500 group-hover:block"
                >
                  <Trash2 size={14} />
                </span>
              </button>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

function StatTile({
  icon: Icon,
  value,
  label,
  tone,
}: {
  icon: typeof Layers;
  value: number;
  label: string;
  tone: string;
}) {
  return (
    <div className="card flex flex-col items-center gap-1 px-2 py-4 text-center">
      <span className={`icon-badge ${tone}`}>
        <Icon size={15} />
      </span>
      <p className="text-xl font-bold text-slate-800">{value}</p>
      <p className="text-[11px] leading-tight text-slate-400">{label}</p>
    </div>
  );
}
