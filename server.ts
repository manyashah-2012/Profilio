import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express, { type Request, type Response } from 'express';
import { z } from 'zod';
import {
  clearHostCookie,
  clearSessionCookie,
  createHostSession,
  createSession,
  extractHostToken,
  extractToken,
  getHostAuthState,
  hashPassword,
  requireAuth,
  requireHost,
  requireVerified,
  revokeHostSession,
  revokeSession,
  setHostCookie,
  setSessionCookie,
  toPublicProfile,
  verifyHostCredentials,
  type AuthedRequest,
  type HostAuthedRequest,
} from './server/auth.ts';
import { enhanceTextWithGemini } from './server/gemini.ts';
import {
  appendAuditLog,
  readDb,
  writeDb,
  type AchievementRecord,
  type CertificateRecord,
  type DocumentRecord,
  type ProjectLinkRecord,
  type ProjectRecord,
} from './server/store.ts';
import {
  ALLOWED_CERTIFICATE_MIME_TYPES,
  ALLOWED_PROJECT_MEDIA_MIME_TYPES,
  createSignedFileUrl,
  deletePrivateFile,
  resolveSafeUploadPath,
  savePrivateBase64File,
  verifySignedFileQuery,
} from './server/uploads.ts';
import type {
  Achievement,
  Certificate,
  PortfolioPayload,
  PortfolioTemplate,
  Project,
  ResumePayload,
  ResumeTemplate,
} from './src/types/proflio.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const safeHttpUrl = z
  .string()
  .trim()
  .max(500)
  .refine(
    (val) => {
      if (!val) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
      } catch {
        return false;
      }
    },
    { message: 'Links must start with https:// or http://' }
  );

const registerSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').max(200),
  display_name: z.string().trim().min(1, 'Please enter your name.').max(120),
});

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').max(200),
});

const hostSetupSchema = z.object({
  email: z.string().trim().email('Please enter a valid host email address.').max(200),
  password: z.string().min(6, 'Choose a password of at least 6 characters.').max(128),
});

const hostLoginSchema = z.object({
  email: z.string().trim().email('Please enter a valid host email address.').max(200),
  password: z.string().min(1, 'Please enter your password.').max(128),
});

const onboardingSchema = z.object({
  user_category: z.enum(['Student', 'Developer', 'Professional', 'Other']),
  age_band: z.enum(['Under 18', '18+']),
});

const profileUpdateSchema = z.object({
  display_name: z.string().trim().min(1, 'Display name cannot be empty.').max(120),
  user_category: z.enum(['Student', 'Developer', 'Professional', 'Other']).optional(),
  age_band: z.enum(['Under 18', '18+']).optional(),
});

const linkInputSchema = z.object({
  label: z.string().trim().max(80).default(''),
  type: z.enum([
    'GitHub',
    'Render',
    'Live website',
    'Project demonstration',
    'YouTube video',
    'Other',
  ]),
  url: safeHttpUrl.refine((v) => v.length > 0, { message: 'Link URL is required.' }),
});

const mediaUploadSchema = z
  .object({
    base64: z.string().min(1),
    mime_type: z.string().min(1),
    original_filename: z.string().min(1).max(160),
  })
  .optional()
  .nullable();

const projectInputSchema = z.object({
  title: z.string().trim().min(1, 'Project title is required.').max(160),
  description: z.string().trim().max(4000).default(''),
  role_contribution: z.string().trim().max(600).default(''),
  technologies: z.string().trim().max(500).default(''),
  category: z.string().trim().max(80).default(''),
  year: z.string().trim().max(24).default(''),
  links: z.array(linkInputSchema).max(12).default([]),
  media: mediaUploadSchema,
  remove_media: z.boolean().optional(),
});

const achievementInputSchema = z.object({
  title: z.string().trim().min(1, 'Achievement title is required.').max(160),
  description: z.string().trim().max(3000).default(''),
  event_organization: z.string().trim().max(200).default(''),
  date_year: z.string().trim().max(40).default(''),
  evidence_url: safeHttpUrl.default(''),
});

const certificateCreateSchema = z.object({
  title: z.string().trim().min(1, 'Certificate title is required.').max(160),
  issuer: z.string().trim().min(1, 'Issuer name is required.').max(160),
  date_year: z.string().trim().max(40).default(''),
  file: z.object({
    base64: z.string().min(1),
    mime_type: z.string().min(1),
    original_filename: z.string().min(1).max(160),
  }),
});

const certificateUpdateSchema = z.object({
  title: z.string().trim().min(1, 'Certificate title is required.').max(160),
  issuer: z.string().trim().min(1, 'Issuer name is required.').max(160),
  date_year: z.string().trim().max(40).default(''),
  file: mediaUploadSchema,
});

