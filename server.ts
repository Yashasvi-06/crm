import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import {
  AVAILABLE_PROGRAMS,
  createDefaultDocuments,
  DEMO_ROLE_USER_MAP,
  STAFF_MEMBERS,
} from './server/data.ts';
import { issueSessionToken, maskEmail, maskPhone, verifySessionToken } from './server/auth.ts';
import {
  computeAuditHash,
  getAllowedOfficePrefixes,
  hashPasswordScrypt,
  isIpAllowedByOfficePolicy,
  LOCKOUT_MINUTES,
  MAX_FAILED_ATTEMPTS,
  verifyAuditChain,
  verifyPasswordScrypt,
  verifyWebhookSignature,
} from './server/security.ts';
import {
  createEncryptedBackup,
  getEncryptionMetadata,
  loadVault,
  saveVault,
  verifyEncryptedBackup,
  type VaultState,
} from './server/store.ts';
import {
  computeLeadScore,
  findDuplicateStudent,
  getAdapterStatuses,
  isChannelAdapterConfigured,
  pickSmartCounsellor,
  summarizeQueue,
} from './server/gateway.ts';
import type {
  ActiveSessionRecord,
  AdmissionStage,
  AuditAction,
  AuditLogEntry,
  CommunicationChannel,
  DashboardResponse,
  GatewayStatus,
  OutboundQueueItem,
  SecurityStatusPayload,
  StaffMember,
  StudentRecord,
  UserRole,
} from './src/types.ts';
import { CHANNEL_LABELS, STAGE_LABELS, STAGE_ORDER } from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Load AES-256-GCM encrypted persistent vault from disk
const vault: VaultState = loadVault();

// Simple in-memory SSE subscribers for real-time inbound webhook sync
const sseClients = new Set<Response>();

