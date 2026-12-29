import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { readDb, writeDb, type ProfileRecord } from './store.ts';
import type { Profile } from '../src/types/proflio.ts';

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const HOST_SESSION_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours
export const SESSION_COOKIE_NAME = 'proflio_session';
export const HOST_COOKIE_NAME = 'proflio_host_session';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(keyHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function createSession(userId: string): { token: string; expiresAt: string } {
  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  const db = readDb();
  const now = Date.now();
  db.sessions = db.sessions.filter((s) => new Date(s.expires_at).getTime() > now);
  db.sessions.push({
    token_hash: hashToken(token),
    user_id: userId,
    expires_at: expiresAt,
    created_at: new Date().toISOString(),
  });
  writeDb(db);
  return { token, expiresAt };
}

export function revokeSession(token: string): void {
  const tokenHash = hashToken(token);
  const db = readDb();
  const before = db.sessions.length;
  db.sessions = db.sessions.filter((s) => s.token_hash !== tokenHash);
  if (db.sessions.length !== before) {
    writeDb(db);
  }
}

export function createHostSession(email: string): { token: string; expiresAt: string } {
  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + HOST_SESSION_TTL_MS).toISOString();
  const db = readDb();
  const now = Date.now();
  db.host_sessions = db.host_sessions.filter((s) => new Date(s.expires_at).getTime() > now);
  db.host_sessions.push({
    token_hash: hashToken(token),
    email,
    expires_at: expiresAt,
    created_at: new Date().toISOString(),
  });
  writeDb(db);
  return { token, expiresAt };
}

export function revokeHostSession(token: string): void {
  const tokenHash = hashToken(token);
  const db = readDb();
  const before = db.host_sessions.length;
  db.host_sessions = db.host_sessions.filter((s) => s.token_hash !== tokenHash);
  if (db.host_sessions.length !== before) {
    writeDb(db);
  }
}

function appendSetCookie(res: Response, cookieStr: string): void {
  const existing = res.getHeader('Set-Cookie');
  if (!existing) {
    res.setHeader('Set-Cookie', [cookieStr]);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookieStr]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), cookieStr]);
  }
}

