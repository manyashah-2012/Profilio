export type UserCategory = 'Student' | 'Developer' | 'Professional' | 'Other';
export type AgeBand = 'Under 18' | '18+';
export type UserRole = 'user' | 'admin';

export interface Profile {
  user_id: string;
  email: string;
  display_name: string;
  email_verified: boolean;
  user_category: UserCategory | null;
  age_band: AgeBand | null;
  role: UserRole;
  created_at: string;
  updated_at: string;
}

export type ProjectLinkType =
  | 'GitHub'
  | 'Render'
  | 'Live website'
  | 'Project demonstration'
  | 'YouTube video'
  | 'Other';

export interface ProjectLink {
  id: string;
  project_id: string;
  user_id: string;
  label: string;
  type: ProjectLinkType;
  url: string;
}

export interface Project {
  id: string;
  user_id: string;
  title: string;
  description: string;
  role_contribution: string;
  technologies: string;
  category: string;
  year: string;
  media_mime_type: string | null;
  media_original_name: string | null;
  media_signed_url: string | null;
  archived: boolean;
  links: ProjectLink[];
  created_at: string;
  updated_at: string;
}

export interface Achievement {
  id: string;
  user_id: string;
  title: string;
  description: string;
  event_organization: string;
  date_year: string;
  evidence_url: string;
  archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface Certificate {
  id: string;
  user_id: string;
  title: string;
  issuer: string;
  date_year: string;
  original_filename: string;
  mime_type: string;
  file_size: number;
  signed_url: string | null;
  archived: boolean;
  created_at: string;
  updated_at: string;
}

export type PortfolioTemplate =
  | 'Modern Minimal'
  | 'Professional Classic'
  | 'Creative Portfolio'
  | 'Student Portfolio'
  | 'Developer Portfolio'
  | 'Project Showcase';

export type ResumeTemplate =
  | 'Modern Professional'
  | 'Minimal Classic'
  | 'Student Resume'
  | 'Developer Resume'
  | 'Creative Resume';

export interface EducationItem {
  id: string;
  institution: string;
  course_class: string;
  qualification: string;
  year_duration: string;
}

export interface ExperienceItem {
  id: string;
  role: string;
  organization: string;
  duration: string;
  description: string;
}

export interface OptionalSectionItem {
  id: string;
  heading:
    | 'Leadership'
    | 'Volunteering'
    | 'Extracurricular Activities'
    | 'Languages'
    | 'Workshops'
    | 'Training'
    | 'Publications'
    | 'Presentations';
  content: string;
}

export type PortfolioSectionKey = 'about' | 'projects' | 'achievements' | 'certificates';

export type ResumeSectionKey =
  | 'summary'
  | 'education'
  | 'experience'
  | 'projects'
  | 'skills'
  | 'achievements'
  | 'certificates'
  | 'optional';

export interface PortfolioPayload {
  display_name: string;
  tagline: string;
  about_text: string;
  include_email: boolean;
  contact_phone: string;
  contact_location: string;
  contact_website: string;
  contact_linkedin: string;
  contact_github: string;
  selected_project_ids: string[];
  selected_achievement_ids: string[];
  selected_certificate_ids: string[];
  section_order: PortfolioSectionKey[];
  include_certificate_images: boolean;
}

export interface ResumePayload {
  display_name: string;
  headline: string;
  summary: string;
  include_email: boolean;
  contact_phone: string;
  contact_location: string;
  contact_website: string;
  contact_linkedin: string;
  contact_github: string;
  education: EducationItem[];
  experience: ExperienceItem[];
  skills: string[];
  selected_project_ids: string[];
  selected_achievement_ids: string[];
  selected_certificate_ids: string[];
  optional_sections: OptionalSectionItem[];
  section_order: ResumeSectionKey[];
}

export interface SavedDocument {
  id: string;
  user_id: string;
  doc_type: 'portfolio' | 'resume';
  title: string;
  template: PortfolioTemplate | ResumeTemplate;
  payload: PortfolioPayload | ResumePayload;
  created_at: string;
  updated_at: string;
}

export interface AdminAuditLog {
  id: string;
  actor_user_id: string;
  actor_email: string;
  action: string;
  target_type: string;
  target_id: string;
  details: string;
  created_at: string;
}

export interface WorkspaceSnapshot {
  projects: Project[];
  achievements: Achievement[];
  certificates: Certificate[];
  documents: SavedDocument[];
}

export type LegalPageKey = 'about' | 'contact';

export type AppView =
  | 'landing'
  | 'auth'
  | 'onboarding'
  | 'dashboard'
  | 'my-projects'
  | 'portfolio-builder'
  | 'resume-builder'
  | 'profile'
  | LegalPageKey;
