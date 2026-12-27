import { useEffect, useState, type FormEvent } from 'react';
import { RefreshCw, Send } from 'lucide-react';
import { api, type ApiMeta } from '../lib/api.ts';
import type { CommunicationChannel, GatewayStatus, StaffMember } from '../types.ts';
import { CHANNEL_LABELS } from '../types.ts';
import { formatDateTime } from '../lib/format.ts';

interface GatewayViewProps {
  currentUser: StaffMember;
  meta: ApiMeta | null;
  onSelectStudent: (id: string) => void;
  onNotice: (message: string, tone?: 'info' | 'warning' | 'error') => void;
}

export function GatewayView({ currentUser, meta, onSelectStudent, onNotice }: GatewayViewProps) {
  const [status, setStatus] = useState<GatewayStatus | null>(null);
  const [loading, setLoading] = useState(true);

  // Inbound webhook tester fields
  const [channel, setChannel] = useState<Exclude<CommunicationChannel, 'internal_note'>>('whatsapp');
  const [fullName, setFullName] = useState('Aarav Verma');
  const [phone, setPhone] = useState('+91 98450 48120');
  const [email, setEmail] = useState('aarav.verma.sample@example.edu');
  const [program, setProgram] = useState(meta?.programs[0] || 'B.Tech Computer Science');
  const [body, setBody] = useState('Hi, following up on my scholarship offer acceptance via WhatsApp.');
  const [sending, setSending] = useState(false);

  const loadGateway = () => {
    setLoading(true);
    api
      .getGatewayStatus()
      .then((res) => setStatus(res))
      .catch((err) => onNotice(err instanceof Error ? err.message : 'Unable to load gateway status.', 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadGateway();
  }, [currentUser.id]);

  const handleSimulateInbound = async (e: FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      const res = await api.simulateInboundWebhook({
        channel,
        fullName,
        phone,
        email,
        program,
        body,
      });
      onNotice(
        res.outcome === 'lead_matched'
          ? `Duplicate detected! Merged inbound ${CHANNEL_LABELS[channel]} message into ${res.student.studentCode} (${res.student.fullName}).`
          : `Auto-created new lead ${res.student.studentCode} and smart-routed to ${res.student.assignedCounsellorName}.`,
        'info',
      );
      loadGateway();
      onSelectStudent(res.student.id);
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Webhook test failed.', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleRetry = async (id: string) => {
    try {
      const { item } = await api.retryQueueItem(id);
      onNotice(
        item.status === 'sent'
          ? `Message sent successfully on attempt ${item.attempts}.`
          : `Retry ${item.attempts}/${item.maxAttempts} recorded (${item.status}). Configure live env vars to dispatch externally.`,
        item.status === 'sent' ? 'info' : 'warning',
      );
      loadGateway();
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Retry failed.', 'error');
    }
  };

  const applySamplePreset = (preset: 'duplicate' | 'new_lead') => {
    if (preset === 'duplicate') {
      setFullName('Aarav Verma');
      setPhone('+91 98450 48120');
      setEmail('aarav.verma.sample@example.edu');
      setChannel('whatsapp');
      setBody('Uploaded the signed offer letter copy. Please confirm receipt.');
    } else {
      setFullName('Karthik Sundaram');
      setPhone('+91 98451 90876');
      setEmail('karthik.s.sample@example.edu');
      setChannel('web_chat');
      setBody('Hi from website chat widget! Looking for B.Tech Computer Science hostel fees and entrance dates.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DCDAC6] pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#172544]">Omnichannel Gateway & Webhooks</h1>
          <p className="mt-1 text-sm text-slate-600">
            Unified backend hub for WhatsApp, Email, SMS, VoIP, Web Chat, and Forms — with honest live-adapter status,
            HMAC-verified webhooks, duplicate merging, and outbound retry queue.
          </p>
        </div>
        <button
          type="button"
          onClick={loadGateway}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#C9C6B1] bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-[#F7F6EE] whitespace-nowrap shrink-0"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {loading && !status ? (
        <div className="h-64 rounded-md border border-[#DCDAC6] bg-white animate-pulse" />
      ) : status ? (
        <div className="space-y-6">
          {/* Adapter Status Grid */}
          <section className="overflow-hidden rounded-md border border-[#DCDAC6] bg-white">
            <div className="border-b border-[#DCDAC6] px-5 py-3.5">
              <h2 className="text-sm font-semibold text-[#172544]">Channel Adapter Readiness</h2>
              <p className="text-xs text-slate-500">
                External channels remain honestly queued until vendor credentials are provided via environment variables.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#DCDAC6] bg-[#F7F6EE] text-slate-500">
                  <tr>
                    <th className="px-5 py-2.5 font-medium">Channel</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-5 py-2.5 font-medium">Required Env Vars</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9E7D8]">
                  {status.adapters.map((a) => (
                    <tr key={a.channel}>
                      <td className="px-5 py-2.5 font-medium text-[#172544]">{a.label}</td>
                      <td className="px-4 py-2.5 font-semibold">
                        <span
                          className={
                            a.mode === 'live_ready'
                              ? 'text-emerald-700'
                              : a.mode === 'manual_capture'
                                ? 'text-slate-700'
                                : 'text-amber-700'
                          }
                        >
                          {a.mode === 'live_ready'
                            ? 'Live Ready'
                            : a.mode === 'manual_capture'
                              ? 'Manual Intake'
                              : 'Queued (Unconfigured)'}
                        </span>
                      </td>
                      <td className="px-5 py-2.5 font-mono text-[11px] text-slate-500">
                        {a.envVars.length > 0 ? a.envVars.join(', ') : 'None (front-desk entry)'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Inbound Webhook Test & Deduplication Demo */}
          {currentUser.role !== 'counsellor' && (
            <section className="rounded-md border border-[#DCDAC6] bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCDAC6] pb-3">
                <div>
                  <h2 className="text-sm font-semibold text-[#172544]">
                    Test Inbound Webhook (Auto-Capture, Duplicate Merge & Smart Routing)
                  </h2>
                  <p className="text-xs text-slate-500">
                    External endpoint: <span className="font-mono">POST /api/webhooks/inbound/:channel</span> (HMAC-SHA256 verified)
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => applySamplePreset('duplicate')}
                    className="rounded-md border border-[#C9C6B1] bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-[#F7F6EE] whitespace-nowrap"
                  >
                    Load Existing Student
                  </button>
                  <button
                    type="button"
                    onClick={() => applySamplePreset('new_lead')}
                    className="rounded-md border border-[#C9C6B1] bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-[#F7F6EE] whitespace-nowrap"
                  >
                    Load New Web Chat Lead
                  </button>
                </div>
              </div>

              <form onSubmit={handleSimulateInbound} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as Exclude<CommunicationChannel, 'internal_note'>)}
                  className="rounded-md border border-[#C9C6B1] bg-white px-3 py-2 text-xs text-[#172544]"
                >
                  <option value="whatsapp">WhatsApp</option>
                  <option value="web_chat">Web Chat</option>
                  <option value="email">Email</option>
                  <option value="sms">SMS</option>
                  <option value="call">Phone Call</option>
                  <option value="web_form">Website Form</option>
                </select>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Sender name"
                  className="rounded-md border border-[#C9C6B1] bg-white px-3 py-2 text-xs text-[#172544]"
                />
                <input
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Phone number"
                  className="rounded-md border border-[#C9C6B1] bg-white px-3 py-2 text-xs font-mono text-[#172544]"
                />
                <input
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  className="rounded-md border border-[#C9C6B1] bg-white px-3 py-2 text-xs text-[#172544]"
                />
                <select
                  value={program}
                  onChange={(e) => setProgram(e.target.value)}
                  className="rounded-md border border-[#C9C6B1] bg-white px-3 py-2 text-xs text-[#172544] sm:col-span-2"
                >
                  {(meta?.programs || [program]).map((prog) => (
                    <option key={prog} value={prog}>
                      {prog}
                    </option>
                  ))}
                </select>
                <textarea
                  required
                  rows={2}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Inbound message body..."
                  className="rounded-md border border-[#C9C6B1] bg-white px-3 py-2 text-xs text-[#172544] sm:col-span-3"
                />
                <div className="sm:col-span-3 flex justify-end">
                  <button
                    type="submit"
                    disabled={sending}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#304B8E] px-4 py-2 text-xs font-medium text-white hover:bg-[#243A70] disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {sending ? 'Processing...' : 'Send Inbound Webhook Test'}
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* Outbound Retry Queue & Recent Webhooks */}
          {currentUser.role !== 'counsellor' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <section className="rounded-md border border-[#DCDAC6] bg-white overflow-hidden">
                <div className="flex items-center justify-between border-b border-[#DCDAC6] px-5 py-3.5">
                  <h2 className="text-sm font-semibold text-[#172544]">Outbound Delivery & Retry Queue</h2>
                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                    {status.queueCounts.queued} queued · {status.queueCounts.failed} failed
                  </span>
                </div>
                <div className="divide-y divide-[#E9E7D8]">
                  {status.queue.length === 0 ? (
                    <p className="px-5 py-6 text-center text-xs text-slate-500">
                      Send a reply from any student profile to inspect queue tracking and retry behavior.
                    </p>
                  ) : (
                    status.queue.map((q) => (
                      <div key={q.id} className="flex items-start justify-between gap-3 px-5 py-3 text-xs">
                        <div className="min-w-0">
                          <div className="font-medium text-[#172544]">
                            {CHANNEL_LABELS[q.channel]} · {q.studentCode} ·{' '}
                            <span
                              className={
                                q.status === 'sent'
                                  ? 'text-emerald-700'
                                  : q.status === 'failed'
                                    ? 'text-red-700'
                                    : 'text-amber-700'
                              }
                            >
                              {q.status}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-slate-600">{q.body}</p>
                          <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                            Attempt {q.attempts}/{q.maxAttempts} · {q.recipientMasked}
                          </p>
                        </div>
                        {q.status !== 'sent' && (
                          <button
                            type="button"
                            onClick={() => handleRetry(q.id)}
                            className="font-medium text-[#304B8E] underline underline-offset-2 shrink-0"
                          >
                            Retry
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </section>

              <section className="rounded-md border border-[#DCDAC6] bg-white overflow-hidden">
                <div className="border-b border-[#DCDAC6] px-5 py-3.5">
                  <h2 className="text-sm font-semibold text-[#172544]">Recent Inbound Webhook Events</h2>
                </div>
                <div className="divide-y divide-[#E9E7D8]">
                  {status.webhooks.length === 0 ? (
                    <p className="px-5 py-6 text-center text-xs text-slate-500">
                      No inbound webhook events logged yet. Run a webhook test above to see real-time syncing.
                    </p>
                  ) : (
                    status.webhooks.map((w) => (
                      <div key={w.id} className="px-5 py-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-[#172544]">
                            {CHANNEL_LABELS[w.channel]} ·{' '}
                            <span
                              className={
                                w.outcome === 'rejected'
                                  ? 'text-red-700'
                                  : w.outcome === 'lead_matched'
                                    ? 'text-[#304B8E]'
                                    : 'text-emerald-700'
                              }
                            >
                              {w.outcome.replace('_', ' ')}
                            </span>
                          </span>
                          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                            {formatDateTime(w.receivedAt)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-slate-600">{w.summary}</p>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
