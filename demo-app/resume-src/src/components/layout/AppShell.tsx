import { AlertTriangle, ArrowLeft, Loader2, X } from "lucide-react";
import type { ReactNode } from "react";
import { Link, useParams } from "react-router-dom";

import Stepper from "@/components/layout/Stepper";
import { useSessionStore, type Step } from "@/store/sessionStore";

interface AppShellProps {
  children: ReactNode;
  /** Widen the main content area (used by the Review step so the resume preview can fill most
   * of the screen instead of being capped to the same width as the Job/Processing steps). */
  wide?: boolean;
}

export default function AppShell({ children, wide = false }: AppShellProps) {
  const { step } = useParams();
  const { loading, error, clearError } = useSessionStore();

  return (
    <div className="relative min-h-[70vh] overflow-hidden rounded-2xl bg-slate-50">
      <div className="page-backdrop" />

      <header className="relative z-10 flex items-center justify-center px-4 py-6">
        <Link
          to="/"
          className="absolute left-4 top-6 flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-slate-600"
        >
          <ArrowLeft size={14} />
          Dashboard
        </Link>
        <Stepper currentStep={(step as Step) || "job"} />
      </header>

      {loading && (
        <div className="relative z-10 mx-auto h-0.5 max-w-6xl overflow-hidden rounded-full bg-brand-100">
          <div className="h-full w-1/3 animate-[loading_1.2s_ease-in-out_infinite] rounded-full bg-brand-600" />
        </div>
      )}

      {error && (
        <div className="relative z-10 mx-auto mt-4 flex max-w-5xl items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <p className="flex-1">{error}</p>
          <button onClick={clearError} className="text-red-500 hover:text-red-700">
            <X size={16} />
          </button>
        </div>
      )}

      <main className={`relative z-10 mx-auto px-4 pb-16 pt-2 ${wide ? "w-[80vw] max-w-[1600px]" : "max-w-5xl"}`}>{children}</main>

      <style>{`
        @keyframes loading {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(300%); }
        }
      `}</style>
    </div>
  );
}

export function LoadingOverlay({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-24 text-slate-500">
      <Loader2 className="animate-spin text-brand-600" size={32} />
      <p className="text-sm">{label}</p>
    </div>
  );
}
