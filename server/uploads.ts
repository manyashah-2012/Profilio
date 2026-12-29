import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const UPLOAD_DIR = path.resolve(process.cwd(), 'data', 'private-uploads');
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
const SIGNED_URL_TTL_MS = 10 * 60 * 1000; // 10 minutes

const EPHEMERAL_SIGNING_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  const configured = process.env.FILE_SIGNING_SECRET?.trim();
  return configured || EPHEMERAL_SIGNING_SECRET;
}

function ensureUploadDir(): void {
  if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true, mode: 0o700 });
  }
}

export const ALLOWED_CERTIFICATE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
]);

export const ALLOWED_PROJECT_MEDIA_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
]);

const EXT_BY_MIME: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

function matchesMagicBytes(buf: Buffer, mimeType: string): boolean {
  if (buf.length < 12) return false;
  if (mimeType === 'image/png') {
    return (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }
  if (mimeType === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimeType === 'image/webp') {
    return (
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (mimeType === 'application/pdf') {
    return buf.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  return false;
}

export function sanitizeFilename(name: string): string {
  const base = path.basename(name || 'file').replace(/[^a-zA-Z0-9._ -]/g, '_');
  return base.slice(0, 120) || 'file';
}

export function savePrivateBase64File(
  base64Data: string,
  mimeType: string,
  originalFilename: string,
  allowedSet: Set<string>
): { storageName: string; fileSize: number; sanitizedName: string; mimeType: string } {
  const normalizedMime = mimeType.trim().toLowerCase();
  if (!allowedSet.has(normalizedMime)) {
    throw new Error('Unsupported file format. Please upload a PNG, JPEG, WebP, or PDF file.');
  }

  const cleanedBase64 = base64Data.includes(',')
    ? base64Data.slice(base64Data.indexOf(',') + 1)
    : base64Data;

  const buffer = Buffer.from(cleanedBase64, 'base64');
  if (buffer.length === 0) {
    throw new Error('The uploaded file appears to be empty.');
  }
  if (buffer.length > MAX_UPLOAD_BYTES) {
    throw new Error('File exceeds the 5 MB maximum upload size.');
  }
  if (!matchesMagicBytes(buffer, normalizedMime)) {
    throw new Error('File content does not match the declared file type.');
  }

  ensureUploadDir();
  const ext = EXT_BY_MIME[normalizedMime] || 'bin';
  const storageName = `${crypto.randomUUID()}.${ext}`;
  const resolved = resolveSafeUploadPath(storageName);
  fs.writeFileSync(resolved, buffer, { mode: 0o600 });

  return {
    storageName,
    fileSize: buffer.length,
    sanitizedName: sanitizeFilename(originalFilename),
    mimeType: normalizedMime,
  };
}

export function resolveSafeUploadPath(storageName: string): string {
  const cleanName = path.basename(storageName);
  const resolved = path.resolve(UPLOAD_DIR, cleanName);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep)) {
    throw new Error('Invalid file path.');
  }
  return resolved;
}

export function deletePrivateFile(storageName: string | null | undefined): void {
  if (!storageName) return;
  try {
    const resolved = resolveSafeUploadPath(storageName);
    if (fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
  } catch {
    // Best-effort cleanup
  }
}

export function createSignedFileUrl(
  kind: 'certificate' | 'project-media',
  recordId: string,
  userId: string
): string {
  const expires = Date.now() + SIGNED_URL_TTL_MS;
  const payload = `${kind}:${recordId}:${userId}:${expires}`;
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');
  return `/api/files/${kind}/${encodeURIComponent(recordId)}?uid=${encodeURIComponent(userId)}&expires=${expires}&sig=${sig}`;
}

export function verifySignedFileQuery(
  kind: 'certificate' | 'project-media',
  recordId: string,
  userId: string,
  expiresRaw: string,
  sigRaw: string
): boolean {
  const expires = Number(expiresRaw);
  if (!Number.isFinite(expires) || expires < Date.now()) {
    return false;
  }
  const payload = `${kind}:${recordId}:${userId}:${expires}`;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');
  const candidateBuf = Buffer.from(sigRaw);
  const expectedBuf = Buffer.from(expectedSig);
  if (candidateBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(candidateBuf, expectedBuf);
}
