import type { ATSValidation, ChangeSet, FactualityReport, MatchAnalysis } from "./analysis";
import type { JDAnalysis } from "./jd";
import type { ResumeAnalysis, TailoredResume } from "./resume";

export interface SessionSummary {
  id: string;
  title: string;
  status: string;
  created_at: string;
  updated_at: string;
  resume_filename: string | null;
  jd_job_title: string | null;
}

export interface ResumeExtractionMeta {
  quality: "empty" | "poor" | "fair" | "good";
  warnings: string[];
  page_or_paragraph_count?: number;
  stored_as?: string;
  source?: string;
}

export interface SessionDetail {
  id: string;
  title: string;
  status: string;
  created_at: string;
  updated_at: string;

  resume_filename: string | null;
  resume_raw_text: string | null;
  resume_extraction_meta: ResumeExtractionMeta | null;

  jd_source: "pasted" | "uploaded" | null;
  jd_filename: string | null;
  jd_raw_text: string | null;

  resume_analysis: ResumeAnalysis | null;
  jd_analysis: JDAnalysis | null;
  match_analysis: MatchAnalysis | null;

  generated_resume: TailoredResume | null;
  edited_resume: TailoredResume | null;
  change_set: ChangeSet | null;
  factuality_report: FactualityReport | null;

  ats_validation_original: ATSValidation | null;
  ats_validation_generated: ATSValidation | null;
}