const PORTFOLIO_TEMPLATES = [
  'Modern Minimal',
  'Professional Classic',
  'Creative Portfolio',
  'Student Portfolio',
  'Developer Portfolio',
  'Project Showcase',
] as const;

const RESUME_TEMPLATES = [
  'Modern Professional',
  'Minimal Classic',
  'Student Resume',
  'Developer Resume',
  'Creative Resume',
] as const;

const documentUpsertSchema = z.object({
  id: z.string().trim().optional(),
  doc_type: z.enum(['portfolio', 'resume']),
  title: z.string().trim().min(1, 'Document title is required.').max(160),
  template: z.string().trim().min(1).max(80),
  payload: z.record(z.string(), z.unknown()),
});

const aiEnhanceSchema = z.object({
  text: z.string().trim().min(5, 'Enter at least a short sentence to enhance.').max(4000),
  field_type: z.enum(['about', 'summary', 'project', 'achievement', 'grammar']),
});

function serializeProject(
  record: ProjectRecord,
  allLinks: ProjectLinkRecord[]
): Project {
  const links = allLinks.filter((l) => l.project_id === record.id && l.user_id === record.user_id);
  return {
    id: record.id,
    user_id: record.user_id,
    title: record.title,
    description: record.description,
    role_contribution: record.role_contribution,
    technologies: record.technologies,
    category: record.category,
    year: record.year,
    media_mime_type: record.media_mime_type,
    media_original_name: record.media_original_name,
    media_signed_url: record.media_storage_name
      ? createSignedFileUrl('project-media', record.id, record.user_id)
      : null,
    archived: record.archived,
    links,
    created_at: record.created_at,
    updated_at: record.updated_at,
  };
}

function serializeAchievement(record: AchievementRecord): Achievement {
  return {
    id: record.id,
    user_id: record.user_id,
    title: record.title,
    description: record.description,
    event_organization: record.event_organization,
    date_year: record.date_year,
    evidence_url: record.evidence_url,
    archived: record.archived,
    created_at: record.created_at,
    updated_at: record.updated_at,
  };
}

function serializeCertificate(record: CertificateRecord): Certificate {
  return {
    id: record.id,
    user_id: record.user_id,
    title: record.title,
    issuer: record.issuer,
    date_year: record.date_year,
    original_filename: record.original_filename,
    mime_type: record.mime_type,
    file_size: record.file_size,
    signed_url: createSignedFileUrl('certificate', record.id, record.user_id),
    archived: record.archived,
    created_at: record.created_at,
    updated_at: record.updated_at,
  };
}

