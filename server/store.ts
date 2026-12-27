import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  ActiveSessionRecord,
  AuditLogEntry,
  BackupRecord,
  OutboundQueueItem,
  RegisteredDevice,
  StudentRecord,
  WebhookEventLog,
} from '../src/types.ts';
import { createSeedAuditLogs, createSeedStudents } from './data.ts';
import { sealAuditChain } from './security.ts';

export const SCHEMA_VERSION = 2;

const DATA_DIR = path.resolve(process.cwd(), 'data');
const VAULT_FILE = path.join(DATA_DIR, 'vault.enc.json');
const BACKUPS_DIR = path.join(DATA_DIR, 'backups');

const EPHEMERAL_DEV_KEY = crypto.randomBytes(32);

function getEncryptionKey(): { key: Buffer; configuredViaEnv: boolean } {
  const envKey = process.env.DATA_ENCRYPTION_KEY?.trim();
  if (envKey && envKey.length >= 16) {
    return {
      key: crypto.scryptSync(envKey, 'campusvault-salt-v2', 32),
      configuredViaEnv: true,
    };
  }
  return { key: EPHEMERAL_DEV_KEY, configuredViaEnv: false };
}

interface EncryptedEnvelope {
  alg: 'aes-256-gcm';
  schemaVersion: number;
  iv: string;
  authTag: string;
  ciphertext: string;
  updatedAt: string;
}

export interface LoginTracker {
  attempts: number;
  lockedUntil: string | null;
}

export interface VaultState {
  schemaVersion: number;
  students: StudentRecord[];
  auditLogs: AuditLogEntry[];
  passwordHashes: Record<string, string>; // staffId -> scrypt salt:hash
  loginTrackers: Record<string, LoginTracker>; // email -> attempts/lockout
  devices: RegisteredDevice[];
  sessions: ActiveSessionRecord[];
  outboundQueue: OutboundQueueItem[];
  webhookLogs: WebhookEventLog[];
  backups: BackupRecord[];
  officeEnforcementEnabled: boolean;
  roundRobinCursor: number;
}

function encryptObject(obj: VaultState): EncryptedEnvelope {
  const { key } = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = JSON.stringify(obj);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    alg: 'aes-256-gcm',
    schemaVersion: SCHEMA_VERSION,
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
    ciphertext: encrypted.toString('base64'),
    updatedAt: new Date().toISOString(),
  };
}

function decryptEnvelope(envelope: EncryptedEnvelope): VaultState | null {
  try {
    const { key } = getEncryptionKey();
    const iv = Buffer.from(envelope.iv, 'base64');
    const authTag = Buffer.from(envelope.authTag, 'base64');
    const ciphertext = Buffer.from(envelope.ciphertext, 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
    return JSON.parse(decrypted) as VaultState;
  } catch {
    return null;
  }
}

function createInitialDevices(): RegisteredDevice[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'dev-desk-01',
      label: 'North Desk 04 · Managed Chrome',
      fingerprint: 'CV-DESK-NW-04',
      ownerStaffId: 'staff-priya',
      ownerName: 'Priya Sharma',
      status: 'active',
      registeredAt: '2026-11-10T09:00:00Z',
      lastSeenAt: now,
    },
    {
      id: 'dev-desk-02',
      label: 'Team Lead Workstation · North Wing',
      fingerprint: 'CV-DESK-NW-01',
      ownerStaffId: 'staff-rohan',
      ownerName: 'Rohan Mehta',
      status: 'active',
      registeredAt: '2026-11-10T09:15:00Z',
      lastSeenAt: now,
    },
    {
      id: 'dev-desk-03',
      label: 'North Desk 05 · Managed Chrome',
      fingerprint: 'CV-DESK-NW-05',
      ownerStaffId: 'staff-arjun',
      ownerName: 'Arjun Nair',
      status: 'active',
      registeredAt: '2026-11-11T09:00:00Z',
      lastSeenAt: now,
    },
    {
      id: 'dev-desk-04',
      label: 'South Desk 02 · Managed Chrome',
      fingerprint: 'CV-DESK-SW-02',
      ownerStaffId: 'staff-neha',
      ownerName: 'Neha Deshmukh',
      status: 'active',
      registeredAt: '2026-11-11T09:30:00Z',
      lastSeenAt: now,
    },
    {
      id: 'dev-exec-01',
      label: 'Director Laptop · VPN Enforced',
      fingerprint: 'CV-EXEC-MBA-01',
      ownerStaffId: 'staff-ananya',
      ownerName: 'Ananya Kulkarni',
      status: 'active',
      registeredAt: '2026-11-01T10:00:00Z',
      lastSeenAt: now,
    },
  ];
}

