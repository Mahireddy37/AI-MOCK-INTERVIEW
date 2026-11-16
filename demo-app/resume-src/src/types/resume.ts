export interface ContactInfo {
  name: string | null;
  email: string | null;
  phone: string | null;
  location: string | null;
  linkedin: string | null;
  github: string | null;
  portfolio: string | null;
}

export interface ExperienceEntry {
  title: string | null;
  company: string | null;
  location: string | null;
  start_date: string | null;
  end_date: string | null;
  is_current: boolean;
  bullets: string[];
}

export interface ProjectEntry {
  name: string | null;
  description: string | null;
  technologies: string[];
  bullets: string[];
}

export interface EducationEntry {
  degree: string | null;
  institution: string | null;
  location: string | null;
  start_date: string | null;
  end_date: string | null;
  details: string[];
}

export interface ResumeAnalysis {
  contact: ContactInfo;
  summary: string | null;
  skills: string[];
  technical_skills: string[];
  experience: ExperienceEntry[];
  projects: ProjectEntry[];
  education: EducationEntry[];
  certifications: string[];
  awards: string[];
  other_sections: Record<string, string[]>;
  extraction_warnings: string[];
}

export interface TailoredResume extends ResumeAnalysis {
  section_order: string[];
}
