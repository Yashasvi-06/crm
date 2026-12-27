import type { CommunicationChannel, GatewayStatus, OutboundQueueItem, StaffMember, StudentRecord } from '../src/types.ts';
import { CHANNEL_LABELS } from '../src/types.ts';

export function getAdapterStatuses(): GatewayStatus['adapters'] {
  const whatsappOk = Boolean(process.env.WHATSAPP_TOKEN?.trim() && process.env.WHATSAPP_PHONE_ID?.trim());
  const smtpOk = Boolean(process.env.SMTP_HOST?.trim() && process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim());
  const smsOk = Boolean(process.env.SMS_GATEWAY_URL?.trim() && process.env.SMS_API_KEY?.trim());
  const voipOk = Boolean(process.env.VOIP_SIP_ENDPOINT?.trim() && process.env.VOIP_API_KEY?.trim());
  const webhookOk = Boolean(process.env.WEBHOOK_SECRET?.trim());

  return [
    {
      channel: 'whatsapp',
      label: CHANNEL_LABELS.whatsapp,
      configured: whatsappOk,
      mode: whatsappOk ? 'live_ready' : 'sandbox_queued',
      envVars: ['WHATSAPP_TOKEN', 'WHATSAPP_PHONE_ID'],
    },
    {
      channel: 'email',
      label: CHANNEL_LABELS.email,
      configured: smtpOk,
      mode: smtpOk ? 'live_ready' : 'sandbox_queued',
      envVars: ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'],
    },
    {
      channel: 'sms',
      label: CHANNEL_LABELS.sms,
      configured: smsOk,
      mode: smsOk ? 'live_ready' : 'sandbox_queued',
      envVars: ['SMS_GATEWAY_URL', 'SMS_API_KEY'],
    },
    {
      channel: 'call',
      label: CHANNEL_LABELS.call,
      configured: voipOk,
      mode: voipOk ? 'live_ready' : 'sandbox_queued',
      envVars: ['VOIP_SIP_ENDPOINT', 'VOIP_API_KEY'],
    },
    {
      channel: 'web_chat',
      label: CHANNEL_LABELS.web_chat,
      configured: webhookOk,
      mode: webhookOk ? 'live_ready' : 'sandbox_queued',
      envVars: ['WEBHOOK_SECRET'],
    },
    {
      channel: 'web_form',
      label: CHANNEL_LABELS.web_form,
      configured: webhookOk,
      mode: webhookOk ? 'live_ready' : 'sandbox_queued',
      envVars: ['WEBHOOK_SECRET'],
    },
    {
      channel: 'walk_in',
      label: CHANNEL_LABELS.walk_in,
      configured: true,
      mode: 'manual_capture',
      envVars: [],
    },
  ];
}

export function isChannelAdapterConfigured(channel: CommunicationChannel): boolean {
  if (channel === 'internal_note' || channel === 'walk_in') return true;
  const found = getAdapterStatuses().find((a) => a.channel === channel);
  return Boolean(found?.configured);
}

// Transparent rule-based lead scoring (0-100) based on real student attributes and engagement
export function computeLeadScore(student: Pick<StudentRecord, 'sourceChannel' | 'stage' | 'priority' | 'documents' | 'messages' | 'feeEstimateUsd'>): number {
  let score = 25;

  const sourceBonus: Record<StudentRecord['sourceChannel'], number> = {
    walk_in: 18,
    call: 14,
    whatsapp: 12,
    web_chat: 12,
    web_form: 10,
    email: 8,
    sms: 6,
  };
  score += sourceBonus[student.sourceChannel] || 6;

  const stageBonus: Record<StudentRecord['stage'], number> = {
    enquiry: 0,
    contacted: 8,
    campus_visit: 18,
    application: 28,
    offer_issued: 36,
    admitted: 45,
    deferred: -10,
  };
  score += stageBonus[student.stage];

  const verifiedDocs = student.documents.filter((d) => d.verified).length;
  score += Math.min(12, verifiedDocs * 3);

  const inboundReplies = student.messages.filter((m) => m.direction === 'inbound').length;
  score += Math.min(10, inboundReplies * 3);

  if (student.priority === 'high') score += 5;

  return Math.max(0, Math.min(100, Math.round(score)));
}

export function normalizeDigits(raw: string): string {
  return raw.replace(/\D/g, '').slice(-10);
}

export function findDuplicateStudent(
  students: StudentRecord[],
  phone: string,
  email: string,
): StudentRecord | undefined {
  const normPhone = normalizeDigits(phone);
  const normEmail = email.trim().toLowerCase();
  return students.find((s) => {
    const sPhone = normalizeDigits(s.phone);
    const sEmail = s.email.trim().toLowerCase();
    return (normPhone.length >= 8 && sPhone === normPhone) || (normEmail.length > 0 && sEmail === normEmail);
  });
}

// Workload-aware smart routing picks the counsellor with lowest active load ratio (overdue penalty included)
export function pickSmartCounsellor(
  counsellors: StaffMember[],
  students: StudentRecord[],
): StaffMember {
  const now = Date.now();
  const ranked = counsellors.map((c) => {
    const assigned = students.filter((s) => s.assignedCounsellorId === c.id && s.stage !== 'admitted' && s.stage !== 'deferred');
    const overdue = assigned.filter((s) => new Date(s.nextFollowUp).getTime() < now).length;
    const loadScore = assigned.length / Math.max(1, c.activeQuota) + overdue * 0.25;
    return { counsellor: c, loadScore };
  });
  ranked.sort((a, b) => a.loadScore - b.loadScore);
  return ranked[0].counsellor;
}

export function summarizeQueue(queue: OutboundQueueItem[]): GatewayStatus['queueCounts'] {
  return {
    queued: queue.filter((q) => q.status === 'queued').length,
    sent: queue.filter((q) => q.status === 'sent').length,
    delivered: queue.filter((q) => q.status === 'delivered').length,
    failed: queue.filter((q) => q.status === 'failed').length,
  };
}
