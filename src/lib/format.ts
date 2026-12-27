import type { AdmissionStage, CommunicationChannel, StaffMember } from '../types.ts';

export const AVATAR_MAP: Record<NonNullable<StaffMember['avatarKey']>, string> = {
  priya: '/src/assets/images/avatar_counsellor_priya_1798309212668.jpg',
  rohan: '/src/assets/images/avatar_lead_rohan_1798309212400.jpg',
  ananya: '/src/assets/images/avatar_manager_ananya_1798309212567.jpg',
};

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatRelative(iso: string): string {
  const date = new Date(iso);
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.round(diffMs / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHrs = Math.round(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  const diffDays = Math.round(diffHrs / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return formatShortDate(iso);
}

export function formatDuration(seconds?: number): string {
  if (!seconds) return '';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')} call`;
}

export function stageTextColor(stage: AdmissionStage): string {
  switch (stage) {
    case 'admitted':
      return 'text-emerald-700';
    case 'offer_issued':
      return 'text-[#304B8E]';
    case 'application':
      return 'text-[#2D6EA0]';
    case 'campus_visit':
      return 'text-amber-700';
    case 'deferred':
      return 'text-slate-500';
    default:
      return 'text-[#4688BD]';
  }
}

export function channelAccentColor(channel: CommunicationChannel): string {
  switch (channel) {
    case 'whatsapp':
      return 'text-emerald-700';
    case 'email':
      return 'text-[#304B8E]';
    case 'call':
      return 'text-[#2D6EA0]';
    case 'sms':
      return 'text-amber-700';
    case 'web_chat':
      return 'text-[#1D7A94]';
    case 'walk_in':
      return 'text-[#172544]';
    case 'web_form':
      return 'text-[#4688BD]';
    case 'internal_note':
      return 'text-slate-500';
  }
}

export function roleLabel(role: StaffMember['role']): string {
  if (role === 'team_leader') return 'Team Leader';
  if (role === 'manager') return 'Manager';
  return 'Counsellor';
}
