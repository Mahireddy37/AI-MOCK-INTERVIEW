import { useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";

import AppShell, { LoadingOverlay } from "@/components/layout/AppShell";
import JobResumeStep from "@/components/steps/JobResumeStep";
import ProcessingStep from "@/components/steps/ProcessingStep";
import ReviewStep from "@/components/steps/ReviewStep";
import { STEPS, useSessionStore, type Step } from "@/store/sessionStore";
import type { SessionDetail } from "@/types/session";

function furthestUnlockedStep(session: SessionDetail): Step {
  if (session.generated_resume) return "review";
  if (session.resume_raw_text && session.jd_raw_text) return "processing";
  return "job";
}

function maxUnlockedIndex(session: SessionDetail | null): number {
  if (!session) return 0;
  return STEPS.indexOf(furthestUnlockedStep(session));
}

export default function SessionPage() {
  const { sessionId, step } = useParams();
  const navigate = useNavigate();
  const { session, loadSession } = useSessionStore();

  useEffect(() => {
    if (!sessionId) return;
    if (session?.id !== sessionId) {
      loadSession(sessionId).then(() => {
        const fresh = useSessionStore.getState().session;
        if (fresh && fresh.id === sessionId && (step as Step) === "job") {
          const target = furthestUnlockedStep(fresh);
          if (target !== "job") navigate(`/session/${sessionId}/${target}`, { replace: true });
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  if (!sessionId) return null;

  const currentStep = (step as Step) || "job";
  const currentIndex = STEPS.indexOf(currentStep);

  if (!session || session.id !== sessionId) {
    return (
      <AppShell>
        <LoadingOverlay label="Loading session..." />
      </AppShell>
    );
  }

  if (currentIndex > maxUnlockedIndex(session)) {
    navigate(`/session/${sessionId}/${STEPS[maxUnlockedIndex(session)]}`, { replace: true });
    return null;
  }

  const goTo = (s: Step) => navigate(`/session/${sessionId}/${s}`);

  return (
    <AppShell wide={currentStep === "review"}>
      {currentStep === "job" && <JobResumeStep onNext={() => goTo("processing")} />}
      {currentStep === "processing" && <ProcessingStep onDone={() => goTo("review")} onBack={() => goTo("job")} />}
      {currentStep === "review" && <ReviewStep />}
    </AppShell>
  );
}
