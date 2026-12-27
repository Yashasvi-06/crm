import crypto from 'crypto';
import type { AuditLogEntry } from '../src/types.ts';

export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_MINUTES = 15;

export function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasswordScrypt(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derived = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derived.length) return false;
    return crypto.timingSafeEqual(keyBuf, derived);
  } catch {
    return false;
  }
}

export function computeAuditHash(params: {
  prevHash: string;
  id: string;
  timestamp: string;
  actorId: string;
  action: string;
  detail: string;
  ipAddress: string;
}): string {
  const material = [
    params.prevHash,
    params.id,
    params.timestamp,
    params.actorId,
    params.action,
    params.detail,
    params.ipAddress,
  ].join('|');
  return crypto.createHash('sha256').update(material).digest('hex');
}

export function sealAuditChain(entries: AuditLogEntry[]): AuditLogEntry[] {
  // Oldest entry first when sealing forward
  const chronological = [...entries].reverse();
  let prevHash = 'GENESIS';
  const sealedChrono = chronological.map((entry) => {
    const entryHash = computeAuditHash({
      prevHash,
      id: entry.id,
      timestamp: entry.timestamp,
      actorId: entry.actorId,
      action: entry.action,
      detail: entry.detail,
      ipAddress: entry.ipAddress,
    });
    const updated: AuditLogEntry = { ...entry, prevHash, entryHash };
    prevHash = entryHash;
    return updated;
  });
  return sealedChrono.reverse();
}

export function verifyAuditChain(entries: AuditLogEntry[]): {
  valid: boolean;
  checkedCount: number;
  brokenAtId: string | null;
} {
  const chronological = [...entries].reverse();
  let expectedPrev = 'GENESIS';
  for (const entry of chronological) {
    if (entry.prevHash !== expectedPrev) {
      return { valid: false, checkedCount: chronological.length, brokenAtId: entry.id };
    }
    const recomputed = computeAuditHash({
      prevHash: expectedPrev,
      id: entry.id,
      timestamp: entry.timestamp,
      actorId: entry.actorId,
      action: entry.action,
      detail: entry.detail,
      ipAddress: entry.ipAddress,
    });
    if (entry.entryHash !== recomputed) {
      return { valid: false, checkedCount: chronological.length, brokenAtId: entry.id };
    }
    expectedPrev = recomputed;
  }
  return { valid: true, checkedCount: chronological.length, brokenAtId: null };
}

export function verifyWebhookSignature(rawBody: string, signatureHeader: string | undefined): {
  valid: boolean;
  secretConfigured: boolean;
} {
  const secret = process.env.WEBHOOK_SECRET?.trim();
  if (!secret) {
    return { valid: false, secretConfigured: false };
  }
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) {
    return { valid: false, secretConfigured: true };
  }
  const providedHex = signatureHeader.slice('sha256='.length).trim();
  const expectedHex = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  try {
    const a = Buffer.from(providedHex, 'hex');
    const b = Buffer.from(expectedHex, 'hex');
    if (a.length !== b.length) return { valid: false, secretConfigured: true };
    return { valid: crypto.timingSafeEqual(a, b), secretConfigured: true };
  } catch {
    return { valid: false, secretConfigured: true };
  }
}

export function getAllowedOfficePrefixes(): string[] {
  const configured = process.env.OFFICE_ALLOWED_IPS?.trim();
  if (configured) {
    return configured
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return ['127.0.0.1', '::1', '::ffff:127.0.0.1', '10.', '192.168.', '172.16.'];
}

export function isIpAllowedByOfficePolicy(ip: string, strictMode: boolean): boolean {
  if (!strictMode) return true;
  const prefixes = getAllowedOfficePrefixes();
  return prefixes.some((prefix) => ip === prefix || ip.startsWith(prefix));
}
