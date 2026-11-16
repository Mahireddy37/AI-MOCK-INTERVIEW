import clsx from "clsx";
import { ArrowRight } from "lucide-react";

import type { Step } from "@/store/sessionStore";

const LABELS: Record<Step, string> = {
  job: "Job",
  processing: "Resume",
  review: "Review",
};

const PILL_ORDER: Step[] = ["job", "processing", "review"];

interface StepperProps {
  currentStep: Step;
}

/** Minimal 3-pill breadcrumb: Job / Resume / Review. "Resume" has no route of its own —
 * it's shown only as a decorative middle step between the combined input page and Review. */
export default function Stepper({ currentStep }: StepperProps) {
  const activeIndex = currentStep === "review" ? 2 : 0;

  return (
    <ol className="flex items-center gap-2 text-xs">
      {PILL_ORDER.map((step, index) => (
        <li key={step} className="flex items-center gap-2">
          <span
            className={clsx(
              "flex items-center gap-1 rounded-full px-2.5 py-1 font-medium",
              index === activeIndex ? "bg-brand-50 text-brand-700" : "text-slate-400"
            )}
          >
            <span
              className={clsx("h-1.5 w-1.5 rounded-full", index === activeIndex ? "bg-brand-600" : "bg-slate-300")}
            />
            {LABELS[step]}
          </span>
          {index < PILL_ORDER.length - 1 && <ArrowRight size={12} className="text-slate-300" />}
        </li>
      ))}
    </ol>
  );
}