function getZodError(error: z.ZodError): string {
  return error.issues[0]?.message || 'Please check the entered information and try again.';
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '10mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // In-memory rate limiter for auth, host login, and AI endpoints
  const hits = new Map<string, { count: number; resetAt: number }>();
  function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
    const now = Date.now();
    const bucket = hits.get(key);
    if (!bucket || bucket.resetAt < now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    if (bucket.count >= maxRequests) return false;
    bucket.count += 1;
    return true;
  }

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // -------- AUTH ROUTES (Name + Email, immediate access) --------
  app.post('/api/auth/register', (req: Request, res: Response) => {
    const ip = req.ip || 'local';
    if (!checkRateLimit(`reg:${ip}`, 30, 60_000)) {
      res.status(429).json({ error: 'Too many signup attempts. Please wait a minute and try again.' });
      return;
    }
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: getZodError(parsed.error) });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    const db = readDb();
    if (db.profiles.some((p) => p.email === email)) {
      res.status(409).json({ error: 'An account with this email address already exists. Try signing in instead.' });
      return;
    }

    const now = new Date().toISOString();
    const userId = crypto.randomUUID();
    const profile = {
      user_id: userId,
      email,
      password_hash: '',
      display_name: parsed.data.display_name,
      email_verified: true,
      verification_code_hash: null,
      verification_expires_at: null,
      user_category: null,
      age_band: null,
      role: 'user' as const,
      created_at: now,
      updated_at: now,
      last_active_at: now,
    };

    db.profiles.push(profile);
    appendAuditLog(db, {
      actor_user_id: userId,
      actor_email: email,
      action: 'account_registered',
      target_type: 'profile',
      target_id: userId,
      details: `${parsed.data.display_name} created an account.`,
    });
    writeDb(db);

    const { token } = createSession(userId);
    setSessionCookie(res, token);

    res.status(201).json({
      token,
      profile: toPublicProfile(profile),
    });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const ip = req.ip || 'local';
    if (!checkRateLimit(`login:${ip}`, 40, 60_000)) {
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait a minute.' });
      return;
    }
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: getZodError(parsed.error) });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    const db = readDb();
    const profile = db.profiles.find((p) => p.email === email);
    if (!profile) {
      res.status(404).json({ error: 'No account found with this email. Please create an account first.' });
      return;
    }

    profile.email_verified = true;
    profile.last_active_at = new Date().toISOString();
    appendAuditLog(db, {
      actor_user_id: profile.user_id,
      actor_email: profile.email,
      action: 'signed_in',
      target_type: 'profile',
      target_id: profile.user_id,
      details: `${profile.display_name} signed in.`,
    });
    writeDb(db);

    const { token } = createSession(profile.user_id);
    setSessionCookie(res, token);

    res.json({
      token,
      profile: toPublicProfile(profile),
    });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const { token } = extractToken(req);
    if (token) {
      revokeSession(token);
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json({ profile: toPublicProfile(req.user!) });
  });

  // -------- ONBOARDING & PROFILE --------
  app.post('/api/profile/onboarding', requireVerified, (req: AuthedRequest, res: Response) => {
    const parsed = onboardingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: getZodError(parsed.error) });
      return;
    }
    const db = readDb();
    const record = db.profiles.find((p) => p.user_id === req.user!.user_id);
    if (!record) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }
    const now = new Date().toISOString();
    record.user_category = parsed.data.user_category;
    record.age_band = parsed.data.age_band;
    record.updated_at = now;
    record.last_active_at = now;
    appendAuditLog(db, {
      actor_user_id: record.user_id,
      actor_email: record.email,
      action: 'onboarding_completed',
      target_type: 'profile',
      target_id: record.user_id,
      details: `Selected ${parsed.data.user_category} · ${parsed.data.age_band}.`,
    });
    writeDb(db);
    res.json({ profile: toPublicProfile(record) });
  });

  app.patch('/api/profile', requireVerified, (req: AuthedRequest, res: Response) => {
    const parsed = profileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: getZodError(parsed.error) });
      return;
    }
    const db = readDb();
    const record = db.profiles.find((p) => p.user_id === req.user!.user_id);
    if (!record) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }
    const now = new Date().toISOString();
    record.display_name = parsed.data.display_name;
    if (parsed.data.user_category) record.user_category = parsed.data.user_category;
    if (parsed.data.age_band) record.age_band = parsed.data.age_band;
    record.updated_at = now;
    record.last_active_at = now;
    appendAuditLog(db, {
      actor_user_id: record.user_id,
      actor_email: record.email,
      action: 'profile_updated',
      target_type: 'profile',
      target_id: record.user_id,
      details: `Updated profile (${record.display_name}).`,
    });
    writeDb(db);
    res.json({ profile: toPublicProfile(record) });
  });

  app.delete('/api/profile', requireAuth, (req: AuthedRequest, res: Response) => {
    const userId = req.user!.user_id;
    const email = req.user!.email;
    const db = readDb();

    for (const p of db.projects) {
      if (p.user_id === userId && p.media_storage_name) {
        deletePrivateFile(p.media_storage_name);
      }
    }
    for (const c of db.certificates) {
      if (c.user_id === userId && c.storage_name) {
        deletePrivateFile(c.storage_name);
      }
    }

    db.projects = db.projects.filter((p) => p.user_id !== userId);
    db.project_links = db.project_links.filter((l) => l.user_id !== userId);
    db.achievements = db.achievements.filter((a) => a.user_id !== userId);
    db.certificates = db.certificates.filter((c) => c.user_id !== userId);
    db.documents = db.documents.filter((d) => d.user_id !== userId);
    db.sessions = db.sessions.filter((s) => s.user_id !== userId);
    db.profiles = db.profiles.filter((p) => p.user_id !== userId);

    appendAuditLog(db, {
      actor_user_id: 'deleted_user',
      actor_email: email,
      action: 'account_deleted',
      target_type: 'profile',
      target_id: userId,
      details: 'User permanently deleted their account and all associated records/files.',
    });
    writeDb(db);
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  // -------- WORKSPACE SNAPSHOT --------
  app.get('/api/workspace', requireVerified, (req: AuthedRequest, res: Response) => {
    const userId = req.user!.user_id;
    const db = readDb();
    const projects = db.projects
      .filter((p) => p.user_id === userId)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .map((p) => serializeProject(p, db.project_links));
    const achievements = db.achievements
      .filter((a) => a.user_id === userId)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .map(serializeAchievement);
    const certificates = db.certificates
      .filter((c) => c.user_id === userId)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .map(serializeCertificate);
    const documents = db.documents
      .filter((d) => d.user_id === userId)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));

    res.json({ projects, achievements, certificates, documents });
  });

  // -------- PROJECTS CRUD --------
  app.post('/api/projects', requireVerified, (req: AuthedRequest, res: Response) => {
    const parsed = projectInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: getZodError(parsed.error) });
      return;
    }
    const userId = req.user!.user_id;
    let mediaStorageName: string | null = null;
    let mediaMimeType: string | null = null;
    let mediaOriginalName: string | null = null;

    if (parsed.data.media) {
      try {
        const saved = savePrivateBase64File(
          parsed.data.media.base64,
          parsed.data.media.mime_type,
          parsed.data.media.original_filename,
          ALLOWED_PROJECT_MEDIA_MIME_TYPES
        );
        mediaStorageName = saved.storageName;
        mediaMimeType = saved.mimeType;
        mediaOriginalName = saved.sanitizedName;
      } catch (err) {
        res.status(400).json({ error: (err as Error).message });
        return;
      }
    }

    const db = readDb();
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const project: ProjectRecord = {
      id,
      user_id: userId,
      title: parsed.data.title,
      description: parsed.data.description,
      role_contribution: parsed.data.role_contribution,
      technologies: parsed.data.technologies,
      category: parsed.data.category,
      year: parsed.data.year,
      media_storage_name: mediaStorageName,
      media_mime_type: mediaMimeType,
      media_original_name: mediaOriginalName,
      archived: false,
      created_at: now,
      updated_at: now,
    };
    db.projects.push(project);

    for (const link of parsed.data.links) {
      db.project_links.push({
        id: crypto.randomUUID(),
        project_id: id,
        user_id: userId,
        label: link.label || link.type,
        type: link.type,
        url: link.url,
      });
    }
    appendAuditLog(db, {
      actor_user_id: userId,
      actor_email: req.user!.email,
      action: 'project_created',
      target_type: 'project',
      target_id: id,
      details: `Added project "${project.title}".`,
    });
    writeDb(db);
    res.status(201).json({ project: serializeProject(project, db.project_links) });
  });

  app.put('/api/projects/:id', requireVerified, (req: AuthedRequest, res: Response) => {
    const parsed = projectInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: getZodError(parsed.error) });
      return;
    }
    const userId = req.user!.user_id;
    const db = readDb();
    const project = db.projects.find((p) => p.id === req.params.id && p.user_id === userId);
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }

    if (parsed.data.remove_media && project.media_storage_name) {
      deletePrivateFile(project.media_storage_name);
      project.media_storage_name = null;
      project.media_mime_type = null;
      project.media_original_name = null;
    }

    if (parsed.data.media) {
      try {
        const saved = savePrivateBase64File(
          parsed.data.media.base64,
          parsed.data.media.mime_type,
          parsed.data.media.original_filename,
          ALLOWED_PROJECT_MEDIA_MIME_TYPES
        );
        if (project.media_storage_name) {
          deletePrivateFile(project.media_storage_name);
        }
        project.media_storage_name = saved.storageName;
        project.media_mime_type = saved.mimeType;
        project.media_original_name = saved.sanitizedName;
      } catch (err) {
        res.status(400).json({ error: (err as Error).message });
        return;
      }
    }

    project.title = parsed.data.title;
    project.description = parsed.data.description;
    project.role_contribution = parsed.data.role_contribution;
    project.technologies = parsed.data.technologies;
    project.category = parsed.data.category;
    project.year = parsed.data.year;
    project.updated_at = new Date().toISOString();

    db.project_links = db.project_links.filter(
      (l) => !(l.project_id === project.id && l.user_id === userId)
    );
    for (const link of parsed.data.links) {
      db.project_links.push({
        id: crypto.randomUUID(),
        project_id: project.id,
        user_id: userId,
        label: link.label || link.type,
        type: link.type,
        url: link.url,
      });
    }
    appendAuditLog(db, {
      actor_user_id: userId,
      actor_email: req.user!.email,
      action: 'project_updated',
      target_type: 'project',
      target_id: project.id,
      details: `Updated project "${project.title}".`,
    });
    writeDb(db);
    res.json({ project: serializeProject(project, db.project_links) });
  });

  app.patch('/api/projects/:id/archive', requireVerified, (req: AuthedRequest, res: Response) => {
    const db = readDb();
    const project = db.projects.find(
      (p) => p.id === req.params.id && p.user_id === req.user!.user_id
    );
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    project.archived = Boolean(req.body?.archived);
    project.updated_at = new Date().toISOString();
    writeDb(db);
    res.json({ project: serializeProject(project, db.project_links) });
  });

  app.delete('/api/projects/:id', requireVerified, (req: AuthedRequest, res: Response) => {
    const db = readDb();
    const idx = db.projects.findIndex(
      (p) => p.id === req.params.id && p.user_id === req.user!.user_id
    );
    if (idx === -1) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const [removed] = db.projects.splice(idx, 1);
    deletePrivateFile(removed.media_storage_name);
    db.project_links = db.project_links.filter(
      (l) => !(l.project_id === removed.id && l.user_id === req.user!.user_id)
    );
    appendAuditLog(db, {
      actor_user_id: req.user!.user_id,
      actor_email: req.user!.email,
      action: 'project_deleted',
      target_type: 'project',
      target_id: removed.id,
      details: `Deleted project "${removed.title}".`,
    });
    writeDb(db);
    res.json({ ok: true });
  });

  // -------- ACHIEVEMENTS CRUD --------
  app.post('/api/achievements', requireVerified, (req: AuthedRequest, res: Response) => {
    const parsed = achievementInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: getZodError(parsed.error) });
      return;
    }
    const db = readDb();
    const now = new Date().toISOString();
    const record: AchievementRecord = {
      id: crypto.randomUUID(),
      user_id: req.user!.user_id,
      title: parsed.data.title,
      description: parsed.data.description,
      event_organization: parsed.data.event_organization,
      date_year: parsed.data.date_year,
      evidence_url: parsed.data.evidence_url,
      archived: false,
      created_at: now,
      updated_at: now,
    };
    db.achievements.push(record);
    appendAuditLog(db, {
      actor_user_id: req.user!.user_id,
      actor_email: req.user!.email,
      action: 'achievement_created',
      target_type: 'achievement',
      target_id: record.id,
      details: `Added achievement "${record.title}".`,
    });
    writeDb(db);
    res.status(201).json({ achievement: serializeAchievement(record) });
  });

  app.put('/api/achievements/:id', requireVerified, (req: AuthedRequest, res: Response) => {
    const parsed = achievementInputSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: getZodError(parsed.error) });
      return;
    }
    const db = readDb();
    const record = db.achievements.find(
      (a) => a.id === req.params.id && a.user_id === req.user!.user_id
    );
    if (!record) {
      res.status(404).json({ error: 'Achievement not found.' });
      return;
    }
    record.title = parsed.data.title;
    record.description = parsed.data.description;
    record.event_organization = parsed.data.event_organization;
    record.date_year = parsed.data.date_year;
    record.evidence_url = parsed.data.evidence_url;
    record.updated_at = new Date().toISOString();
    appendAuditLog(db, {
      actor_user_id: req.user!.user_id,
      actor_email: req.user!.email,
      action: 'achievement_updated',
      target_type: 'achievement',
      target_id: record.id,
      details: `Updated achievement "${record.title}".`,
    });
    writeDb(db);
    res.json({ achievement: serializeAchievement(record) });
  });

  app.patch('/api/achievements/:id/archive', requireVerified, (req: AuthedRequest, res: Response) => {
    const db = readDb();
    const record = db.achievements.find(
      (a) => a.id === req.params.id && a.user_id === req.user!.user_id
    );
    if (!record) {
      res.status(404).json({ error: 'Achievement not found.' });
      return;
    }
    record.archived = Boolean(req.body?.archived);
    record.updated_at = new Date().toISOString();
    writeDb(db);
    res.json({ achievement: serializeAchievement(record) });
  });

  app.delete('/api/achievements/:id', requireVerified, (req: AuthedRequest, res: Response) => {
    const db = readDb();
    const idx = db.achievements.findIndex(
      (a) => a.id === req.params.id && a.user_id === req.user!.user_id
    );
    if (idx === -1) {
      res.status(404).json({ error: 'Achievement not found.' });
      return;
    }
    const [removed] = db.achievements.splice(idx, 1);
    appendAuditLog(db, {
      actor_user_id: req.user!.user_id,
      actor_email: req.user!.email,
      action: 'achievement_deleted',
      target_type: 'achievement',
      target_id: removed.id,
      details: `Deleted achievement "${removed.title}".`,
    });
    writeDb(db);
    res.json({ ok: true });
  });

  // -------- CERTIFICATES CRUD --------
  app.post('/api/certificates', requireVerified, (req: AuthedRequest, res: Response) => {
    const parsed = certificateCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: getZodError(parsed.error) });
      return;
    }
    let saved;
    try {
      saved = savePrivateBase64File(
        parsed.data.file.base64,
        parsed.data.file.mime_type,
        parsed.data.file.original_filename,
        ALLOWED_CERTIFICATE_MIME_TYPES
      );
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
      return;
    }
    const db = readDb();
    const now = new Date().toISOString();
    const record: CertificateRecord = {
      id: crypto.randomUUID(),
      user_id: req.user!.user_id,
      title: parsed.data.title,
      issuer: parsed.data.issuer,
      date_year: parsed.data.date_year,
      storage_name: saved.storageName,
      original_filename: saved.sanitizedName,
      mime_type: saved.mimeType,
      file_size: saved.fileSize,
      archived: false,
      created_at: now,
      updated_at: now,
    };
    db.certificates.push(record);
    appendAuditLog(db, {
      actor_user_id: req.user!.user_id,
      actor_email: req.user!.email,
      action: 'certificate_uploaded',
      target_type: 'certificate',
      target_id: record.id,
      details: `Uploaded certificate "${record.title}" (${record.issuer}).`,
    });
    writeDb(db);
    res.status(201).json({ certificate: serializeCertificate(record) });
  });

  app.put('/api/certificates/:id', requireVerified, (req: AuthedRequest, res: Response) => {
    const parsed = certificateUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: getZodError(parsed.error) });
      return;
    }
    const db = readDb();
    const record = db.certificates.find(
      (c) => c.id === req.params.id && c.user_id === req.user!.user_id
    );
    if (!record) {
      res.status(404).json({ error: 'Certificate not found.' });
      return;
    }
    if (parsed.data.file) {
      try {
        const saved = savePrivateBase64File(
          parsed.data.file.base64,
          parsed.data.file.mime_type,
          parsed.data.file.original_filename,
          ALLOWED_CERTIFICATE_MIME_TYPES
        );
        deletePrivateFile(record.storage_name);
        record.storage_name = saved.storageName;
        record.original_filename = saved.sanitizedName;
        record.mime_type = saved.mimeType;
        record.file_size = saved.fileSize;
      } catch (err) {
        res.status(400).json({ error: (err as Error).message });
        return;
      }
    }
    record.title = parsed.data.title;
    record.issuer = parsed.data.issuer;
    record.date_year = parsed.data.date_year;
    record.updated_at = new Date().toISOString();
    writeDb(db);
    res.json({ certificate: serializeCertificate(record) });
  });

  app.patch('/api/certificates/:id/archive', requireVerified, (req: AuthedRequest, res: Response) => {
    const db = readDb();
    const record = db.certificates.find(
      (c) => c.id === req.params.id && c.user_id === req.user!.user_id
    );
    if (!record) {
      res.status(404).json({ error: 'Certificate not found.' });
      return;
    }
    record.archived = Boolean(req.body?.archived);
    record.updated_at = new Date().toISOString();
    writeDb(db);
    res.json({ certificate: serializeCertificate(record) });
  });

  app.delete('/api/certificates/:id', requireVerified, (req: AuthedRequest, res: Response) => {
    const db = readDb();
    const idx = db.certificates.findIndex(
      (c) => c.id === req.params.id && c.user_id === req.user!.user_id
    );
    if (idx === -1) {
      res.status(404).json({ error: 'Certificate not found.' });
      return;
    }
    const [removed] = db.certificates.splice(idx, 1);
    deletePrivateFile(removed.storage_name);
    appendAuditLog(db, {
      actor_user_id: req.user!.user_id,
      actor_email: req.user!.email,
      action: 'certificate_deleted',
      target_type: 'certificate',
      target_id: removed.id,
      details: `Deleted certificate "${removed.title}".`,
    });
    writeDb(db);
    res.json({ ok: true });
  });

  // -------- SIGNED PRIVATE FILE ACCESS --------
  app.get('/api/files/:kind/:id', (req: Request, res: Response) => {
    const kind = req.params.kind;
    if (kind !== 'certificate' && kind !== 'project-media') {
      res.status(400).json({ error: 'Invalid file resource.' });
      return;
    }
    const uid = String(req.query.uid || '');
    const expires = String(req.query.expires || '');
    const sig = String(req.query.sig || '');
    if (!uid || !expires || !sig || !verifySignedFileQuery(kind, req.params.id, uid, expires, sig)) {
      res.status(403).json({ error: 'This file link has expired or is invalid.' });
      return;
    }
    const db = readDb();
    let storageName: string | null = null;
    let mimeType = 'application/octet-stream';
    let originalName = 'file';

    if (kind === 'certificate') {
      const cert = db.certificates.find((c) => c.id === req.params.id && c.user_id === uid);
      if (!cert) {
        res.status(404).json({ error: 'File not found.' });
        return;
      }
      storageName = cert.storage_name;
      mimeType = cert.mime_type;
      originalName = cert.original_filename;
    } else {
      const proj = db.projects.find((p) => p.id === req.params.id && p.user_id === uid);
      if (!proj || !proj.media_storage_name) {
        res.status(404).json({ error: 'File not found.' });
        return;
      }
      storageName = proj.media_storage_name;
      mimeType = proj.media_mime_type || 'image/png';
      originalName = proj.media_original_name || 'media';
    }

    try {
      const filePath = resolveSafeUploadPath(storageName);
      if (!fs.existsSync(filePath)) {
        res.status(404).json({ error: 'File not found.' });
        return;
      }
      res.setHeader('Content-Type', mimeType);
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.setHeader('Content-Disposition', `inline; filename="${originalName.replace(/"/g, '')}"`);
      fs.createReadStream(filePath).pipe(res);
    } catch {
      res.status(400).json({ error: 'Unable to retrieve file.' });
    }
  });

  // -------- DOCUMENTS (Drafts & Saved Portfolios/Resumes) --------
  app.post('/api/documents', requireVerified, (req: AuthedRequest, res: Response) => {
    const parsed = documentUpsertSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: getZodError(parsed.error) });
      return;
    }
    const { id, doc_type, title, template, payload } = parsed.data;
    const validTemplates: readonly string[] =
      doc_type === 'portfolio' ? PORTFOLIO_TEMPLATES : RESUME_TEMPLATES;
    if (!validTemplates.includes(template)) {
      res.status(400).json({ error: 'Please select a valid template.' });
      return;
    }

    const db = readDb();
    const now = new Date().toISOString();
    const userId = req.user!.user_id;

    if (id) {
      const existing = db.documents.find((d) => d.id === id && d.user_id === userId);
      if (existing) {
        existing.title = title;
        existing.template = template as PortfolioTemplate | ResumeTemplate;
        existing.payload = payload as unknown as PortfolioPayload | ResumePayload;
        existing.updated_at = now;
        writeDb(db);
        res.json({ document: existing });
        return;
      }
    }

    const newDoc: DocumentRecord = {
      id: crypto.randomUUID(),
      user_id: userId,
      doc_type,
      title,
      template: template as PortfolioTemplate | ResumeTemplate,
      payload: payload as unknown as PortfolioPayload | ResumePayload,
      created_at: now,
      updated_at: now,
    };
    db.documents.push(newDoc);
    appendAuditLog(db, {
      actor_user_id: userId,
      actor_email: req.user!.email,
      action: doc_type === 'portfolio' ? 'portfolio_created' : 'resume_created',
      target_type: 'document',
      target_id: newDoc.id,
      details: `Saved ${doc_type} "${title}" (${template}).`,
    });
    writeDb(db);
    res.status(201).json({ document: newDoc });
  });

  app.delete('/api/documents/:id', requireVerified, (req: AuthedRequest, res: Response) => {
    const db = readDb();
    const idx = db.documents.findIndex(
      (d) => d.id === req.params.id && d.user_id === req.user!.user_id
    );
    if (idx === -1) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    const [removed] = db.documents.splice(idx, 1);
    appendAuditLog(db, {
      actor_user_id: req.user!.user_id,
      actor_email: req.user!.email,
      action: 'document_deleted',
      target_type: 'document',
      target_id: removed.id,
      details: `Deleted ${removed.doc_type} "${removed.title}".`,
    });
    writeDb(db);
    res.json({ ok: true });
  });

  // -------- PROTECTED GEMINI AI ENHANCEMENT --------
  app.post('/api/ai/enhance', requireVerified, async (req: AuthedRequest, res: Response) => {
    if (!checkRateLimit(`ai:${req.user!.user_id}`, 20, 60_000)) {
      res.status(429).json({
        error: 'You have reached the AI request limit for this minute. Manual editing remains available.',
      });
      return;
    }
    const parsed = aiEnhanceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: getZodError(parsed.error) });
      return;
    }
    try {
      const result = await enhanceTextWithGemini(
        parsed.data.text,
        parsed.data.field_type,
        req.user!.user_category
      );
      res.json(result);
    } catch (err) {
      const e = err as Error & { status?: number };
      res.status(e.status || 502).json({
        error: e.message || 'AI enhancement is temporarily unavailable.',
      });
    }
  });

  // -------- HOST CONSOLE API (/host.html ONLY) --------
  app.get('/api/host/status', (req: Request, res: Response) => {
    const authState = getHostAuthState();
    const { token } = extractHostToken(req);
    let authenticated = false;
    let email: string | null = null;
    if (token) {
      const db = readDb();
      const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
      const session = db.host_sessions.find((s) => s.token_hash === tokenHash);
      if (session && new Date(session.expires_at).getTime() >= Date.now()) {
        authenticated = true;
        email = session.email;
      }
    }
    res.json({
      authenticated,
      email,
      needs_setup: authState.needsSetup,
      env_configured: authState.envConfigured,
      email_hint: authState.configuredEmailHint,
    });
  });

  app.post('/api/host/setup', (req: Request, res: Response) => {
    const authState = getHostAuthState();
    if (!authState.needsSetup) {
      res.status(403).json({ error: 'Host credentials are already configured.' });
      return;
    }
    const parsed = hostSetupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: getZodError(parsed.error) });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    const db = readDb();
    db.host_credential = {
      email,
      password_hash: hashPassword(parsed.data.password),
      claimed_at: new Date().toISOString(),
    };
    appendAuditLog(db, {
      actor_user_id: 'host',
      actor_email: email,
      action: 'host_claimed',
      target_type: 'host',
      target_id: 'host_console',
      details: 'First-run host console credentials were set.',
    });
    writeDb(db);

    const { token } = createHostSession(email);
    setHostCookie(res, token);
    res.status(201).json({ ok: true, token, email });
  });

  app.post('/api/host/login', (req: Request, res: Response) => {
    const ip = req.ip || 'local';
    if (!checkRateLimit(`host:${ip}`, 20, 60_000)) {
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait a minute.' });
      return;
    }
    const parsed = hostLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: getZodError(parsed.error) });
      return;
    }
    if (!verifyHostCredentials(parsed.data.email, parsed.data.password)) {
      res.status(401).json({ error: 'Incorrect host email or password.' });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    const { token } = createHostSession(email);
    setHostCookie(res, token);
    res.json({ ok: true, token, email });
  });

  app.post('/api/host/logout', (req: Request, res: Response) => {
    const { token } = extractHostToken(req);
    if (token) {
      revokeHostSession(token);
    }
    clearHostCookie(res);
    res.json({ ok: true });
  });

  app.get('/api/host/users', requireHost, (_req: HostAuthedRequest, res: Response) => {
    const db = readDb();
    const users = db.profiles
      .map((p) => {
        const projects = db.projects.filter((x) => x.user_id === p.user_id).length;
        const achievements = db.achievements.filter((x) => x.user_id === p.user_id).length;
        const certificates = db.certificates.filter((x) => x.user_id === p.user_id).length;
        const documents = db.documents.filter((x) => x.user_id === p.user_id).length;
        const actionsCount = db.admin_audit_logs.filter((l) => l.actor_user_id === p.user_id).length;
        return {
          user_id: p.user_id,
          display_name: p.display_name,
          email: p.email,
          user_category: p.user_category,
          age_band: p.age_band,
          created_at: p.created_at,
          updated_at: p.updated_at,
          last_active_at: p.last_active_at || p.updated_at || p.created_at,
          counts: {
            projects,
            achievements,
            certificates,
            documents,
            actions: actionsCount,
          },
        };
      })
      .sort((a, b) => b.last_active_at.localeCompare(a.last_active_at));

    const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
    const activeLast24h = users.filter((u) => new Date(u.last_active_at).getTime() >= oneDayAgo).length;

    res.json({
      stats: {
        total_users: db.profiles.length,
        active_24h: activeLast24h,
        total_projects: db.projects.length,
        total_achievements: db.achievements.length,
        total_certificates: db.certificates.length,
        total_documents: db.documents.length,
      },
      users,
      recent_activity: db.admin_audit_logs.slice(0, 100),
    });
  });

  app.get('/api/host/users/:id', requireHost, (req: HostAuthedRequest, res: Response) => {
    const db = readDb();
    const profile = db.profiles.find((p) => p.user_id === req.params.id);
    if (!profile) {
      res.status(404).json({ error: 'Registered user not found.' });
      return;
    }
    const projects = db.projects
      .filter((p) => p.user_id === profile.user_id)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .map((p) => ({
        ...serializeProject(p, db.project_links),
      }));
    const achievements = db.achievements
      .filter((a) => a.user_id === profile.user_id)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .map(serializeAchievement);
    const certificates = db.certificates
      .filter((c) => c.user_id === profile.user_id)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .map((c) => ({
        id: c.id,
        title: c.title,
        issuer: c.issuer,
        date_year: c.date_year,
        original_filename: c.original_filename,
        mime_type: c.mime_type,
        file_size: c.file_size,
        archived: c.archived,
        created_at: c.created_at,
        updated_at: c.updated_at,
        signed_url: createSignedFileUrl('certificate', c.id, c.user_id),
      }));
    const documents = db.documents
      .filter((d) => d.user_id === profile.user_id)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .map((d) => ({
        id: d.id,
        doc_type: d.doc_type,
        title: d.title,
        template: d.template,
        created_at: d.created_at,
        updated_at: d.updated_at,
      }));
    const activity = db.admin_audit_logs.filter((l) => l.actor_user_id === profile.user_id);

    res.json({
      profile: {
        user_id: profile.user_id,
        display_name: profile.display_name,
        email: profile.email,
        user_category: profile.user_category,
        age_band: profile.age_band,
        created_at: profile.created_at,
        updated_at: profile.updated_at,
        last_active_at: profile.last_active_at || profile.updated_at || profile.created_at,
      },
      projects,
      achievements,
      certificates,
      documents,
      activity,
    });
  });

  // -------- VITE DEV MIDDLEWARE / PRODUCTION STATIC --------
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    app.get('/host.html', async (req, res, next) => {
      try {
        const htmlPath = path.resolve(process.cwd(), 'host.html');
        let html = fs.readFileSync(htmlPath, 'utf-8');
        html = await vite.transformIndexHtml(req.originalUrl, html);
        res.status(200).setHeader('Content-Type', 'text/html').end(html);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.get('/host.html', (_req, res) => {
      res.sendFile(path.join(distDir, 'host.html'));
    });
    app.use(express.static(distDir));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Proflio server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Proflio server:', err);
  process.exit(1);
});
