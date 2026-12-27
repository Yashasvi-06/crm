export type UserRole = 'counsellor' | 'team_leader' | 'manager';

export type AdmissionStage =
  | 'enquiry'
  | 'contacted'
  | 'campus_visit'
  | 'application'
  | 'offer_issued'
  | 'admitted'
  | 'deferred';

export type CommunicationChannel =
  | 'whatsapp'
  | 'email'
  | 'call'
  | 'sms'
  | 'web_chat'
  | 'web_form'
  | 'walk_in'
  | 'internal_note';

export interface StaffMember {
  id: string;
  name: string;
  role: UserRole;
  title: string;
  podId: 'north' | 'south' | 'executive';
  podName: string;
  email: string;
  employeeCode: string;
  activeQuota: number;
  avatarKey?: 'priya' | 'rohan' | 'ananya';
}

export interface TimelineMessage {
  id: string;
  channel: CommunicationChannel;
  direction: 'inbound' | 'outbound' | 'internal';
  author: string;
  summary: string;
  body: string;
  timestamp: string;
  durationSec?: number;
  status?: 'queued' | 'sent' | 'delivered' | 'read' | 'failed' | 'logged' | 'missed';
  externalRef?: string;
}

export interface DocumentCheck {
  id: string;
  label: string;
  verified: boolean;
  updatedAt: string | null;
  verifiedBy: string | null;
}

export interface StudentRecord {
  id: string;
  studentCode: string;
  fullName: string;
  phone: string;
  email: string;
  piiMasked: boolean;
  program: string;
  campus: 'Bengaluru Main' | 'Pune West' | 'Hyderabad East';
  intake: string;
  sourceChannel: Exclude<CommunicationChannel, 'internal_note'>;
  stage: AdmissionStage;
  priority: 'high' | 'normal' | 'low';
  leadScore?: number;
  escalated?: boolean;
  assignedCounsellorId: string | null;
  assignedCounsellorName: string;
  podId: 'north' | 'south' | 'unassigned';
  city: string;
  guardianName: string;
  guardianPhone: string;
  feeEstimateUsd: number;
  nextFollowUp: string;
  lastActivityAt: string;
  createdAt: string;
  notesSummary: string;
  documents: DocumentCheck[];
  messages: TimelineMessage[];
}

export type AuditAction =
  | 'SIGN_IN'
  | 'SIGN_OUT'
  | 'LOGIN_FAILED'
  | 'ACCOUNT_LOCKED'
  | 'OFFICE_IP_BLOCKED'
  | 'DEVICE_BLOCKED'
  | 'DEVICE_REGISTERED'
  | 'DEVICE_REVOKED'
  | 'SESSION_REVOKED'
  | 'ROLE_SWITCH_DEMO'
  | 'ADMIN_SETUP_COMPLETE'
  | 'STUDENT_VIEW'
  | 'PII_REVEAL'
  | 'PII_REVEAL_DENIED'
  | 'EXPORT_BLOCKED'
  | 'COPY_ATTEMPT_BLOCKED'
  | 'PRINT_ATTEMPT_BLOCKED'
  | 'LEAD_CREATED'
  | 'LEAD_DEDUPLICATED'
  | 'LEAD_ASSIGNED'
  | 'LEAD_ESCALATED'
  | 'STAGE_UPDATED'
  | 'MESSAGE_SENT'
  | 'MESSAGE_RETRY'
  | 'WEBHOOK_RECEIVED'
  | 'WEBHOOK_REJECTED'
  | 'BACKUP_CREATED'
  | 'BACKUP_VERIFIED'
  | 'DOCUMENT_UPDATED';

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: AuditAction;
  severity: 'info' | 'warning' | 'blocked';
  targetId?: string;
  targetLabel?: string;
  ipAddress: string;
  detail: string;
  prevHash?: string;
  entryHash?: string;
}

export interface RegisteredDevice {
  id: string;
  label: string;
  fingerprint: string;
  ownerStaffId: string;
  ownerName: string;
  status: 'active' | 'revoked';
  registeredAt: string;
  lastSeenAt: string;
}

export interface ActiveSessionRecord {
  jti: string;
  staffId: string;
  staffName: string;
  role: UserRole;
  deviceId: string;
  deviceLabel: string;
  ipAddress: string;
  authMethod: 'password' | 'demo_sandbox';
  createdAt: string;
  expiresAt: string;
  revoked: boolean;
}