export function setSessionCookie(res: Response, token: string): void {
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  appendSetCookie(
    res,
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

export function clearSessionCookie(res: Response): void {
  appendSetCookie(
    res,
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

export function setHostCookie(res: Response, token: string): void {
  const maxAge = Math.floor(HOST_SESSION_TTL_MS / 1000);
  appendSetCookie(
    res,
    `${HOST_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

export function clearHostCookie(res: Response): void {
  appendSetCookie(
    res,
    `${HOST_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      result[key] = decodeURIComponent(val);
    }
  }
  return result;
}

export function extractToken(req: Request): { token: string | null; viaCookie: boolean } {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return { token: bearer, viaCookie: false };
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) {
    return { token: cookieToken, viaCookie: true };
  }
  return { token: null, viaCookie: false };
}

export function extractHostToken(req: Request): { token: string | null; viaCookie: boolean } {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return { token: bearer, viaCookie: false };
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[HOST_COOKIE_NAME];
  if (cookieToken) {
    return { token: cookieToken, viaCookie: true };
  }
  return { token: null, viaCookie: false };
}

export function toPublicProfile(record: ProfileRecord): Profile {
  return {
    user_id: record.user_id,
    email: record.email,
    display_name: record.display_name,
    email_verified: record.email_verified,
    user_category: record.user_category,
    age_band: record.age_band,
    role: record.role,
    created_at: record.created_at,
    updated_at: record.updated_at,
  };
}

export interface AuthedRequest extends Request {
  user?: ProfileRecord;
  sessionToken?: string;
}

export interface HostAuthedRequest extends Request {
  hostEmail?: string;
  hostToken?: string;
}

function isMutatingMethod(method: string): boolean {
  return method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE';
}

function passesCsrfCheck(req: Request): boolean {
  if (!isMutatingMethod(req.method)) return true;
  if (req.headers['x-requested-with'] === 'Proflio') return true;
  const origin = req.headers.origin;
  const forwardedHost = req.headers['x-forwarded-host'] || req.headers.host;
  if (origin && forwardedHost) {
    try {
      const originHost = new URL(origin).host;
      const expectedHost = Array.isArray(forwardedHost)
        ? forwardedHost[0]
        : forwardedHost.split(',')[0].trim();
      return originHost === expectedHost;
    } catch {
      return false;
    }
  }
  return false;
}

export function touchLastActive(userId: string): void {
  const db = readDb();
  const record = db.profiles.find((p) => p.user_id === userId);
  if (!record) return;
  const lastMs = new Date(record.last_active_at || 0).getTime();
  // Throttle disk writes to once every 30 seconds per user
  if (Date.now() - lastMs >= 30_000) {
    record.last_active_at = new Date().toISOString();
    writeDb(db);
  }
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const { token, viaCookie } = extractToken(req);
  if (!token) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }
  if (viaCookie && !passesCsrfCheck(req)) {
    res.status(403).json({ error: 'Request origin could not be verified.' });
    return;
  }
  const db = readDb();
  const tokenHash = hashToken(token);
  const session = db.sessions.find((s) => s.token_hash === tokenHash);
  if (!session || new Date(session.expires_at).getTime() < Date.now()) {
    res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
    return;
  }
  const user = db.profiles.find((p) => p.user_id === session.user_id);
  if (!user) {
    res.status(401).json({ error: 'Account not found. Please sign in again.' });
    return;
  }
  touchLastActive(user.user_id);
  req.user = user;
  req.sessionToken = token;
  next();
}

export function requireVerified(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, next);
}

export function getHostEnvConfig(): { email: string; password: string } {
  return {
    email: (process.env.HOST_ADMIN_EMAIL || '').trim().toLowerCase(),
    password: process.env.HOST_ADMIN_PASSWORD || '',
  };
}

export function getHostAuthState(): {
  needsSetup: boolean;
  configuredEmailHint: string;
  envConfigured: boolean;
} {
  const env = getHostEnvConfig();
  if (env.password.trim().length > 0) {
    return {
      needsSetup: false,
      configuredEmailHint: env.email || 'profilio.resume@gmail.com',
      envConfigured: true,
    };
  }
  const db = readDb();
  if (db.host_credential) {
    return {
      needsSetup: false,
      configuredEmailHint: db.host_credential.email,
      envConfigured: false,
    };
  }
  return {
    needsSetup: true,
    configuredEmailHint: env.email || 'profilio.resume@gmail.com',
    envConfigured: false,
  };
}

export function verifyHostCredentials(email: string, password: string): boolean {
  const cleanEmail = email.trim().toLowerCase();
  const env = getHostEnvConfig();
  // Configured environment secret always overrides any claimed fallback hash
  if (env.password.trim().length > 0) {
    const allowedEmail = env.email || 'profilio.resume@gmail.com';
    return (
      cleanEmail === allowedEmail &&
      timingSafeStringEqual(password, env.password)
    );
  }
  const db = readDb();
  if (!db.host_credential) return false;
  return (
    cleanEmail === db.host_credential.email.toLowerCase() &&
    verifyPassword(password, db.host_credential.password_hash)
  );
}

export function requireHost(req: HostAuthedRequest, res: Response, next: NextFunction): void {
  const { token, viaCookie } = extractHostToken(req);
  if (!token) {
    res.status(401).json({ error: 'Host sign-in required.' });
    return;
  }
  if (viaCookie && !passesCsrfCheck(req)) {
    res.status(403).json({ error: 'Request origin could not be verified.' });
    return;
  }
  const db = readDb();
  const tokenHash = hashToken(token);
  const session = db.host_sessions.find((s) => s.token_hash === tokenHash);
  if (!session || new Date(session.expires_at).getTime() < Date.now()) {
    res.status(401).json({ error: 'Host session expired. Please sign in again.' });
    return;
  }
  req.hostEmail = session.email;
  req.hostToken = token;
  next();
}
