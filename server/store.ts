import fs from 'fs';
import path from 'path';
import type {
  AdminAuditLog,
  AgeBand,
  PortfolioPayload,
  PortfolioTemplate,
  ProjectLinkType,
  ResumePayload,
  ResumeTemplate,
  UserCategory,
  UserRole,
} from '../src/types/proflio.ts';

export interface ProfileRecord {
  user_id: string;
  email: string;
  password_hash: string;
  display_name: string;
  email_verified: boolean;
  verification_code_hash: string | null;
  verification_expires_at: string | null;
  user_category: UserCategory | null;
  age_band: AgeBand | null;
  role: UserRole;
  created_at: string;
  updated_at: string;
  last_active_at: string;
}

export interface HostSessionRecord {
  token_hash: string;
  email: string;
  expires_at: string;
  created_at: string;
}

export interface HostCredentialRecord {
  email: string;
  password_hash: string;
  claimed_at: string;
}

export interface SessionRecord {
  token_hash: string;
  user_id: string;
  expires_at: string;
  created_at: string;
}

export interface ProjectRecord {
  id: string;
  user_id: string;
  title: string;
  description: string;
  role_contribution: string;
  technologies: string;
  category: string;
  year: string;
  media_storage_name: string | null;
  media_mime_type: string | null;
  media_original_name: string | null;
  archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProjectLinkRecord {
  id: string;
  project_id: string;
  user_id: string;
  label: string;
  type: ProjectLinkType;
  url: string;
}

export interface AchievementRecord {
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

export interface CertificateRecord {
  id: string;
  user_id: string;
  title: string;
  issuer: string;
  date_year: string;
  storage_name: string;
  original_filename: string;
  mime_type: string;
  file_size: number;
  archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface DocumentRecord {
  id: string;
  user_id: string;
  doc_type: 'portfolio' | 'resume';
  title: string;
  template: PortfolioTemplate | ResumeTemplate;
  payload: PortfolioPayload | ResumePayload;
  created_at: string;
  updated_at: string;
}

export interface DatabaseSchema {
  profiles: ProfileRecord[];
  sessions: SessionRecord[];
  host_sessions: HostSessionRecord[];
  host_credential: HostCredentialRecord | null;
  projects: ProjectRecord[];
  project_links: ProjectLinkRecord[];
  achievements: AchievementRecord[];
  certificates: CertificateRecord[];
  documents: DocumentRecord[];
  admin_audit_logs: AdminAuditLog[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'proflio-store.json');

const EMPTY_DB: DatabaseSchema = {
  profiles: [],
  sessions: [],
  host_sessions: [],
  host_credential: null,
  projects: [],
  project_links: [],
  achievements: [],
  certificates: [],
  documents: [],
  admin_audit_logs: [],
};

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
}

let cache: DatabaseSchema | null = null;

export function readDb(): DatabaseSchema {
  if (cache) {
    return cache;
  }
  ensureDataDir();
  if (!fs.existsSync(DB_FILE)) {
    cache = structuredClone(EMPTY_DB);
    writeDb(cache);
    return cache;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
    const profiles = Array.isArray(parsed.profiles)
      ? parsed.profiles.map((p) => ({
          ...p,
          last_active_at: p.last_active_at || p.updated_at || p.created_at,
        }))
      : [];
    cache = {
      profiles,
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      host_sessions: Array.isArray(parsed.host_sessions) ? parsed.host_sessions : [],
      host_credential:
        parsed.host_credential &&
        typeof parsed.host_credential.email === 'string' &&
        typeof parsed.host_credential.password_hash === 'string'
          ? parsed.host_credential
          : null,
      projects: Array.isArray(parsed.projects) ? parsed.projects : [],
      project_links: Array.isArray(parsed.project_links) ? parsed.project_links : [],
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
      certificates: Array.isArray(parsed.certificates) ? parsed.certificates : [],
      documents: Array.isArray(parsed.documents) ? parsed.documents : [],
      admin_audit_logs: Array.isArray(parsed.admin_audit_logs) ? parsed.admin_audit_logs : [],
    };
    return cache;
  } catch {
    cache = structuredClone(EMPTY_DB);
    return cache;
  }
}

export function writeDb(db: DatabaseSchema): void {
  ensureDataDir();
  cache = db;
  const tmpFile = `${DB_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), { encoding: 'utf-8', mode: 0o600 });
  fs.renameSync(tmpFile, DB_FILE);
}

export function appendAuditLog(
  db: DatabaseSchema,
  entry: Omit<AdminAuditLog, 'id' | 'created_at'>
): void {
  const id = `audit_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  db.admin_audit_logs.unshift({
    id,
    actor_user_id: entry.actor_user_id,
    actor_email: entry.actor_email,
    action: entry.action,
    target_type: entry.target_type,
    target_id: entry.target_id,
    details: entry.details,
    created_at: new Date().toISOString(),
  });
  if (db.admin_audit_logs.length > 500) {
    db.admin_audit_logs = db.admin_audit_logs.slice(0, 500);
  }
}