export interface OutboundQueueItem {
  id: string;
  studentId: string;
  studentCode: string;
  channel: CommunicationChannel;
  recipientMasked: string;
  body: string;
  status: 'queued' | 'sent' | 'delivered' | 'failed';
  adapterConfigured: boolean;
  attempts: number;
  maxAttempts: number;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WebhookEventLog {
  id: string;
  channel: Exclude<CommunicationChannel, 'internal_note'>;
  receivedAt: string;
  signatureValid: boolean;
  outcome: 'lead_created' | 'lead_matched' | 'rejected';
  studentCode?: string;
  senderMasked: string;
  summary: string;
}

export interface BackupRecord {
  id: string;
  fileName: string;
  createdAt: string;
  createdBy: string;
  sizeBytes: number;
  checksumSha256: string;
  studentCount: number;
  auditCount: number;
  verifiedAt?: string;
}

export interface GatewayStatus {
  adapters: Array<{
    channel: Exclude<CommunicationChannel, 'internal_note'>;
    label: string;
    configured: boolean;
    mode: 'live_ready' | 'sandbox_queued' | 'manual_capture';
    envVars: string[];
  }>;
  webhookSecretConfigured: boolean;
  queueCounts: {
    queued: number;
    sent: number;
    delivered: number;
    failed: number;
  };
  queue: OutboundQueueItem[];
  webhooks: WebhookEventLog[];
}

export interface SecurityStatusPayload {
  officeEnforcementEnabled: boolean;
  officeAllowedPrefixes: string[];
  demoSwitchAllowed: boolean;
  encryptionAtRest: {
    algorithm: string;
    storagePath: string;
    keyConfiguredViaEnv: boolean;
    schemaVersion: number;
  };
  hasConfiguredPasswords: boolean;
  auditChain: {
    valid: boolean;
    checkedCount: number;
    brokenAtId: string | null;
  };
  lockoutPolicy: {
    maxAttempts: number;
    lockoutMinutes: number;
  };
  activeLockedAccounts: Array<{
    email: string;
    attempts: number;
    lockedUntil: string | null;
  }>;
  devices: RegisteredDevice[];
  sessions: ActiveSessionRecord[];
  backups: BackupRecord[];
  staffDirectory: Array<{
    id: string;
    name: string;
    email: string;
    role: UserRole;
    title: string;
    podName: string;
    passwordConfigured: boolean;
  }>;
}

export interface DashboardResponse {
  role: UserRole;
  actor: StaffMember;
  officeZone: string;
  clientIp: string;
  authMethod: 'password' | 'demo_sandbox';
  metrics: {
    totalLeads: number;
    unassignedLeads: number;
    activeApplications: number;
    admittedCount: number;
    conversionRate: number;
    overdueFollowUps: number;
    avgResponseHours: number;
    blockedEventsCount: number;
    escalatedCount: number;
  };
  funnel: Array<{
    stage: AdmissionStage;
    label: string;
    count: number;
  }>;
  channels: Array<{
    channel: string;
    count: number;
    admitted: number;
    conversionPct: number;
  }>;
  counsellorWorkload: Array<{
    id: string;
    name: string;
    podName: string;
    assigned: number;
    admitted: number;
    overdue: number;
    quota: number;
  }>;
  followUpsDue: Array<{
    id: string;
    studentCode: string;
    fullName: string;
    program: string;
    stage: AdmissionStage;
    nextFollowUp: string;
    overdue: boolean;
    escalated: boolean;
    leadScore: number;
    assignedCounsellorName: string;
  }>;
  recentAuditAlerts: AuditLogEntry[];
}

export interface AuthSessionPayload {
  token: string;
  user: StaffMember;
  expiresAt: string;
  officeZone: string;
  clientIp: string;
  authMethod: 'password' | 'demo_sandbox';
}

export const STAGE_LABELS: Record<AdmissionStage, string> = {
  enquiry: 'Enquiry',
  contacted: 'Contacted',
  campus_visit: 'Campus Visit',
  application: 'Application',
  offer_issued: 'Offer Issued',
  admitted: 'Admitted',
  deferred: 'Deferred',
};

export const STAGE_ORDER: AdmissionStage[] = [
  'enquiry',
  'contacted',
  'campus_visit',
  'application',
  'offer_issued',
  'admitted',
];

export const CHANNEL_LABELS: Record<CommunicationChannel, string> = {
  whatsapp: 'WhatsApp',
  email: 'Email',
  call: 'Phone Call',
  sms: 'SMS',
  web_chat: 'Web Chat',
  web_form: 'Website Form',
  walk_in: 'Walk-In',
  internal_note: 'Internal Note',
};
