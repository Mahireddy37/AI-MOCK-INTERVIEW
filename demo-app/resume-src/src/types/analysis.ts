export type MatchCategory = "matched" | "partially_matched" | "missing" | "unsupported";
export type RequirementLevel = "required" | "preferred" | "contextual";

export interface MatchItem {
  requirement: string;
  level: RequirementLevel;
  category: MatchCategory;
  evidence: string | null;
  note: string | null;
}

export interface MatchAnalysis {
  matched: MatchItem[];
  partially_matched: MatchItem[];
  missing: MatchItem[];
  unsupported: MatchItem[];
  overall_match_score: number;
  required_coverage_pct: number;
  preferred_coverage_pct: number;
}

export type KeywordStatus = "directly_supported" | "terminology_normalization" | "not_added_unsupported";

export interface KeywordChange {
  keyword: string;
  status: KeywordStatus;
  note: string | null;
}

export interface KeywordChangeSet {
  added: KeywordChange[];
  retained: string[];
  removed: string[];
}

export interface BulletChange {
  section: string;
  entry_label: string | null;
  original: string;
  tailored: string;
  reason: string | null;
  is_meaningful: boolean;
}

export interface ChangeSet {
  summary_original: string | null;
  summary_tailored: string | null;
  summary_reason: string | null;
  bullet_changes: BulletChange[];
  keyword_changes: KeywordChangeSet;
}

export type ClaimType =
  | "employer"
  | "job_title"
  | "date"
  | "degree"
  | "certification"
  | "skill"
  | "technology"
  | "project"
  | "achievement"
  | "metric"
  | "responsibility"
  | "award";

export interface FlaggedClaim {
  claim_type: ClaimType;
  text: string;
  location: string;
  reason: string;
  auto_removed: boolean;
}

export interface FactualityReport {
  flagged_claims: FlaggedClaim[];
  is_clean: boolean;
  checked_items: number;
}

export interface StructureCheck {
  name: string;
  passed: boolean;
  detail: string;
}

export interface KeywordCoverage {
  jd_keyword_coverage_pct: number;
  required_keyword_coverage_pct: number;
  relevant_skill_coverage_pct: number;
  matched_keywords: string[];
  missing_required_keywords: string[];
}

export interface FormattingIssue {
  issue: string;
  severity: "warning" | "error";
  detail: string;
}

export interface ATSValidation {
  structure_checks: StructureCheck[];
  parseability_checks: StructureCheck[];
  keyword_coverage: KeywordCoverage;
  formatting_issues: FormattingIssue[];
  overall_compatibility_score: number;
  disclaimer: string;
}

export interface DiffToken {
  op: "equal" | "insert" | "delete";
  text: string;
}

export interface BulletDiff {
  section: string;
  entry_label: string | null;
  original: string;
  tailored: string;
  reason: string | null;
  is_meaningful: boolean;
  tokens: DiffToken[];
}

export interface SectionDiffGroup {
  section: string;
  changes: BulletDiff[];
}

export interface DiffResponse {
  bullet_diffs: BulletDiff[];
  sections: SectionDiffGroup[];
  keyword_changes: KeywordChangeSet;
}
