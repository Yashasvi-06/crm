import type {
  AdmissionStage,
  AuditAction,
  AuditLogEntry,
  AuthSessionPayload,
  BackupRecord,
  CommunicationChannel,
  DashboardResponse,
  GatewayStatus,
  OutboundQueueItem,
  RegisteredDevice,
  SecurityStatusPayload,
  StaffMember,
  StudentRecord,
  UserRole,
} from '../types.ts';

// Token stays strictly in JS memory — never persisted in localStorage or sessionStorage.
let activeToken: string | null = null;

export function setSessionToken(token: string | null): void {
  activeToken = token;
}

export function getSessionToken(): string | null {
  return activeToken;
}

export interface ApiMeta {
  programs: string[];
  campuses: StudentRecord['campus'][];
  counsellors: Array<{
    id: string;
    name: string;
    podId: string;
    podName: string;
    activeQuota: number;
  }>;
  demoPersonas: StaffMember[];
  demoSwitchAllowed: boolean;
  hasConfiguredPasswords: boolean;
}

export interface InboxItem {
  messageId: string;
  studentId: string;
  studentCode: string;
  studentName: string;
  program: string;
  stage: AdmissionStage;
  assignedCounsellorName: string;
  channel: CommunicationChannel;
  direction: 'inbound' | 'outbound' | 'internal';
  author: string;
  summary: string;
  body: string;
  timestamp: string;
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (activeToken) {
    headers.Authorization = `Bearer ${activeToken}`;
  }
  const response = await fetch(url, {
    ...options,
    headers,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(typeof data?.error === 'string' ? data.error : `Request failed (${response.status})`);
    (err as Error & { status?: number }).status = response.status;
    throw err;
  }
  return data as T;
}

export const api = {
  getMeta: () => apiFetch<ApiMeta>('/api/meta'),
  setupInitialPassword: async (payload: { email: string; password: string; deviceFingerprint?: string }) => {
    const res = await apiFetch<AuthSessionPayload>('/api/auth/setup-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setSessionToken(res.token);
    return res;
  },
  login: async (payload: { email: string; password: string; deviceFingerprint?: string }) => {
    const res = await apiFetch<AuthSessionPayload>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setSessionToken(res.token);
    return res;
  },
  logout: async () => {
    await apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    setSessionToken(null);
  },
  switchRole: async (role: UserRole): Promise<AuthSessionPayload> => {
    const res = await apiFetch<AuthSessionPayload>('/api/auth/switch-role', {
      method: 'POST',
      body: JSON.stringify({ role }),
    });
    setSessionToken(res.token);
    return res;
  },
  getDashboard: () => apiFetch<DashboardResponse>('/api/dashboard'),
  getStudents: (params?: { stage?: string; channel?: string; q?: string }) => {
    const qs = new URLSearchParams();
    if (params?.stage) qs.set('stage', params.stage);
    if (params?.channel) qs.set('channel', params.channel);
    if (params?.q) qs.set('q', params.q);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiFetch<{ students: StudentRecord[]; total: number; roleScope: string }>(`/api/students${suffix}`);
  },
  getStudentById: (id: string) => apiFetch<{ student: StudentRecord }>(`/api/students/${encodeURIComponent(id)}`),
  revealStudentPii: (id: string) =>
    apiFetch<{ student: StudentRecord }>(`/api/students/${encodeURIComponent(id)}/reveal-pii`, { method: 'POST' }),
  createLead: (payload: {
    fullName: string;
    phone: string;
    email: string;
    program: string;
    campus: StudentRecord['campus'];
    sourceChannel: Exclude<CommunicationChannel, 'internal_note'>;
    city?: string;
    intake?: string;
    guardianName?: string;
    guardianPhone?: string;
    notes?: string;
    assignedCounsellorId?: string;
  }) =>
    apiFetch<{ student: StudentRecord; deduplicated?: boolean }>('/api/students', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  runEscalations: () =>
    apiFetch<{ escalatedCount: number; escalatedCodes: string[] }>('/api/leads/run-escalations', {
      method: 'POST',
    }),
  assignLead: (studentId: string, counsellorId: string) =>
    apiFetch<{ student: StudentRecord }>(`/api/students/${encodeURIComponent(studentId)}/assign`, {
      method: 'PATCH',
      body: JSON.stringify({ counsellorId }),
    }),
  updateStage: (studentId: string, stage: AdmissionStage) =>
    apiFetch<{ student: StudentRecord }>(`/api/students/${encodeURIComponent(studentId)}/stage`, {
      method: 'PATCH',
      body: JSON.stringify({ stage }),
    }),
  toggleDocument: (studentId: string, docId: string, verified: boolean) =>
    apiFetch<{ student: StudentRecord }>(
      `/api/students/${encodeURIComponent(studentId)}/documents/${encodeURIComponent(docId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ verified }),
      },
    ),
  sendMessage: (studentId: string, payload: { channel: CommunicationChannel; body: string; summary?: string }) =>
    apiFetch<{ student: StudentRecord }>(`/api/students/${encodeURIComponent(studentId)}/messages`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getInbox: (channel = 'all') =>
    apiFetch<{ items: InboxItem[]; total: number }>(`/api/inbox?channel=${encodeURIComponent(channel)}`),
  attemptExport: () =>
    apiFetch<{ error: string }>('/api/export/students', {
      method: 'POST',
    }),
  recordSecurityEvent: (
    action: Extract<AuditAction, 'COPY_ATTEMPT_BLOCKED' | 'PRINT_ATTEMPT_BLOCKED'>,
    targetId?: string,
    targetLabel?: string,
  ) =>
    apiFetch<{ recorded: boolean; id: string }>('/api/audit/events', {
      method: 'POST',
      body: JSON.stringify({ action, targetId, targetLabel }),
    }),
  getAuditLogs: () =>
    apiFetch<{
      logs: AuditLogEntry[];
      total: number;
      chain: { valid: boolean; checkedCount: number; brokenAtId: string | null };
    }>('/api/audit/logs'),
  verifyAuditChain: () =>
    apiFetch<{ valid: boolean; checkedCount: number; brokenAtId: string | null }>('/api/audit/verify'),
  getSecurityStatus: () => apiFetch<SecurityStatusPayload>('/api/admin/security-status'),
  updateSecurityPolicy: (payload: { officeEnforcementEnabled: boolean }) =>
    apiFetch<{ officeEnforcementEnabled: boolean }>('/api/admin/security-policy', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  registerDevice: (payload: { label: string; fingerprint: string; ownerStaffId: string }) =>
    apiFetch<{ device: RegisteredDevice }>('/api/admin/devices', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  toggleDeviceStatus: (deviceId: string) =>
    apiFetch<{ device: RegisteredDevice }>(`/api/admin/devices/${encodeURIComponent(deviceId)}/revoke`, {
      method: 'PATCH',
    }),
  revokeSession: (jti: string) =>
    apiFetch<{ session: { jti: string; revoked: boolean } }>(`/api/admin/sessions/${encodeURIComponent(jti)}/revoke`, {
      method: 'POST',
    }),
  setStaffPassword: (staffId: string, password: string) =>
    apiFetch<{ ok: boolean; staffName: string }>(`/api/admin/staff/${encodeURIComponent(staffId)}/set-password`, {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),
  createBackup: () => apiFetch<{ backup: BackupRecord }>('/api/admin/backups', { method: 'POST' }),
  verifyBackup: (backupId: string) =>
    apiFetch<{ valid: boolean; reason?: string; backup: BackupRecord }>(
      `/api/admin/backups/${encodeURIComponent(backupId)}/verify`,
      { method: 'POST' },
    ),
  getGatewayStatus: () => apiFetch<GatewayStatus>('/api/gateway/status'),
  simulateInboundWebhook: (payload: {
    channel: Exclude<CommunicationChannel, 'internal_note'>;
    fullName: string;
    phone: string;
    email: string;
    program: string;
    body: string;
  }) =>
    apiFetch<{ outcome: 'lead_created' | 'lead_matched'; student: StudentRecord }>('/api/gateway/simulate-inbound', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  retryQueueItem: (id: string) =>
    apiFetch<{ item: OutboundQueueItem }>(`/api/gateway/queue/${encodeURIComponent(id)}/retry`, {
      method: 'POST',
    }),
};