function createDefaultVault(): VaultState {
  const sealedLogs = sealAuditChain(createSeedAuditLogs());
  return {
    schemaVersion: SCHEMA_VERSION,
    students: createSeedStudents(),
    auditLogs: sealedLogs,
    passwordHashes: {},
    loginTrackers: {},
    devices: createInitialDevices(),
    sessions: [],
    outboundQueue: [],
    webhookLogs: [],
    backups: [],
    officeEnforcementEnabled: Boolean(process.env.OFFICE_ALLOWED_IPS?.trim()),
    roundRobinCursor: 0,
  };
}

function ensureDirs(): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(BACKUPS_DIR)) fs.mkdirSync(BACKUPS_DIR, { recursive: true });
}

export function loadVault(): VaultState {
  ensureDirs();
  if (fs.existsSync(VAULT_FILE)) {
    try {
      const raw = fs.readFileSync(VAULT_FILE, 'utf8');
      const envelope = JSON.parse(raw) as EncryptedEnvelope;
      const decrypted = decryptEnvelope(envelope);
      if (decrypted && decrypted.schemaVersion === SCHEMA_VERSION) {
        return decrypted;
      }
    } catch {
      // If ephemeral key rotated between restarts without DATA_ENCRYPTION_KEY env var, reinitialize cleanly
    }
  }
  const fresh = createDefaultVault();
  saveVault(fresh);
  return fresh;
}

export function saveVault(state: VaultState): void {
  ensureDirs();
  const envelope = encryptObject(state);
  const tmpFile = `${VAULT_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(envelope, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpFile, VAULT_FILE);
}

export function createEncryptedBackup(state: VaultState, createdBy: string): BackupRecord {
  ensureDirs();
  const id = `bkp-${crypto.randomBytes(4).toString('hex')}`;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const fileName = `campusvault-${stamp}-${id}.enc.json`;
  const targetPath = path.resolve(BACKUPS_DIR, fileName);
  if (!targetPath.startsWith(BACKUPS_DIR + path.sep)) {
    throw new Error('Invalid backup path.');
  }
  const serialized = JSON.stringify(encryptObject(state), null, 2);
  fs.writeFileSync(targetPath, serialized, { encoding: 'utf8', mode: 0o600 });
  const checksumSha256 = crypto.createHash('sha256').update(serialized).digest('hex');

  const record: BackupRecord = {
    id,
    fileName,
    createdAt: new Date().toISOString(),
    createdBy,
    sizeBytes: Buffer.byteLength(serialized, 'utf8'),
    checksumSha256,
    studentCount: state.students.length,
    auditCount: state.auditLogs.length,
  };
  state.backups.unshift(record);
  if (state.backups.length > 20) state.backups.length = 20;
  saveVault(state);
  return record;
}

export function verifyEncryptedBackup(backup: BackupRecord): {
  valid: boolean;
  reason?: string;
} {
  if (!/^[a-zA-Z0-9._-]+$/.test(backup.fileName)) {
    return { valid: false, reason: 'Invalid backup filename.' };
  }
  const targetPath = path.resolve(BACKUPS_DIR, backup.fileName);
  if (!targetPath.startsWith(BACKUPS_DIR + path.sep)) {
    return { valid: false, reason: 'Path outside backup directory.' };
  }
  if (!fs.existsSync(targetPath)) {
    return { valid: false, reason: 'Backup archive file missing on disk.' };
  }
  const serialized = fs.readFileSync(targetPath, 'utf8');
  const actualHash = crypto.createHash('sha256').update(serialized).digest('hex');
  if (actualHash !== backup.checksumSha256) {
    return { valid: false, reason: 'SHA-256 checksum mismatch.' };
  }
  const envelope = JSON.parse(serialized) as EncryptedEnvelope;
  const decrypted = decryptEnvelope(envelope);
  if (!decrypted) {
    return { valid: false, reason: 'AES-256-GCM decryption verification failed.' };
  }
  return { valid: true };
}

export function getEncryptionMetadata(): {
  algorithm: string;
  storagePath: string;
  keyConfiguredViaEnv: boolean;
  schemaVersion: number;
} {
  const { configuredViaEnv } = getEncryptionKey();
  return {
    algorithm: 'AES-256-GCM',
    storagePath: 'data/vault.enc.json',
    keyConfiguredViaEnv: configuredViaEnv,
    schemaVersion: SCHEMA_VERSION,
  };
}
