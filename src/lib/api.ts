import type {
  Achievement,
  AgeBand,
  Certificate,
  PortfolioPayload,
  PortfolioTemplate,
  Profile,
  Project,
  ProjectLinkType,
  ResumePayload,
  ResumeTemplate,
  SavedDocument,
  UserCategory,
  WorkspaceSnapshot,
} from '../types/proflio.ts';

let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'Proflio',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (inMemoryToken) {
    headers['Authorization'] = `Bearer ${inMemoryToken}`;
  }

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      data?.error || 'Something went wrong. Please try again.',
      res.status,
      data?.code
    );
  }
  return data as T;
}

export interface AuthResponse {
  token: string;
  profile: Profile;
}

export interface MediaPayload {
  base64: string;
  mime_type: string;
  original_filename: string;
}

export interface ProjectInput {
  title: string;
  description: string;
  role_contribution: string;
  technologies: string;
  category: string;
  year: string;
  links: Array<{ label: string; type: ProjectLinkType; url: string }>;
  media?: MediaPayload | null;
  remove_media?: boolean;
}

export interface AchievementInput {
  title: string;
  description: string;
  event_organization: string;
  date_year: string;
  evidence_url: string;
}

export const api = {
  // Auth (Name + Email)
  register: (payload: { email: string; display_name: string }) =>
    request<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: { email: string }) =>
    request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  me: () => request<{ profile: Profile }>('/api/auth/me'),

  // Profile
  saveOnboarding: (user_category: UserCategory, age_band: AgeBand) =>
    request<{ profile: Profile }>('/api/profile/onboarding', {
      method: 'POST',
      body: JSON.stringify({ user_category, age_band }),
    }),
  updateProfile: (payload: {
    display_name: string;
    user_category?: UserCategory;
    age_band?: AgeBand;
  }) =>
    request<{ profile: Profile }>('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteAccount: () => request<{ ok: boolean }>('/api/profile', { method: 'DELETE' }),

  // Workspace
  getWorkspace: () => request<WorkspaceSnapshot>('/api/workspace'),

  // Projects
  createProject: (payload: ProjectInput) =>
    request<{ project: Project }>('/api/projects', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateProject: (id: string, payload: ProjectInput) =>
    request<{ project: Project }>(`/api/projects/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  archiveProject: (id: string, archived: boolean) =>
    request<{ project: Project }>(`/api/projects/${encodeURIComponent(id)}/archive`, {
      method: 'PATCH',
      body: JSON.stringify({ archived }),
    }),
  deleteProject: (id: string) =>
    request<{ ok: boolean }>(`/api/projects/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Achievements
  createAchievement: (payload: AchievementInput) =>
    request<{ achievement: Achievement }>('/api/achievements', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateAchievement: (id: string, payload: AchievementInput) =>
    request<{ achievement: Achievement }>(`/api/achievements/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  archiveAchievement: (id: string, archived: boolean) =>
    request<{ achievement: Achievement }>(`/api/achievements/${encodeURIComponent(id)}/archive`, {
      method: 'PATCH',
      body: JSON.stringify({ archived }),
    }),
  deleteAchievement: (id: string) =>
    request<{ ok: boolean }>(`/api/achievements/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Certificates
  createCertificate: (payload: {
    title: string;
    issuer: string;
    date_year: string;
    file: MediaPayload;
  }) =>
    request<{ certificate: Certificate }>('/api/certificates', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateCertificate: (
    id: string,
    payload: { title: string; issuer: string; date_year: string; file?: MediaPayload | null }
  ) =>
    request<{ certificate: Certificate }>(`/api/certificates/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  archiveCertificate: (id: string, archived: boolean) =>
    request<{ certificate: Certificate }>(`/api/certificates/${encodeURIComponent(id)}/archive`, {
      method: 'PATCH',
      body: JSON.stringify({ archived }),
    }),
  deleteCertificate: (id: string) =>
    request<{ ok: boolean }>(`/api/certificates/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Documents
  saveDocument: (payload: {
    id?: string;
    doc_type: 'portfolio' | 'resume';
    title: string;
    template: PortfolioTemplate | ResumeTemplate;
    payload: PortfolioPayload | ResumePayload;
  }) =>
    request<{ document: SavedDocument }>('/api/documents', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteDocument: (id: string) =>
    request<{ ok: boolean }>(`/api/documents/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // AI Enhancement
  enhanceText: (
    text: string,
    field_type: 'about' | 'summary' | 'project' | 'achievement' | 'grammar'
  ) =>
    request<{ originalText: string; enhancedText: string }>('/api/ai/enhance', {
      method: 'POST',
      body: JSON.stringify({ text, field_type }),
    }),
};
