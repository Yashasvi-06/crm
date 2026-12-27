import { useEffect, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { api, type InboxItem } from '../lib/api.ts';
import type { CommunicationChannel, StaffMember } from '../types.ts';
import { CHANNEL_LABELS, STAGE_LABELS } from '../types.ts';
import { channelAccentColor, formatDateTime, stageTextColor } from '../lib/format.ts';

interface InboxViewProps {
  currentUser: StaffMember;
  onSelectStudent: (id: string) => void;
}

const CHANNEL_TABS: Array<{ id: 'all' | CommunicationChannel; label: string }> = [
  { id: 'all', label: 'All Channels' },
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'email', label: 'Email' },
  { id: 'call', label: 'Phone Call' },
  { id: 'sms', label: 'SMS' },
  { id: 'web_form', label: 'Website Form' },
  { id: 'walk_in', label: 'Walk-In' },
];

export function InboxView({ currentUser, onSelectStudent }: InboxViewProps) {
  const [channel, setChannel] = useState<'all' | CommunicationChannel>('all');
  const [items, setItems] = useState<InboxItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .getInbox(channel)
      .then((res) => {
        if (!cancelled) setItems(res.items);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [channel, currentUser.id]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DCDAC6] pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#172544]">Unified Omnichannel Inbox</h1>
          <p className="mt-1 text-sm text-slate-600">
            WhatsApp, email, calls, SMS, web enquiries, and campus walk-ins combined into one auditable workspace.
          </p>
        </div>
        <span className="font-mono text-xs text-slate-500 tabular-nums">{items.length} messages</span>
      </div>

      <div className="flex flex-wrap items-center gap-1 rounded-md bg-[#F0EFE0] p-1 w-fit">
        {CHANNEL_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setChannel(tab.id)}
            className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              channel === tab.id ? 'bg-white text-[#172544] shadow-sm' : 'text-slate-600 hover:text-[#172544]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="divide-y divide-[#DCDAC6] rounded-md border border-[#DCDAC6] bg-white">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading unified feed...</div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">No messages recorded for this channel yet.</div>
        ) : (
          items.map((item) => (
            <button
              key={item.messageId}
              type="button"
              onClick={() => onSelectStudent(item.studentId)}
              className="flex w-full items-start justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-[#F7F6EE]"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className={`font-semibold ${channelAccentColor(item.channel)}`}>
                    {CHANNEL_LABELS[item.channel]}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-[#172544]">{item.studentName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{item.studentCode}</span>
                  <span aria-hidden="true">·</span>
                  <span className={stageTextColor(item.stage)}>{STAGE_LABELS[item.stage]}</span>
                </div>
                <p className="mt-1 text-sm font-medium text-[#172544]">{item.summary}</p>
                <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-slate-600">{item.body}</p>
                <p className="mt-1.5 text-[11px] text-slate-400">
                  {item.author} · Assigned to {item.assignedCounsellorName}
                </p>
              </div>
              <div className="flex flex-col items-end gap-1.5 shrink-0">
                <span className="font-mono text-xs text-slate-400 tabular-nums">{formatDateTime(item.timestamp)}</span>
                <span className="inline-flex items-center gap-0.5 text-xs font-medium text-[#304B8E]">
                  Open
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
