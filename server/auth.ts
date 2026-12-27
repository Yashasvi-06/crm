import crypto from 'crypto';
import type { UserRole } from '../src/types.ts';

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  return configured && configured.length >= 16 ? configured : EPHEMERAL_FALLBACK_SECRET;
}

export interface SessionTokenClaims {
  sub: string;
  role: UserRole;
  jti: string;
  authMethod: 'password' | 'demo_sandbox';
  iat: number;
  exp: number;
}

export function issueSessionToken(
  userId: string,
  role: UserRole,
  authMethod: 'password' | 'demo_sandbox',
  ttlHours = 8,
): { token: string; jti: string; expiresAt: string } {
  const now = Math.floor(Date.now() / 1000);
  const exp = now + ttlHours * 3600;
  const jti = `sess-${crypto.randomBytes(8).toString('hex')}`;
  const payload: SessionTokenClaims = {
    sub: userId,
    role,
    jti,
    authMethod,
    iat: now,
    exp,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encodedPayload)
    .digest('base64url');

  return {
    token: `${encodedPayload}.${signature}`,
    jti,
    expiresAt: new Date(exp * 1000).toISOString(),
  };
}

export function verifySessionToken(rawToken: string | undefined): SessionTokenClaims | null {
  if (!rawToken || typeof rawToken !== 'string') return null;
  const parts = rawToken.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, signature] = parts;
  if (!encodedPayload || !signature) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encodedPayload)
    .digest('base64url');

  const actualBuf = Buffer.from(signature, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (actualBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(actualBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as SessionTokenClaims;
    if (!parsed.sub || !parsed.role || !parsed.exp || !parsed.jti) return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    if (!['counsellor', 'team_leader', 'manager'].includes(parsed.role)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function maskPhone(phone: string): string {
  const cleaned = phone.trim();
  const digits = cleaned.replace(/\D/g, '');
  if (digits.length < 4) return '•••• ••••';
  const last4 = digits.slice(-4);
  const countryPrefix = cleaned.startsWith('+') ? cleaned.split(' ')[0] : '';
  return countryPrefix ? `${countryPrefix} ••••• •${last4}` : `••••••${last4}`;
}

export function maskEmail(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return '••••@••••';
  const [local, domain] = parts;
  const prefix = local.slice(0, Math.min(2, local.length));
  const domainParts = domain.split('.');
  const tld = domainParts.length > 1 ? domainParts[domainParts.length - 1] : 'com';
  return `${prefix}••••@••••.${tld}`;
}