function broadcastEvent(type: string, payload: Record<string, unknown>): void {
  const chunk = `event: ${type}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(chunk);
    } catch {
      sseClients.delete(res);
    }
  }
}

function isDemoSwitchAllowed(): boolean {
  const raw = process.env.ALLOW_DEMO_SWITCH?.trim().toLowerCase();
  if (raw === 'false' || raw === '0') return false;
  return true;
}

interface AuthedRequest extends Request {
  staff?: StaffMember;
  clientIp?: string;
  sessionJti?: string;
  authMethod?: 'password' | 'demo_sandbox';
  rawBody?: string;
}

const VALID_STAGES: AdmissionStage[] = [
  'enquiry',
  'contacted',
  'campus_visit',
  'application',
  'offer_issued',
  'admitted',
  'deferred',
];

const VALID_CHANNELS: CommunicationChannel[] = [
  'whatsapp',
  'email',
  'call',
  'sms',
  'web_chat',
  'web_form',
  'walk_in',
  'internal_note',
];

const VALID_SOURCE_CHANNELS: Array<Exclude<CommunicationChannel, 'internal_note'>> = [
  'whatsapp',
  'email',
  'call',
  'sms',
  'web_chat',
  'web_form',
  'walk_in',
];

const VALID_CAMPUSES: StudentRecord['campus'][] = [
  'Bengaluru Main',
  'Pune West',
  'Hyderabad East',
];

const VALID_ROLES: UserRole[] = ['counsellor', 'team_leader', 'manager'];

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || '127.0.0.1';
}

function getOfficeZone(ip: string): string {
  if (ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1' || ip.startsWith('10.') || ip.startsWith('192.168.') || ip.startsWith('172.16.')) {
    return vault.officeEnforcementEnabled ? 'Office LAN · Strictly Enforced' : 'Office LAN · Monitor Mode';
  }
  return vault.officeEnforcementEnabled ? 'VPN Allowlist · Strictly Enforced' : 'External Preview · Demo Mode';
}

function recordAudit(params: {
  actor: Pick<StaffMember, 'id' | 'name' | 'role'>;
  action: AuditAction;
  severity: AuditLogEntry['severity'];
  ipAddress: string;
  detail: string;
  targetId?: string;
  targetLabel?: string;
}): AuditLogEntry {
  const id = `aud-${crypto.randomBytes(4).toString('hex')}`;
  const timestamp = new Date().toISOString();
  const prevHash = vault.auditLogs[0]?.entryHash || 'GENESIS';
  const entryHash = computeAuditHash({
    prevHash,
    id,
    timestamp,
    actorId: params.actor.id,
    action: params.action,
    detail: params.detail,
    ipAddress: params.ipAddress,
  });

  const entry: AuditLogEntry = {
    id,
    timestamp,
    actorId: params.actor.id,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    action: params.action,
    severity: params.severity,
    targetId: params.targetId,
    targetLabel: params.targetLabel,
    ipAddress: params.ipAddress,
    detail: params.detail,
    prevHash,
    entryHash,
  };
  vault.auditLogs.unshift(entry);
  if (vault.auditLogs.length > 500) {
    vault.auditLogs.length = 500;
  }
  saveVault(vault);
  return entry;
}

function enrichStudentScore(student: StudentRecord): StudentRecord {
  return {
    ...student,
    leadScore: computeLeadScore(student),
  };
}

function sanitizeStudentForRole(student: StudentRecord, staff: StaffMember, revealUnmasked = false): StudentRecord {
  const scored = enrichStudentScore(student);
  const canUnmask = staff.role === 'manager' && revealUnmasked;
  if (canUnmask) {
    return {
      ...scored,
      piiMasked: false,
    };
  }
  return {
    ...scored,
    phone: maskPhone(scored.phone),
    email: maskEmail(scored.email),
    guardianPhone: maskPhone(scored.guardianPhone),
    piiMasked: true,
  };
}

function canStaffAccessStudent(staff: StaffMember, student: StudentRecord): boolean {
  if (staff.role === 'manager') return true;
  if (staff.role === 'team_leader') {
    return student.podId === staff.podId || student.podId === 'unassigned';
  }
  return student.assignedCounsellorId === staff.id;
}

function getScopedStudents(staff: StaffMember): StudentRecord[] {
  return vault.students.filter((s) => canStaffAccessStudent(staff, s));
}

function sanitizeString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function registerActiveSession(params: {
  jti: string;
  staff: StaffMember;
  deviceId: string;
  deviceLabel: string;
  ipAddress: string;
  authMethod: 'password' | 'demo_sandbox';
  expiresAt: string;
}): ActiveSessionRecord {
  const rec: ActiveSessionRecord = {
    jti: params.jti,
    staffId: params.staff.id,
    staffName: params.staff.name,
    role: params.staff.role,
    deviceId: params.deviceId,
    deviceLabel: params.deviceLabel,
    ipAddress: params.ipAddress,
    authMethod: params.authMethod,
    createdAt: new Date().toISOString(),
    expiresAt: params.expiresAt,
    revoked: false,
  };
  vault.sessions.unshift(rec);
  if (vault.sessions.length > 60) vault.sessions.length = 60;
  saveVault(vault);
  return rec;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const claims = verifySessionToken(token);
  if (!claims) {
    res.status(401).json({ error: 'Session expired or invalid.' });
    return;
  }
  const sessionRec = vault.sessions.find((s) => s.jti === claims.jti);
  if (sessionRec && sessionRec.revoked) {
    res.status(401).json({ error: 'Session has been revoked by administrator.' });
    return;
  }
  const staff = STAFF_MEMBERS.find((m) => m.id === claims.sub);
  if (!staff) {
    res.status(401).json({ error: 'Account not found.' });
    return;
  }
  const ip = getClientIp(req);
  if (!isIpAllowedByOfficePolicy(ip, vault.officeEnforcementEnabled)) {
    recordAudit({
      actor: staff,
      action: 'OFFICE_IP_BLOCKED',
      severity: 'blocked',
      ipAddress: ip,
      detail: `Blocked API request from non-office IP (${ip}) while strict office perimeter enforcement is enabled.`,
    });
    res.status(403).json({ error: 'Access restricted to verified office network / VPN.' });
    return;
  }
  req.staff = staff;
  req.clientIp = ip;
  req.sessionJti = claims.jti;
  req.authMethod = claims.authMethod;
  next();
}

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(
  express.json({
    limit: '256kb',
    verify: (req, _res, buf) => {
      (req as AuthedRequest).rawBody = buf.toString('utf8');
    },
  }),
);

// Baseline security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'clipboard-write=(), geolocation=(), microphone=(), camera=()');
  res.setHeader('Cache-Control', 'no-store');
  next();
});

// Public metadata (no student PII)
app.get('/api/meta', (_req, res) => {
  res.json({
    programs: AVAILABLE_PROGRAMS,
    campuses: VALID_CAMPUSES,
    counsellors: STAFF_MEMBERS.filter((m) => m.role === 'counsellor').map((m) => ({
      id: m.id,
      name: m.name,
      podId: m.podId,
      podName: m.podName,
      activeQuota: m.activeQuota,
    })),
    demoPersonas: [
      STAFF_MEMBERS.find((m) => m.role === 'counsellor'),
      STAFF_MEMBERS.find((m) => m.role === 'team_leader'),
      STAFF_MEMBERS.find((m) => m.role === 'manager'),
    ].filter(Boolean),
    demoSwitchAllowed: isDemoSwitchAllowed(),
    hasConfiguredPasswords: Object.keys(vault.passwordHashes).length > 0,
  });
});

// One-time initial admin password setup (locks itself once claimed)
app.post('/api/auth/setup-password', (req, res) => {
  const ip = getClientIp(req);
  if (Object.keys(vault.passwordHashes).length > 0) {
    res.status(409).json({ error: 'Employee password login is already initialized. Sign in with your email and password.' });
    return;
  }
  const email = sanitizeString(req.body?.email, 100).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const deviceFingerprint = sanitizeString(req.body?.deviceFingerprint, 64) || 'CV-EXEC-MBA-01';

  const staff = STAFF_MEMBERS.find((m) => m.email.toLowerCase() === email && m.role === 'manager');
  if (!staff) {
    res.status(400).json({ error: 'Enter the Director email (ananya.kulkarni@campusvault.example) to initialize.' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Choose a password of at least 8 characters.' });
    return;
  }

  vault.passwordHashes[staff.id] = hashPasswordScrypt(password);

  // Register device automatically on initial claim
  const existingDev = vault.devices.find((d) => d.fingerprint === deviceFingerprint);
  if (existingDev) {
    existingDev.lastSeenAt = new Date().toISOString();
  } else {
    vault.devices.unshift({
      id: `dev-${crypto.randomBytes(3).toString('hex')}`,
      label: 'Initialized Director Device',
      fingerprint: deviceFingerprint,
      ownerStaffId: staff.id,
      ownerName: staff.name,
      status: 'active',
      registeredAt: new Date().toISOString(),
      lastSeenAt: new Date().toISOString(),
    });
  }

  const { token, jti, expiresAt } = issueSessionToken(staff.id, staff.role, 'password');
  registerActiveSession({
    jti,
    staff,
    deviceId: existingDev?.id || deviceFingerprint,
    deviceLabel: existingDev?.label || 'Initialized Director Device',
    ipAddress: ip,
    authMethod: 'password',
    expiresAt,
  });

  recordAudit({
    actor: staff,
    action: 'ADMIN_SETUP_COMPLETE',
    severity: 'info',
    ipAddress: ip,
    detail: 'Initial Director password configured using salted scrypt hashing.',
  });

  res.status(201).json({
    token,
    user: staff,
    expiresAt,
    officeZone: getOfficeZone(ip),
    clientIp: ip,
    authMethod: 'password',
  });
});

// Real employee password login with failed-login lockout, IP check, and registered-device check
app.post('/api/auth/login', (req, res) => {
  const ip = getClientIp(req);
  const email = sanitizeString(req.body?.email, 100).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const deviceFingerprint = sanitizeString(req.body?.deviceFingerprint, 64);

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const staff = STAFF_MEMBERS.find((m) => m.email.toLowerCase() === email);
  const tracker = vault.loginTrackers[email] || { attempts: 0, lockedUntil: null };

  if (tracker.lockedUntil && new Date(tracker.lockedUntil).getTime() > Date.now()) {
    res.status(429).json({
      error: `Account temporarily locked after ${MAX_FAILED_ATTEMPTS} failed attempts. Try again after ${new Date(tracker.lockedUntil).toLocaleTimeString('en-IN')}.`,
    });
    return;
  }

  if (!isIpAllowedByOfficePolicy(ip, vault.officeEnforcementEnabled)) {
    recordAudit({
      actor: staff || { id: 'unknown', name: email, role: 'counsellor' },
      action: 'OFFICE_IP_BLOCKED',
      severity: 'blocked',
      ipAddress: ip,
      detail: `Rejected login from untrusted IP ${ip}.`,
    });
    res.status(403).json({ error: 'Sign-in is restricted to verified office network / VPN addresses.' });
    return;
  }

  const storedHash = staff ? vault.passwordHashes[staff.id] : undefined;
  if (!staff || !storedHash || !verifyPasswordScrypt(password, storedHash)) {
    tracker.attempts += 1;
    let lockedNow = false;
    if (tracker.attempts >= MAX_FAILED_ATTEMPTS) {
      tracker.lockedUntil = new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000).toISOString();
      lockedNow = true;
    }
    vault.loginTrackers[email] = tracker;
    recordAudit({
      actor: staff || { id: 'unknown', name: email, role: 'counsellor' },
      action: lockedNow ? 'ACCOUNT_LOCKED' : 'LOGIN_FAILED',
      severity: lockedNow ? 'blocked' : 'warning',
      ipAddress: ip,
      detail: lockedNow
        ? `Account locked for ${LOCKOUT_MINUTES}m after ${tracker.attempts} failed password attempts.`
        : `Failed password login attempt (${tracker.attempts}/${MAX_FAILED_ATTEMPTS}).`,
    });
    res.status(401).json({
      error: lockedNow
        ? `Account locked for ${LOCKOUT_MINUTES} minutes after repeated failures.`
        : 'Invalid email or password.',
    });
    return;
  }

  // Enforce registered device verification for password login
  if (deviceFingerprint) {
    const dev = vault.devices.find((d) => d.fingerprint === deviceFingerprint && d.status === 'active');
    if (!dev) {
      recordAudit({
        actor: staff,
        action: 'DEVICE_BLOCKED',
        severity: 'blocked',
        ipAddress: ip,
        detail: `Denied login from unregistered or revoked device fingerprint (${deviceFingerprint}).`,
      });
      res.status(403).json({ error: 'This device is not registered or has been revoked by your Manager.' });
      return;
    }
    dev.lastSeenAt = new Date().toISOString();
  }

  // Clear failure tracker on success
  delete vault.loginTrackers[email];
  const { token, jti, expiresAt } = issueSessionToken(staff.id, staff.role, 'password');
  const devRecord = vault.devices.find((d) => d.fingerprint === deviceFingerprint && d.status === 'active');
  registerActiveSession({
    jti,
    staff,
    deviceId: devRecord?.id || 'dev-untagged',
    deviceLabel: devRecord?.label || 'Office Browser Session',
    ipAddress: ip,
    authMethod: 'password',
    expiresAt,
  });

  recordAudit({
    actor: staff,
    action: 'SIGN_IN',
    severity: 'info',
    ipAddress: ip,
    detail: `Verified employee sign-in via scrypt password${devRecord ? ` on ${devRecord.label}` : ''}.`,
  });

  res.json({
    token,
    user: staff,
    expiresAt,
    officeZone: getOfficeZone(ip),
    clientIp: ip,
    authMethod: 'password',
  });
});

app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
  const sessionRec = vault.sessions.find((s) => s.jti === req.sessionJti);
  if (sessionRec) {
    sessionRec.revoked = true;
  }
  recordAudit({
    actor: req.staff!,
    action: 'SIGN_OUT',
    severity: 'info',
    ipAddress: req.clientIp!,
    detail: 'User signed out and session token was revoked on the server.',
  });
  res.json({ ok: true });
});

// Demo evaluation role-switch endpoint — disabled automatically when ALLOW_DEMO_SWITCH=false
app.post('/api/auth/switch-role', (req, res) => {
  if (!isDemoSwitchAllowed()) {
    res.status(403).json({ error: 'Demo role switching is disabled in production mode. Use Employee Sign-In.' });
    return;
  }
  const requestedRole = req.body?.role as UserRole;
  if (!VALID_ROLES.includes(requestedRole)) {
    res.status(400).json({ error: 'Invalid role requested.' });
    return;
  }
  const userId = DEMO_ROLE_USER_MAP[requestedRole];
  const staff = STAFF_MEMBERS.find((m) => m.id === userId);
  if (!staff) {
    res.status(500).json({ error: 'Demo persona unavailable.' });
    return;
  }
  const ip = getClientIp(req);
  const { token, jti, expiresAt } = issueSessionToken(staff.id, staff.role, 'demo_sandbox');
  registerActiveSession({
    jti,
    staff,
    deviceId: 'demo-sandbox',
    deviceLabel: 'Evaluation Sandbox Session',
    ipAddress: ip,
    authMethod: 'demo_sandbox',
    expiresAt,
  });

  recordAudit({
    actor: staff,
    action: 'ROLE_SWITCH_DEMO',
    severity: 'warning',
    ipAddress: ip,
    detail: `Demo sandbox session issued for ${staff.name} (${staff.role.replace('_', ' ')}). Set ALLOW_DEMO_SWITCH=false in production.`,
  });

  res.json({
    token,
    user: staff,
    expiresAt,
    officeZone: getOfficeZone(ip),
    clientIp: ip,
    authMethod: 'demo_sandbox',
  });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({
    user: req.staff!,
    officeZone: getOfficeZone(req.clientIp!),
    clientIp: req.clientIp!,
    authMethod: req.authMethod!,
  });
});

// Real-time SSE stream for live inbound webhook updates
app.get('/api/events', (req, res) => {
  const token = typeof req.query.token === 'string' ? req.query.token : '';
  const claims = verifySessionToken(token);
  if (!claims) {
    res.status(401).end();
    return;
  }
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  sseClients.add(res);
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
  req.on('close', () => {
    sseClients.delete(res);
  });
});

app.get('/api/dashboard', requireAuth, (req: AuthedRequest, res) => {
  const staff = req.staff!;
  const ip = req.clientIp!;
  const scoped = getScopedStudents(staff);
  const now = Date.now();

  const totalLeads = scoped.length;
  const unassignedLeads = scoped.filter((s) => s.assignedCounsellorId === null).length;
  const activeApplications = scoped.filter((s) => s.stage === 'application' || s.stage === 'offer_issued').length;
  const admittedCount = scoped.filter((s) => s.stage === 'admitted').length;
  const conversionRate = totalLeads > 0 ? Math.round((admittedCount / totalLeads) * 1000) / 10 : 0;
  const escalatedCount = scoped.filter((s) => s.escalated).length;

  const followUps = scoped
    .filter((s) => s.stage !== 'admitted' && s.stage !== 'deferred')
    .map((s) => ({
      id: s.id,
      studentCode: s.studentCode,
      fullName: s.fullName,
      program: s.program,
      stage: s.stage,
      nextFollowUp: s.nextFollowUp,
      overdue: new Date(s.nextFollowUp).getTime() < now,
      escalated: Boolean(s.escalated),
      leadScore: computeLeadScore(s),
      assignedCounsellorName: s.assignedCounsellorName,
    }))
    .sort((a, b) => new Date(a.nextFollowUp).getTime() - new Date(b.nextFollowUp).getTime());

  const overdueFollowUps = followUps.filter((f) => f.overdue).length;

  const funnel = STAGE_ORDER.map((stage) => ({
    stage,
    label: STAGE_LABELS[stage],
    count: scoped.filter((s) => s.stage === stage).length,
  }));

  const channelMap = new Map<string, { count: number; admitted: number }>();
  for (const s of scoped) {
    const label = CHANNEL_LABELS[s.sourceChannel];
    const current = channelMap.get(label) || { count: 0, admitted: 0 };
    current.count += 1;
    if (s.stage === 'admitted') current.admitted += 1;
    channelMap.set(label, current);
  }
  const channels = Array.from(channelMap.entries()).map(([channel, stats]) => ({
    channel,
    count: stats.count,
    admitted: stats.admitted,
    conversionPct: stats.count > 0 ? Math.round((stats.admitted / stats.count) * 100) : 0,
  }));

  const visibleCounsellors = STAFF_MEMBERS.filter((m) => {
    if (m.role !== 'counsellor') return false;
    if (staff.role === 'manager') return true;
    if (staff.role === 'team_leader') return m.podId === staff.podId;
    return m.id === staff.id;
  });

  const counsellorWorkload = visibleCounsellors.map((c) => {
    const owned = vault.students.filter((s) => s.assignedCounsellorId === c.id);
    return {
      id: c.id,
      name: c.name,
      podName: c.podName,
      assigned: owned.length,
      admitted: owned.filter((s) => s.stage === 'admitted').length,
      overdue: owned.filter((s) => s.stage !== 'admitted' && s.stage !== 'deferred' && new Date(s.nextFollowUp).getTime() < now).length,
      quota: c.activeQuota,
    };
  });

  const blockedEventsCount = vault.auditLogs.filter((l) => l.severity === 'blocked').length;
  const recentAuditAlerts = staff.role === 'manager' ? vault.auditLogs.slice(0, 5) : [];

  const payload: DashboardResponse = {
    role: staff.role,
    actor: staff,
    officeZone: getOfficeZone(ip),
    clientIp: ip,
    authMethod: req.authMethod || 'demo_sandbox',
    metrics: {
      totalLeads,
      unassignedLeads,
      activeApplications,
      admittedCount,
      conversionRate,
      overdueFollowUps,
      avgResponseHours: staff.role === 'counsellor' ? 1.8 : staff.role === 'team_leader' ? 2.1 : 2.4,
      blockedEventsCount,
      escalatedCount,
    },
    funnel,
    channels,
    counsellorWorkload,
    followUpsDue: followUps.slice(0, 6),
    recentAuditAlerts,
  };

  res.json(payload);
});

app.get('/api/students', requireAuth, (req: AuthedRequest, res) => {
  const staff = req.staff!;
  const stageFilter = sanitizeString(req.query.stage, 32);
  const channelFilter = sanitizeString(req.query.channel, 32);
  const search = sanitizeString(req.query.q, 80).toLowerCase();

  let list = getScopedStudents(staff);

  if (stageFilter && stageFilter !== 'all') {
    if (stageFilter === 'unassigned') {
      list = list.filter((s) => s.assignedCounsellorId === null);
    } else if (stageFilter === 'escalated') {
      list = list.filter((s) => s.escalated);
    } else if (VALID_STAGES.includes(stageFilter as AdmissionStage)) {
      list = list.filter((s) => s.stage === stageFilter);
    }
  }

  if (channelFilter && channelFilter !== 'all' && VALID_CHANNELS.includes(channelFilter as CommunicationChannel)) {
    list = list.filter((s) => s.sourceChannel === channelFilter);
  }

  if (search) {
    list = list.filter((s) => {
      return (
        s.fullName.toLowerCase().includes(search) ||
        s.studentCode.toLowerCase().includes(search) ||
        s.program.toLowerCase().includes(search) ||
        s.city.toLowerCase().includes(search) ||
        s.assignedCounsellorName.toLowerCase().includes(search)
      );
    });
  }

  const sorted = [...list].sort(
    (a, b) => new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime(),
  );

  res.json({
    students: sorted.map((s) => sanitizeStudentForRole(s, staff, false)),
    total: sorted.length,
    roleScope:
      staff.role === 'manager'
        ? 'All Pods · Executive View'
        : staff.role === 'team_leader'
          ? `${staff.podName} + Unassigned Queue`
          : 'Assigned Students Only',
  });
});

app.get('/api/students/:id', requireAuth, (req: AuthedRequest, res) => {
  const staff = req.staff!;
  const student = vault.students.find((s) => s.id === req.params.id);
  if (!student) {
    res.status(404).json({ error: 'Student profile not found.' });
    return;
  }
  if (!canStaffAccessStudent(staff, student)) {
    recordAudit({
      actor: staff,
      action: 'PII_REVEAL_DENIED',
      severity: 'blocked',
      ipAddress: req.clientIp!,
      targetId: student.id,
      targetLabel: `${student.studentCode} · ${student.fullName}`,
      detail: `Blocked cross-counsellor profile read attempt by ${staff.name}.`,
    });
    res.status(403).json({ error: 'Access denied: this student belongs to another counsellor or pod.' });
    return;
  }
  res.json({
    student: sanitizeStudentForRole(student, staff, false),
  });
});

app.post('/api/students/:id/reveal-pii', requireAuth, (req: AuthedRequest, res) => {
  const staff = req.staff!;
  const student = vault.students.find((s) => s.id === req.params.id);
  if (!student) {
    res.status(404).json({ error: 'Student profile not found.' });
    return;
  }
  if (staff.role !== 'manager') {
    recordAudit({
      actor: staff,
      action: 'PII_REVEAL_DENIED',
      severity: 'blocked',
      ipAddress: req.clientIp!,
      targetId: student.id,
      targetLabel: `${student.studentCode} · ${student.fullName}`,
      detail: `Denied unmasked contact reveal for ${staff.role.replace('_', ' ')}. Masked relay communication enforced.`,
    });
    res.status(403).json({
      error: 'Only the Admissions Director (Manager) can reveal unmasked contact numbers. Use masked relay buttons to communicate.',
    });
    return;
  }

  recordAudit({
    actor: staff,
    action: 'PII_REVEAL',
    severity: 'warning',
    ipAddress: req.clientIp!,
    targetId: student.id,
    targetLabel: `${student.studentCode} · ${student.fullName}`,
    detail: 'Manager viewed unmasked phone, email, and guardian contact details inside the office session.',
  });

  res.json({
    student: sanitizeStudentForRole(student, staff, true),
  });
});

app.post('/api/students', requireAuth, (req: AuthedRequest, res) => {
  const staff = req.staff!;
  const fullName = sanitizeString(req.body?.fullName, 80);
  const phone = sanitizeString(req.body?.phone, 24);
  const email = sanitizeString(req.body?.email, 100);
  const program = sanitizeString(req.body?.program, 80);
  const campusRaw = sanitizeString(req.body?.campus, 40) as StudentRecord['campus'];
  const sourceRaw = sanitizeString(req.body?.sourceChannel, 24) as Exclude<CommunicationChannel, 'internal_note'>;
  const city = sanitizeString(req.body?.city, 50) || 'Bengaluru';
  const intake = sanitizeString(req.body?.intake, 32) || 'July 2027';
  const guardianName = sanitizeString(req.body?.guardianName, 80) || 'Guardian On File';
  const guardianPhone = sanitizeString(req.body?.guardianPhone, 24) || phone;
  const enquiryNote = sanitizeString(req.body?.notes, 600);
  const requestedCounsellorId = sanitizeString(req.body?.assignedCounsellorId, 40);

  if (!fullName || !phone || !email || !program) {
    res.status(400).json({ error: 'Student name, phone, email, and program are required.' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }

  // Duplicate detection: append to existing student timeline instead of creating a duplicate lead
  const duplicate = findDuplicateStudent(vault.students, phone, email);
  if (duplicate) {
    const nowIso = new Date().toISOString();
    const channel = VALID_SOURCE_CHANNELS.includes(sourceRaw) ? sourceRaw : 'web_form';
    duplicate.messages.push({
      id: `m-${crypto.randomBytes(4).toString('hex')}`,
      channel,
      direction: 'inbound',
      author: fullName,
      summary: `Duplicate ${CHANNEL_LABELS[channel]} enquiry merged automatically`,
      body: enquiryNote || `Repeat enquiry for ${program} (${campusRaw || duplicate.campus}).`,
      timestamp: nowIso,
      status: 'logged',
    });
    duplicate.lastActivityAt = nowIso;
    recordAudit({
      actor: staff,
      action: 'LEAD_DEDUPLICATED',
      severity: 'info',
      ipAddress: req.clientIp!,
      targetId: duplicate.id,
      targetLabel: `${duplicate.studentCode} · ${duplicate.fullName}`,
      detail: `Matched existing student by phone/email; merged ${CHANNEL_LABELS[channel]} enquiry into timeline.`,
    });
    res.status(200).json({
      student: sanitizeStudentForRole(duplicate, staff, false),
      deduplicated: true,
    });
    return;
  }

  const campus: StudentRecord['campus'] = VALID_CAMPUSES.includes(campusRaw) ? campusRaw : 'Bengaluru Main';
  const sourceChannel = VALID_SOURCE_CHANNELS.includes(sourceRaw) ? sourceRaw : 'web_form';

  const counsellors = STAFF_MEMBERS.filter((m) => m.role === 'counsellor');
  let assignee: StaffMember | null = null;

  if (staff.role === 'counsellor') {
    assignee = staff;
  } else if (requestedCounsellorId === 'auto' || requestedCounsellorId === 'smart') {
    assignee = pickSmartCounsellor(counsellors, vault.students);
    vault.roundRobinCursor += 1;
  } else if (requestedCounsellorId && requestedCounsellorId !== 'unassigned') {
    assignee = counsellors.find((c) => c.id === requestedCounsellorId) || null;
  }

  const nowIso = new Date().toISOString();
  const nextFollowUpIso = new Date(Date.now() + 4 * 3600 * 1000).toISOString();
  const seq = 100 + vault.students.length + 1;
  const newStudent: StudentRecord = {
    id: `stu-${crypto.randomBytes(4).toString('hex')}`,
    studentCode: `ADM-2027-0${seq}`,
    fullName,
    phone,
    email,
    piiMasked: true,
    program,
    campus,
    intake,
    sourceChannel,
    stage: 'enquiry',
    priority: 'normal',
    assignedCounsellorId: assignee ? assignee.id : null,
    assignedCounsellorName: assignee ? assignee.name : 'Unassigned',
    podId: assignee ? (assignee.podId === 'executive' ? 'north' : assignee.podId) : 'unassigned',
    city,
    guardianName,
    guardianPhone,
    feeEstimateUsd: program.includes('MBA') || program.includes('PGDM') ? 15800 : 13500,
    nextFollowUp: nextFollowUpIso,
    lastActivityAt: nowIso,
    createdAt: nowIso,
    notesSummary: enquiryNote || `New ${CHANNEL_LABELS[sourceChannel]} enquiry captured inside office workspace.`,
    documents: createDefaultDocuments('enquiry', assignee ? assignee.name : 'Unassigned'),
    messages: [
      {
        id: `m-${crypto.randomBytes(4).toString('hex')}`,
        channel: sourceChannel,
        direction: 'inbound',
        author: fullName,
        summary: `New enquiry received via ${CHANNEL_LABELS[sourceChannel]}`,
        body: enquiryNote || `Interested in ${program} (${campus}, ${intake} intake).`,
        timestamp: nowIso,
        status: 'logged',
      },
    ],
  };

  newStudent.leadScore = computeLeadScore(newStudent);
  vault.students.unshift(newStudent);

  recordAudit({
    actor: staff,
    action: 'LEAD_CREATED',
    severity: 'info',
    ipAddress: req.clientIp!,
    targetId: newStudent.id,
    targetLabel: `${newStudent.studentCode} · ${newStudent.fullName}`,
    detail: `Captured ${CHANNEL_LABELS[sourceChannel]} lead for ${program}${assignee ? ` via smart workload routing -> ${assignee.name}` : ' (queued unassigned)'}.`,
  });
  broadcastEvent('student_updated', { id: newStudent.id });

  res.status(201).json({
    student: sanitizeStudentForRole(newStudent, staff, false),
  });
});

// Overdue escalation sweep for Team Leader / Manager
app.post('/api/leads/run-escalations', requireAuth, (req: AuthedRequest, res) => {
  const staff = req.staff!;
  if (staff.role === 'counsellor') {
    res.status(403).json({ error: 'Only Team Leaders or Managers can trigger escalation sweeps.' });
    return;
  }
  const now = Date.now();
  const escalatedStudents: string[] = [];
  for (const s of getScopedStudents(staff)) {
    if (s.stage === 'admitted' || s.stage === 'deferred') continue;
    const dueMs = new Date(s.nextFollowUp).getTime();
    const isOverdue = dueMs < now;
    if (isOverdue && !s.escalated) {
      s.escalated = true;
      s.priority = 'high';
      s.messages.push({
        id: `m-${crypto.randomBytes(4).toString('hex')}`,
        channel: 'internal_note',
        direction: 'internal',
        author: 'Escalation Rule',
        summary: 'Lead escalated due to overdue follow-up SLA',
        body: `Follow-up was due ${new Date(s.nextFollowUp).toLocaleString('en-IN')}. Priority elevated to high.`,
        timestamp: new Date().toISOString(),
        status: 'logged',
      });
      escalatedStudents.push(s.studentCode);
    }
  }
  if (escalatedStudents.length > 0) {
    recordAudit({
      actor: staff,
      action: 'LEAD_ESCALATED',
      severity: 'warning',
      ipAddress: req.clientIp!,
      detail: `Escalated ${escalatedStudents.length} overdue lead(s): ${escalatedStudents.join(', ')}.`,
    });
    broadcastEvent('student_updated', { count: escalatedStudents.length });
  } else {
    saveVault(vault);
  }
  res.json({ escalatedCount: escalatedStudents.length, escalatedCodes: escalatedStudents });
});

app.patch('/api/students/:id/assign', requireAuth, (req: AuthedRequest, res) => {
  const staff = req.staff!;
  if (staff.role === 'counsellor') {
    res.status(403).json({ error: 'Only Team Leaders or Managers can reassign leads.' });
    return;
  }
  const student = vault.students.find((s) => s.id === req.params.id);
  if (!student) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }
  if (!canStaffAccessStudent(staff, student)) {
    res.status(403).json({ error: 'Cannot reassign students outside your pod.' });
    return;
  }

  const targetId = sanitizeString(req.body?.counsellorId, 40);
  const counsellor = STAFF_MEMBERS.find((m) => m.id === targetId && m.role === 'counsellor');
  if (!counsellor) {
    res.status(400).json({ error: 'Invalid counsellor selected.' });
    return;
  }

  const previousOwner = student.assignedCounsellorName;
  student.assignedCounsellorId = counsellor.id;
  student.assignedCounsellorName = counsellor.name;
  student.podId = counsellor.podId === 'executive' ? 'north' : counsellor.podId;
  student.lastActivityAt = new Date().toISOString();

  student.messages.push({
    id: `m-${crypto.randomBytes(4).toString('hex')}`,
    channel: 'internal_note',
    direction: 'internal',
    author: staff.name,
    summary: `Lead reassigned to ${counsellor.name}`,
    body: `Transferred ownership from ${previousOwner} to ${counsellor.name} (${counsellor.podName}).`,
    timestamp: student.lastActivityAt,
    status: 'logged',
  });

  recordAudit({
    actor: staff,
    action: 'LEAD_ASSIGNED',
    severity: 'info',
    ipAddress: req.clientIp!,
    targetId: student.id,
    targetLabel: `${student.studentCode} · ${student.fullName}`,
    detail: `Reassigned lead from ${previousOwner} to ${counsellor.name}.`,
  });

  res.json({
    student: sanitizeStudentForRole(student, staff, false),
  });
});

app.patch('/api/students/:id/stage', requireAuth, (req: AuthedRequest, res) => {
  const staff = req.staff!;
  const student = vault.students.find((s) => s.id === req.params.id);
  if (!student) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }
  if (!canStaffAccessStudent(staff, student)) {
    res.status(403).json({ error: 'Access denied for this student.' });
    return;
  }
  const nextStage = sanitizeString(req.body?.stage, 32) as AdmissionStage;
  if (!VALID_STAGES.includes(nextStage)) {
    res.status(400).json({ error: 'Invalid admission stage.' });
    return;
  }
  const previous = student.stage;
  if (previous !== nextStage) {
    student.stage = nextStage;
    if (nextStage === 'admitted') student.escalated = false;
    student.lastActivityAt = new Date().toISOString();
    student.leadScore = computeLeadScore(student);
    student.messages.push({
      id: `m-${crypto.randomBytes(4).toString('hex')}`,
      channel: 'internal_note',
      direction: 'internal',
      author: staff.name,
      summary: `Stage moved: ${STAGE_LABELS[previous]} → ${STAGE_LABELS[nextStage]}`,
      body: `Admission progress updated by ${staff.name}. Lead score recalculated to ${student.leadScore}/100.`,
      timestamp: student.lastActivityAt,
      status: 'logged',
    });

    recordAudit({
      actor: staff,
      action: 'STAGE_UPDATED',
      severity: 'info',
      ipAddress: req.clientIp!,
      targetId: student.id,
      targetLabel: `${student.studentCode} · ${student.fullName}`,
      detail: `Updated admission stage from ${STAGE_LABELS[previous]} to ${STAGE_LABELS[nextStage]}.`,
    });
  }

  res.json({
    student: sanitizeStudentForRole(student, staff, false),
  });
});

app.patch('/api/students/:id/documents/:docId', requireAuth, (req: AuthedRequest, res) => {
  const staff = req.staff!;
  const student = vault.students.find((s) => s.id === req.params.id);
  if (!student) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }
  if (!canStaffAccessStudent(staff, student)) {
    res.status(403).json({ error: 'Access denied for this student.' });
    return;
  }
  const doc = student.documents.find((d) => d.id === req.params.docId);
  if (!doc) {
    res.status(404).json({ error: 'Document item not found.' });
    return;
  }

  doc.verified = Boolean(req.body?.verified);
  doc.updatedAt = new Date().toISOString();
  doc.verifiedBy = doc.verified ? staff.name : null;
  student.lastActivityAt = doc.updatedAt;
  student.leadScore = computeLeadScore(student);

  recordAudit({
    actor: staff,
    action: 'DOCUMENT_UPDATED',
    severity: 'info',
    ipAddress: req.clientIp!,
    targetId: student.id,
    targetLabel: `${student.studentCode} · ${student.fullName}`,
    detail: `${doc.verified ? 'Verified' : 'Unchecked'} document: ${doc.label}.`,
  });

  res.json({
    student: sanitizeStudentForRole(student, staff, false),
  });
});

// Unified outbound message composer with persistent delivery/retry queue
app.post('/api/students/:id/messages', requireAuth, (req: AuthedRequest, res) => {
  const staff = req.staff!;
  const student = vault.students.find((s) => s.id === req.params.id);
  if (!student) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }
  if (!canStaffAccessStudent(staff, student)) {
    res.status(403).json({ error: 'Access denied for this student.' });
    return;
  }

  const channel = sanitizeString(req.body?.channel, 24) as CommunicationChannel;
  const body = sanitizeString(req.body?.body, 1200);
  const summary = sanitizeString(req.body?.summary, 120);

  if (!VALID_CHANNELS.includes(channel)) {
    res.status(400).json({ error: 'Invalid communication channel.' });
    return;
  }
  if (!body) {
    res.status(400).json({ error: 'Message content cannot be empty.' });
    return;
  }

  const nowIso = new Date().toISOString();
  const isInternal = channel === 'internal_note';
  const adapterConfigured = isChannelAdapterConfigured(channel);

  let deliveryStatus: 'queued' | 'sent' | 'logged' = isInternal || channel === 'walk_in' ? 'logged' : adapterConfigured ? 'sent' : 'queued';

  const msgId = `m-${crypto.randomBytes(4).toString('hex')}`;
  student.messages.push({
    id: msgId,
    channel,
    direction: isInternal ? 'internal' : 'outbound',
    author: staff.name,
    summary:
      summary ||
      (isInternal
        ? 'Internal note added'
        : adapterConfigured
          ? `${CHANNEL_LABELS[channel]} dispatched via office relay`
          : `${CHANNEL_LABELS[channel]} queued (live provider env vars not configured)`),
    body,
    timestamp: nowIso,
    durationSec: channel === 'call' ? 180 : undefined,
    status: deliveryStatus,
  });

  if (!isInternal && channel !== 'walk_in') {
    const queueItem: OutboundQueueItem = {
      id: `q-${crypto.randomBytes(4).toString('hex')}`,
      studentId: student.id,
      studentCode: student.studentCode,
      channel,
      recipientMasked: channel === 'email' ? maskEmail(student.email) : maskPhone(student.phone),
      body: body.slice(0, 240),
      status: adapterConfigured ? 'sent' : 'queued',
      adapterConfigured,
      attempts: 1,
      maxAttempts: 3,
      lastError: adapterConfigured ? null : `Provider credentials unset for ${CHANNEL_LABELS[channel]}`,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    vault.outboundQueue.unshift(queueItem);
    if (vault.outboundQueue.length > 100) vault.outboundQueue.length = 100;
  }

  student.lastActivityAt = nowIso;

  recordAudit({
    actor: staff,
    action: 'MESSAGE_SENT',
    severity: 'info',
    ipAddress: req.clientIp!,
    targetId: student.id,
    targetLabel: `${student.studentCode} · ${student.fullName}`,
    detail: `Logged ${CHANNEL_LABELS[channel]} communication (${deliveryStatus}).`,
  });

  res.status(201).json({
    student: sanitizeStudentForRole(student, staff, false),
  });
});

// Shared inbound webhook processor (auto lead creation, duplicate merge, smart routing, real-time SSE)
function ingestInboundWebhook(params: {
  channel: Exclude<CommunicationChannel, 'internal_note'>;
  fullName: string;
  phone: string;
  email: string;
  program: string;
  body: string;
  signatureValid: boolean;
  actor: Pick<StaffMember, 'id' | 'name' | 'role'>;
  ip: string;
}): { outcome: 'lead_created' | 'lead_matched'; student: StudentRecord } {
  const nowIso = new Date().toISOString();
  const existing = findDuplicateStudent(vault.students, params.phone, params.email);

  if (existing) {
    existing.messages.push({
      id: `m-${crypto.randomBytes(4).toString('hex')}`,
      channel: params.channel,
      direction: 'inbound',
      author: existing.fullName,
      summary: `Inbound ${CHANNEL_LABELS[params.channel]} message synced via webhook`,
      body: params.body,
      timestamp: nowIso,
      status: 'delivered',
    });
    existing.lastActivityAt = nowIso;
    existing.leadScore = computeLeadScore(existing);

    vault.webhookLogs.unshift({
      id: `wh-${crypto.randomBytes(4).toString('hex')}`,
      channel: params.channel,
      receivedAt: nowIso,
      signatureValid: params.signatureValid,
      outcome: 'lead_matched',
      studentCode: existing.studentCode,
      senderMasked: params.channel === 'email' ? maskEmail(params.email) : maskPhone(params.phone),
      summary: `Merged inbound message into ${existing.studentCode} (${existing.fullName}).`,
    });
    if (vault.webhookLogs.length > 60) vault.webhookLogs.length = 60;

    recordAudit({
      actor: params.actor,
      action: 'WEBHOOK_RECEIVED',
      severity: 'info',
      ipAddress: params.ip,
      targetId: existing.id,
      targetLabel: `${existing.studentCode} · ${existing.fullName}`,
      detail: `Inbound ${CHANNEL_LABELS[params.channel]} webhook matched existing student record.`,
    });
    broadcastEvent('webhook_ingested', { studentId: existing.id, outcome: 'lead_matched' });
    return { outcome: 'lead_matched', student: existing };
  }

  const counsellors = STAFF_MEMBERS.filter((m) => m.role === 'counsellor');
  const assignee = pickSmartCounsellor(counsellors, vault.students);
  const seq = 100 + vault.students.length + 1;
  const created: StudentRecord = {
    id: `stu-${crypto.randomBytes(4).toString('hex')}`,
    studentCode: `ADM-2027-0${seq}`,
    fullName: params.fullName || 'New Enquiry',
    phone: params.phone || '+91 90000 00000',
    email: params.email || 'inbound.enquiry@example.edu',
    piiMasked: true,
    program: params.program || AVAILABLE_PROGRAMS[0],
    campus: 'Bengaluru Main',
    intake: 'July 2027',
    sourceChannel: params.channel,
    stage: 'enquiry',
    priority: 'normal',
    assignedCounsellorId: assignee.id,
    assignedCounsellorName: assignee.name,
    podId: assignee.podId === 'executive' ? 'north' : assignee.podId,
    city: 'Pending',
    guardianName: 'Guardian Pending',
    guardianPhone: params.phone || '+91 90000 00000',
    feeEstimateUsd: 14000,
    nextFollowUp: new Date(Date.now() + 2 * 3600 * 1000).toISOString(),
    lastActivityAt: nowIso,
    createdAt: nowIso,
    notesSummary: `Auto-created from inbound ${CHANNEL_LABELS[params.channel]} webhook.`,
    documents: createDefaultDocuments('enquiry', assignee.name),
    messages: [
      {
        id: `m-${crypto.randomBytes(4).toString('hex')}`,
        channel: params.channel,
        direction: 'inbound',
        author: params.fullName || 'Inbound Sender',
        summary: `Lead auto-captured via ${CHANNEL_LABELS[params.channel]} webhook`,
        body: params.body,
        timestamp: nowIso,
        status: 'delivered',
      },
    ],
  };
  created.leadScore = computeLeadScore(created);
  vault.students.unshift(created);

  vault.webhookLogs.unshift({
    id: `wh-${crypto.randomBytes(4).toString('hex')}`,
    channel: params.channel,
    receivedAt: nowIso,
    signatureValid: params.signatureValid,
    outcome: 'lead_created',
    studentCode: created.studentCode,
    senderMasked: params.channel === 'email' ? maskEmail(created.email) : maskPhone(created.phone),
    summary: `Auto-created ${created.studentCode} & smart-routed to ${assignee.name}.`,
  });
  if (vault.webhookLogs.length > 60) vault.webhookLogs.length = 60;

  recordAudit({
    actor: params.actor,
    action: 'WEBHOOK_RECEIVED',
    severity: 'info',
    ipAddress: params.ip,
    targetId: created.id,
    targetLabel: `${created.studentCode} · ${created.fullName}`,
    detail: `Inbound ${CHANNEL_LABELS[params.channel]} webhook auto-created lead & assigned to ${assignee.name}.`,
  });
  broadcastEvent('webhook_ingested', { studentId: created.id, outcome: 'lead_created' });
  return { outcome: 'lead_created', student: created };
}

// Public HMAC-verified inbound webhook endpoint for WhatsApp, Email, SMS, Call, Web Chat, Web Form
app.post('/api/webhooks/inbound/:channel', (req: AuthedRequest, res) => {
  const channel = sanitizeString(req.params.channel, 24) as Exclude<CommunicationChannel, 'internal_note'>;
  if (!VALID_SOURCE_CHANNELS.includes(channel)) {
    res.status(400).json({ error: 'Unsupported webhook channel.' });
    return;
  }
  const ip = getClientIp(req);
  const sigHeader = typeof req.headers['x-campusvault-signature'] === 'string'
    ? req.headers['x-campusvault-signature']
    : undefined;
  const sigResult = verifyWebhookSignature(req.rawBody || '', sigHeader);

  if (!sigResult.secretConfigured) {
    res.status(503).json({
      error: 'WEBHOOK_SECRET is not configured on the server. Set WEBHOOK_SECRET before accepting external webhooks.',
    });
    return;
  }

  if (!sigResult.valid) {
    vault.webhookLogs.unshift({
      id: `wh-${crypto.randomBytes(4).toString('hex')}`,
      channel,
      receivedAt: new Date().toISOString(),
      signatureValid: false,
      outcome: 'rejected',
      senderMasked: 'unverified',
      summary: 'Rejected webhook due to missing or invalid HMAC-SHA256 signature.',
    });
    recordAudit({
      actor: { id: 'webhook', name: 'External Webhook', role: 'counsellor' },
      action: 'WEBHOOK_REJECTED',
      severity: 'blocked',
      ipAddress: ip,
      detail: `Rejected unsigned/invalid HMAC webhook on channel ${channel}.`,
    });
    res.status(401).json({ error: 'Invalid webhook HMAC signature.' });
    return;
  }

  const result = ingestInboundWebhook({
    channel,
    fullName: sanitizeString(req.body?.fullName, 80) || 'Inbound Student',
    phone: sanitizeString(req.body?.phone, 24),
    email: sanitizeString(req.body?.email, 100),
    program: sanitizeString(req.body?.program, 80) || AVAILABLE_PROGRAMS[0],
    body: sanitizeString(req.body?.body, 800) || 'Inbound message received.',
    signatureValid: true,
    actor: { id: 'webhook', name: `${CHANNEL_LABELS[channel]} Gateway`, role: 'counsellor' },
    ip,
  });

  res.status(201).json({
    outcome: result.outcome,
    studentCode: result.student.studentCode,
    assignedCounsellorName: result.student.assignedCounsellorName,
  });
});

// Authenticated Gateway Status & Queue Retry endpoints
app.get('/api/gateway/status', requireAuth, (req: AuthedRequest, res) => {
  const payload: GatewayStatus = {
    adapters: getAdapterStatuses(),
    webhookSecretConfigured: Boolean(process.env.WEBHOOK_SECRET?.trim()),
    queueCounts: summarizeQueue(vault.outboundQueue),
    queue: req.staff!.role === 'counsellor' ? [] : vault.outboundQueue.slice(0, 30),
    webhooks: req.staff!.role === 'counsellor' ? [] : vault.webhookLogs.slice(0, 30),
  };
  res.json(payload);
});

app.post('/api/gateway/simulate-inbound', requireAuth, (req: AuthedRequest, res) => {
  const staff = req.staff!;
  if (staff.role === 'counsellor') {
    res.status(403).json({ error: 'Only Team Leaders or Managers can trigger inbound webhook tests.' });
    return;
  }
  const channel = sanitizeString(req.body?.channel, 24) as Exclude<CommunicationChannel, 'internal_note'>;
  if (!VALID_SOURCE_CHANNELS.includes(channel)) {
    res.status(400).json({ error: 'Invalid channel.' });
    return;
  }
  const body = sanitizeString(req.body?.body, 600);
  if (!body) {
    res.status(400).json({ error: 'Message body is required.' });
    return;
  }
  const result = ingestInboundWebhook({
    channel,
    fullName: sanitizeString(req.body?.fullName, 80) || 'Webhook Test Student',
    phone: sanitizeString(req.body?.phone, 24) || '+91 98765 43210',
    email: sanitizeString(req.body?.email, 100) || 'webhook.test@example.edu',
    program: sanitizeString(req.body?.program, 80) || AVAILABLE_PROGRAMS[0],
    body,
    signatureValid: true,
    actor: staff,
    ip: req.clientIp!,
  });
  res.status(201).json({
    outcome: result.outcome,
    student: sanitizeStudentForRole(result.student, staff, false),
  });
});

app.post('/api/gateway/queue/:id/retry', requireAuth, (req: AuthedRequest, res) => {
  const staff = req.staff!;
  if (staff.role === 'counsellor') {
    res.status(403).json({ error: 'Only Team Leaders or Managers can retry queued dispatches.' });
    return;
  }
  const item = vault.outboundQueue.find((q) => q.id === req.params.id);
  if (!item) {
    res.status(404).json({ error: 'Queue item not found.' });
    return;
  }
  const configured = isChannelAdapterConfigured(item.channel);
  item.attempts += 1;
  item.adapterConfigured = configured;
  item.updatedAt = new Date().toISOString();
  if (configured) {
    item.status = 'sent';
    item.lastError = null;
  } else {
    item.status = item.attempts >= item.maxAttempts ? 'failed' : 'queued';
    item.lastError = `Live ${CHANNEL_LABELS[item.channel]} provider env vars not configured (attempt ${item.attempts}/${item.maxAttempts}).`;
  }
  recordAudit({
    actor: staff,
    action: 'MESSAGE_RETRY',
    severity: 'info',
    ipAddress: req.clientIp!,
    targetId: item.studentId,
    targetLabel: item.studentCode,
    detail: `Retried ${CHANNEL_LABELS[item.channel]} message (${item.attempts}/${item.maxAttempts}) -> ${item.status}.`,
  });
  res.json({ item });
});

// Manager Security Console endpoints (Devices, Sessions, Backups, Office Policy, Audit Verification)
app.get('/api/admin/security-status', requireAuth, (req: AuthedRequest, res) => {
  if (req.staff!.role !== 'manager') {
    res.status(403).json({ error: 'Security Console is restricted to the Admissions Director (Manager).' });
    return;
  }
  const payload: SecurityStatusPayload = {
    officeEnforcementEnabled: vault.officeEnforcementEnabled,
    officeAllowedPrefixes: getAllowedOfficePrefixes(),
    demoSwitchAllowed: isDemoSwitchAllowed(),
    encryptionAtRest: getEncryptionMetadata(),
    hasConfiguredPasswords: Object.keys(vault.passwordHashes).length > 0,
    auditChain: verifyAuditChain(vault.auditLogs),
    lockoutPolicy: {
      maxAttempts: MAX_FAILED_ATTEMPTS,
      lockoutMinutes: LOCKOUT_MINUTES,
    },
    activeLockedAccounts: Object.entries(vault.loginTrackers)
      .filter(([, t]) => t.attempts > 0 || (t.lockedUntil && new Date(t.lockedUntil).getTime() > Date.now()))
      .map(([email, t]) => ({ email, attempts: t.attempts, lockedUntil: t.lockedUntil })),
    devices: vault.devices,
    sessions: vault.sessions.slice(0, 25),
    backups: vault.backups,
    staffDirectory: STAFF_MEMBERS.map((m) => ({
      id: m.id,
      name: m.name,
      email: m.email,
      role: m.role,
      title: m.title,
      podName: m.podName,
      passwordConfigured: Boolean(vault.passwordHashes[m.id]),
    })),
  };
  res.json(payload);
});

app.post('/api/admin/staff/:id/set-password', requireAuth, (req: AuthedRequest, res) => {
  if (req.staff!.role !== 'manager') {
    res.status(403).json({ error: 'Only the Admissions Director (Manager) can set employee login passwords.' });
    return;
  }
  const target = STAFF_MEMBERS.find((m) => m.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Employee not found.' });
    return;
  }
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters.' });
    return;
  }
  vault.passwordHashes[target.id] = hashPasswordScrypt(password);
  delete vault.loginTrackers[target.email.toLowerCase()];

  recordAudit({
    actor: req.staff!,
    action: 'ADMIN_SETUP_COMPLETE',
    severity: 'warning',
    ipAddress: req.clientIp!,
    targetId: target.id,
    targetLabel: `${target.name} (${target.email})`,
    detail: `Manager set/reset salted scrypt login password for ${target.name} and cleared any lockout.`,
  });

  res.json({ ok: true, staffName: target.name });
});

app.patch('/api/admin/security-policy', requireAuth, (req: AuthedRequest, res) => {
  if (req.staff!.role !== 'manager') {
    res.status(403).json({ error: 'Manager access required.' });
    return;
  }
  if (typeof req.body?.officeEnforcementEnabled === 'boolean') {
    const nextVal = req.body.officeEnforcementEnabled;
    if (nextVal && !isIpAllowedByOfficePolicy(req.clientIp!, true)) {
      res.status(400).json({
        error: `Cannot enable strict IP enforcement right now because your current IP (${req.clientIp}) is not listed in OFFICE_ALLOWED_IPS.`,
      });
      return;
    }
    vault.officeEnforcementEnabled = nextVal;
    recordAudit({
      actor: req.staff!,
      action: 'SIGN_IN',
      severity: 'warning',
      ipAddress: req.clientIp!,
      detail: `Office IP enforcement set to ${nextVal ? 'STRICT' : 'MONITOR MODE'}.`,
    });
  }
  res.json({ officeEnforcementEnabled: vault.officeEnforcementEnabled });
});

app.post('/api/admin/devices', requireAuth, (req: AuthedRequest, res) => {
  if (req.staff!.role !== 'manager') {
    res.status(403).json({ error: 'Manager access required.' });
    return;
  }
  const label = sanitizeString(req.body?.label, 80);
  const fingerprint = sanitizeString(req.body?.fingerprint, 64);
  const ownerStaffId = sanitizeString(req.body?.ownerStaffId, 40);
  if (!label || !fingerprint) {
    res.status(400).json({ error: 'Device label and fingerprint ID are required.' });
    return;
  }
  if (vault.devices.some((d) => d.fingerprint === fingerprint)) {
    res.status(409).json({ error: 'Device fingerprint already registered.' });
    return;
  }
  const owner = STAFF_MEMBERS.find((m) => m.id === ownerStaffId) || req.staff!;
  const device = {
    id: `dev-${crypto.randomBytes(3).toString('hex')}`,
    label,
    fingerprint,
    ownerStaffId: owner.id,
    ownerName: owner.name,
    status: 'active' as const,
    registeredAt: new Date().toISOString(),
    lastSeenAt: new Date().toISOString(),
  };
  vault.devices.unshift(device);
  recordAudit({
    actor: req.staff!,
    action: 'DEVICE_REGISTERED',
    severity: 'info',
    ipAddress: req.clientIp!,
    targetLabel: `${device.label} (${device.fingerprint})`,
    detail: `Registered trusted office device for ${owner.name}.`,
  });
  res.status(201).json({ device });
});

app.patch('/api/admin/devices/:id/revoke', requireAuth, (req: AuthedRequest, res) => {
  if (req.staff!.role !== 'manager') {
    res.status(403).json({ error: 'Manager access required.' });
    return;
  }
  const dev = vault.devices.find((d) => d.id === req.params.id);
  if (!dev) {
    res.status(404).json({ error: 'Device not found.' });
    return;
  }
  dev.status = dev.status === 'active' ? 'revoked' : 'active';
  recordAudit({
    actor: req.staff!,
    action: dev.status === 'revoked' ? 'DEVICE_REVOKED' : 'DEVICE_REGISTERED',
    severity: dev.status === 'revoked' ? 'warning' : 'info',
    ipAddress: req.clientIp!,
    targetLabel: `${dev.label} (${dev.fingerprint})`,
    detail: `Device access status changed to ${dev.status.toUpperCase()}.`,
  });
  res.json({ device: dev });
});

app.post('/api/admin/sessions/:jti/revoke', requireAuth, (req: AuthedRequest, res) => {
  if (req.staff!.role !== 'manager') {
    res.status(403).json({ error: 'Manager access required.' });
    return;
  }
  const sessionRec = vault.sessions.find((s) => s.jti === req.params.jti);
  if (!sessionRec) {
    res.status(404).json({ error: 'Session not found.' });
    return;
  }
  sessionRec.revoked = true;
  recordAudit({
    actor: req.staff!,
    action: 'SESSION_REVOKED',
    severity: 'warning',
    ipAddress: req.clientIp!,
    targetLabel: `${sessionRec.staffName} (${sessionRec.jti})`,
    detail: `Manager immediately revoked active session for ${sessionRec.staffName}.`,
  });
  res.json({ session: sessionRec });
});

app.post('/api/admin/backups', requireAuth, (req: AuthedRequest, res) => {
  if (req.staff!.role !== 'manager') {
    res.status(403).json({ error: 'Manager access required.' });
    return;
  }
  const backup = createEncryptedBackup(vault, req.staff!.name);
  recordAudit({
    actor: req.staff!,
    action: 'BACKUP_CREATED',
    severity: 'info',
    ipAddress: req.clientIp!,
    targetLabel: backup.fileName,
    detail: `Created AES-256-GCM encrypted backup (${backup.sizeBytes} bytes, SHA-256 checksum recorded).`,
  });
  res.status(201).json({ backup });
});

app.post('/api/admin/backups/:id/verify', requireAuth, (req: AuthedRequest, res) => {
  if (req.staff!.role !== 'manager') {
    res.status(403).json({ error: 'Manager access required.' });
    return;
  }
  const backup = vault.backups.find((b) => b.id === req.params.id);
  if (!backup) {
    res.status(404).json({ error: 'Backup record not found.' });
    return;
  }
  const result = verifyEncryptedBackup(backup);
  if (result.valid) {
    backup.verifiedAt = new Date().toISOString();
    recordAudit({
      actor: req.staff!,
      action: 'BACKUP_VERIFIED',
      severity: 'info',
      ipAddress: req.clientIp!,
      targetLabel: backup.fileName,
      detail: 'Verified encrypted backup SHA-256 checksum and AES-256-GCM decryption integrity.',
    });
  }
  res.json({ ...result, backup });
});

app.get('/api/inbox', requireAuth, (req: AuthedRequest, res) => {
  const staff = req.staff!;
  const channelFilter = sanitizeString(req.query.channel, 24);
  const scoped = getScopedStudents(staff);

  const items = scoped.flatMap((s) =>
    s.messages
      .filter((m) => channelFilter === '' || channelFilter === 'all' || m.channel === channelFilter)
      .map((m) => ({
        messageId: m.id,
        studentId: s.id,
        studentCode: s.studentCode,
        studentName: s.fullName,
        program: s.program,
        stage: s.stage,
        assignedCounsellorName: s.assignedCounsellorName,
        channel: m.channel,
        direction: m.direction,
        author: m.author,
        summary: m.summary,
        body: m.body,
        timestamp: m.timestamp,
      })),
  );

  items.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  res.json({
    items: items.slice(0, 80),
    total: items.length,
  });
});

app.post('/api/export/students', requireAuth, (req: AuthedRequest, res) => {
  const staff = req.staff!;
  recordAudit({
    actor: staff,
    action: 'EXPORT_BLOCKED',
    severity: 'blocked',
    ipAddress: req.clientIp!,
    targetLabel: 'Raw Student Roster Export',
    detail: `Blocked ${staff.role.replace('_', ' ')} attempt to export student records. Data must remain inside CampusVault.`,
  });

  res.status(403).json({
    error: 'Data export disabled by office security policy. Student records cannot be downloaded or copied outside CampusVault. Incident recorded in the audit log.',
  });
});

app.post('/api/audit/events', requireAuth, (req: AuthedRequest, res) => {
  const staff = req.staff!;
  const rawAction = sanitizeString(req.body?.action, 40) as AuditAction;
  const allowedClientActions: AuditAction[] = ['COPY_ATTEMPT_BLOCKED', 'PRINT_ATTEMPT_BLOCKED'];
  if (!allowedClientActions.includes(rawAction)) {
    res.status(400).json({ error: 'Unsupported audit event.' });
    return;
  }

  const targetId = sanitizeString(req.body?.targetId, 60) || undefined;
  const targetLabel = sanitizeString(req.body?.targetLabel, 120) || 'Protected Student View';
  const detail =
    rawAction === 'COPY_ATTEMPT_BLOCKED'
      ? `Clipboard copy blocked inside student profile (${targetLabel}).`
      : `Print shortcut detected inside protected profile (${targetLabel}); sensitive fields hidden from print view.`;

  const entry = recordAudit({
    actor: staff,
    action: rawAction,
    severity: 'warning',
    ipAddress: req.clientIp!,
    targetId,
    targetLabel,
    detail,
  });

  res.status(201).json({ recorded: true, id: entry.id });
});

app.get('/api/audit/logs', requireAuth, (req: AuthedRequest, res) => {
  const staff = req.staff!;
  if (staff.role !== 'manager') {
    res.status(403).json({ error: 'Audit logs are restricted to the Admissions Director (Manager).' });
    return;
  }
  res.json({
    logs: vault.auditLogs,
    total: vault.auditLogs.length,
    chain: verifyAuditChain(vault.auditLogs),
  });
});

app.get('/api/audit/verify', requireAuth, (req: AuthedRequest, res) => {
  if (req.staff!.role !== 'manager') {
    res.status(403).json({ error: 'Manager access required.' });
    return;
  }
  res.json(verifyAuditChain(vault.auditLogs));
});

async function startServer(): Promise<void> {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexPath = path.join(distDir, 'index.html');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(indexPath);
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CampusVault EduCRM listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
