import { useEffect, useState, type ClipboardEvent, type FormEvent } from 'react';
import {
  CheckSquare,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MessageSquare,
  Phone,
  Send,
  ShieldAlert,
  Square,
  UserCheck,
  X,
} from 'lucide-react';
import { api, type ApiMeta } from '../lib/api.ts';
import { channelAccentColor, formatDateTime, formatDuration, stageTextColor } from '../lib/format.ts';
import type { AdmissionStage, CommunicationChannel, StaffMember, StudentRecord } from '../types.ts';
import { CHANNEL_LABELS, STAGE_LABELS, STAGE_ORDER } from '../types.ts';

interface StudentProfileDrawerProps {
  studentId: string | null;
  onClose: () => void;
  currentUser: StaffMember;
  clientIp: string;
  meta: ApiMeta | null;
  onUpdated: (student: StudentRecord) => void;
  onNotice: (message: string, tone?: 'info' | 'warning' | 'error') => void;
}

const REPLY_CHANNELS: Array<{ value: CommunicationChannel; label: string }> = [
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'email', label: 'Email' },
  { value: 'call', label: 'Call Log' },
  { value: 'sms', label: 'SMS' },
  { value: 'walk_in', label: 'Walk-In' },
  { value: 'internal_note', label: 'Internal Note' },
];

export function StudentProfileDrawer({
  studentId,
  onClose,
  currentUser,
  clientIp,
  meta,
  onUpdated,
  onNotice,
}: StudentProfileDrawerProps) {
  const [student, setStudent] = useState<StudentRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [channel, setChannel] = useState<CommunicationChannel>('whatsapp');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [revealing, setRevealing] = useState(false);
  const [activeFilter, setActiveFilter] = useState<'all' | CommunicationChannel>('all');

  useEffect(() => {
    if (!studentId) {
      setStudent(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .getStudentById(studentId)
      .then((res) => {
        if (!cancelled) setStudent(res.student);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load profile.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [studentId, currentUser.id]);

  // Listen for print attempts while viewing sensitive student data
  useEffect(() => {
    if (!student) return;
    const handleBeforePrint = () => {
      void api.recordSecurityEvent('PRINT_ATTEMPT_BLOCKED', student.id, `${student.studentCode} · ${student.fullName}`);
      onNotice('Print blocked: sensitive student details hidden and event logged.', 'warning');
    };
    window.addEventListener('beforeprint', handleBeforePrint);
    return () => window.removeEventListener('beforeprint', handleBeforePrint);
  }, [student, onNotice]);

  if (!studentId) return null;

  const handleBlockedCopy = (e: ClipboardEvent<HTMLElement>) => {
    e.preventDefault();
    if (student) {
      void api.recordSecurityEvent('COPY_ATTEMPT_BLOCKED', student.id, `${student.studentCode} · ${student.fullName}`);
      onNotice('Copying protected contact data is blocked and logged to the security audit trail.', 'warning');
    }
  };

  const handleRevealPii = async () => {
    if (!student) return;
    if (!student.piiMasked) {
      setStudent((prev) => (prev ? { ...prev } : prev));
      // Re-fetch masked version cleanly
      const refreshed = await api.getStudentById(student.id);
      setStudent(refreshed.student);
      return;
    }
    setRevealing(true);
    try {
      const res = await api.revealStudentPii(student.id);
      setStudent(res.student);
      onNotice('Unmasked contact details displayed for this session and recorded in the audit log.', 'warning');
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Contact reveal denied.', 'error');
    } finally {
      setRevealing(false);
    }
  };

  const handleStageChange = async (nextStage: AdmissionStage) => {
    if (!student) return;
    try {
      const res = await api.updateStage(student.id, nextStage);
      setStudent(res.student);
      onUpdated(res.student);
      onNotice(`Stage updated to ${STAGE_LABELS[nextStage]}.`, 'info');
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Could not update stage.', 'error');
    }
  };

  const handleAssign = async (counsellorId: string) => {
    if (!student || !counsellorId) return;
    try {
      const res = await api.assignLead(student.id, counsellorId);
      setStudent(res.student);
      onUpdated(res.student);
      onNotice(`Reassigned to ${res.student.assignedCounsellorName}.`, 'info');
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Could not reassign lead.', 'error');
    }
  };

  const handleToggleDoc = async (docId: string, nextVerified: boolean) => {
    if (!student) return;
    try {
      const res = await api.toggleDocument(student.id, docId, nextVerified);
      setStudent(res.student);
      onUpdated(res.student);
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Could not update document status.', 'error');
    }
  };

  const handleSendMessage = async (e: FormEvent) => {
    e.preventDefault();
    if (!student || !body.trim()) return;
    setSending(true);
    try {
      const res = await api.sendMessage(student.id, {
        channel,
        body: body.trim(),
      });
      setStudent(res.student);
      setBody('');
      onUpdated(res.student);
      onNotice(
        channel === 'internal_note'
          ? 'Internal note saved to student timeline.'
          : `${CHANNEL_LABELS[channel]} sent via masked office relay.`,
        'info',
      );
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Failed to log communication.', 'error');
    } finally {
      setSending(false);
    }
  };

  const visibleMessages = student
    ? [...student.messages]
        .filter((m) => activeFilter === 'all' || m.channel === activeFilter)
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    : [];

  const verifiedCount = student ? student.documents.filter((d) => d.verified).length : 0;

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-[#172544]/35" role="dialog" aria-modal="true">
      <div className="flex-1" onClick={onClose} aria-hidden="true" />
      <aside className="relative flex h-full w-full max-w-3xl flex-col border-l border-[#DCDAC6] bg-white shadow-2xl">
        {/* Print-only safeguard warning */}
        <div className="print-only-warning p-8 text-center">
          <p className="text-lg font-semibold text-[#172544]">Printing disabled by CampusVault security policy</p>
          <p className="mt-2 text-sm text-slate-600">
            Student records are watermarked and restricted to authorized office sessions.
          </p>
        </div>

        {/* Drawer header */}
        <div className="no-print-sensitive flex items-start justify-between gap-4 border-b border-[#DCDAC6] px-6 py-4">
          <div className="min-w-0">
            {student ? (
              <>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="font-mono tabular-nums">{student.studentCode}</span>
                  <span aria-hidden="true">·</span>
                  <span>{student.campus}</span>
                  <span aria-hidden="true">·</span>
                  <span className={stageTextColor(student.stage) + ' font-medium'}>{STAGE_LABELS[student.stage]}</span>
                </div>
                <h2 className="mt-1 truncate text-xl font-semibold text-[#172544]">{student.fullName}</h2>
                <p className="text-sm text-slate-600">
                  {student.program} · {student.intake} intake · {student.city}
                </p>
              </>
            ) : (
              <h2 className="text-lg font-semibold text-[#172544]">Student Profile</h2>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-2 text-slate-500 hover:bg-[#F0EFE0] hover:text-[#172544] shrink-0"
            aria-label="Close student profile"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Main scrollable body with subtle employee watermark */}
        <div
          className="no-print-sensitive watermark-surface flex-1 overflow-y-auto px-6 py-5"
          style={{
            backgroundImage: `repeating-linear-gradient(-24deg, transparent, transparent 140px, rgba(15, 23, 42, 0.014) 140px, rgba(15, 23, 42, 0.014) 141px)`,
          }}
        >
          {loading && (
            <div className="space-y-4">
              <div className="h-20 rounded-md bg-[#F0EFE0]" />
              <div className="h-32 rounded-md bg-[#F0EFE0]" />
              <div className="h-48 rounded-md bg-[#F0EFE0]" />
            </div>
          )}

          {error && !loading && (
            <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>
          )}

          {student && !loading && (
            <div className="space-y-6">
              {/* Protected Contact Bar */}
              <section
                onCopy={handleBlockedCopy}
                onContextMenu={(e) => {
                  e.preventDefault();
                  void api.recordSecurityEvent('COPY_ATTEMPT_BLOCKED', student.id, `${student.studentCode} · Context Menu`);
                  onNotice('Right-click copying disabled on protected student fields.', 'warning');
                }}
                className="select-none rounded-md border border-[#DCDAC6] bg-[#F7F6EE] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCDAC6] pb-3">
                  <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
                    <Lock className="h-3.5 w-3.5 text-[#304B8E]" />
                    <span>
                      {student.piiMasked
                        ? 'Contact details masked · Office relay active'
                        : 'Unmasked view · Logged to audit trail'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleRevealPii}
                      disabled={revealing}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#C9C6B1] bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-[#F0EFE0] whitespace-nowrap shrink-0"
                    >
                      {student.piiMasked ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                      {student.piiMasked
                        ? currentUser.role === 'manager'
                          ? 'Reveal PII (Logged)'
                          : 'Request Unmask (Blocked)'
                        : 'Re-mask PII'}
                    </button>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-4 text-xs sm:grid-cols-3">
                  <div>
                    <p className="text-slate-500">Student mobile</p>
                    <p className="mt-0.5 font-mono font-medium text-[#172544] tabular-nums">{student.phone}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Student email</p>
                    <p className="mt-0.5 font-mono font-medium text-[#172544] truncate">{student.email}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Guardian ({student.guardianName})</p>
                    <p className="mt-0.5 font-mono font-medium text-[#172544] tabular-nums">{student.guardianPhone}</p>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#DCDAC6] pt-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setChannel('call');
                        setBody('Outbound follow-up call placed via masked VoIP SIP relay.');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md bg-white px-3 py-1.5 text-xs font-medium text-slate-700 border border-[#C9C6B1] hover:bg-[#F0EFE0] whitespace-nowrap shrink-0"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      Call via Relay
                    </button>
                    <button
                      type="button"
                      onClick={() => setChannel('whatsapp')}
                      className="inline-flex items-center gap-1.5 rounded-md bg-white px-3 py-1.5 text-xs font-medium text-slate-700 border border-[#C9C6B1] hover:bg-[#F0EFE0] whitespace-nowrap shrink-0"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      WhatsApp Reply
                    </button>
                    <button
                      type="button"
                      onClick={() => setChannel('email')}
                      className="inline-flex items-center gap-1.5 rounded-md bg-white px-3 py-1.5 text-xs font-medium text-slate-700 border border-[#C9C6B1] hover:bg-[#F0EFE0] whitespace-nowrap shrink-0"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      Send Email
                    </button>
                  </div>
                  <p className="text-[11px] font-mono text-slate-400">
                    Session: {currentUser.employeeCode} · {clientIp}
                  </p>
                </div>
              </section>

              {/* Admission Stage & Assignment */}
              <section className="space-y-3 border-b border-[#DCDAC6] pb-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold text-[#172544]">Admission Stage</h3>
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <UserCheck className="h-3.5 w-3.5 text-slate-400" />
                    <span>Counsellor:</span>
                    {currentUser.role === 'counsellor' ? (
                      <span className="font-medium text-[#172544]">{student.assignedCounsellorName}</span>
                    ) : (
                      <select
                        aria-label="Assign counsellor"
                        value={student.assignedCounsellorId || ''}
                        onChange={(e) => handleAssign(e.target.value)}
                        className="rounded-md border border-[#C9C6B1] bg-white px-2.5 py-1 text-xs font-medium text-[#172544] focus:border-[#304B8E] focus:outline-none"
                      >
                        <option value="" disabled>
                          Unassigned
                        </option>
                        {(meta?.counsellors || []).map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-6">
                  {STAGE_ORDER.map((stage) => {
                    const currentIdx = STAGE_ORDER.indexOf(student.stage);
                    const stepIdx = STAGE_ORDER.indexOf(stage);
                    const isActive = student.stage === stage;
                    const isComplete = currentIdx !== -1 && stepIdx < currentIdx;
                    return (
                      <button
                        key={stage}
                        type="button"
                        onClick={() => handleStageChange(stage)}
                        className={`rounded-md border px-2 py-2 text-center text-xs font-medium transition-colors whitespace-nowrap ${
                          isActive
                            ? 'border-[#304B8E] bg-[#304B8E] text-white'
                            : isComplete
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                              : 'border-[#DCDAC6] bg-white text-slate-600 hover:bg-[#F7F6EE]'
                        }`}
                      >
                        {STAGE_LABELS[stage]}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Fee estimate: ${student.feeEstimateUsd.toLocaleString('en-US')} / year</span>
                  <button
                    type="button"
                    onClick={() => handleStageChange(student.stage === 'deferred' ? 'contacted' : 'deferred')}
                    className="font-medium text-slate-600 underline underline-offset-2 hover:text-[#172544]"
                  >
                    {student.stage === 'deferred' ? 'Reactivate lead' : 'Mark as deferred'}
                  </button>
                </div>
              </section>

              {/* Document Checklist */}
              <section className="border-b border-[#DCDAC6] pb-5">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#172544]">Admission Documents</h3>
                  <span className="text-xs font-mono text-slate-500 tabular-nums">
                    {verifiedCount} / {student.documents.length} verified
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {student.documents.map((doc) => (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => handleToggleDoc(doc.id, !doc.verified)}
                      className="flex items-center justify-between gap-2 rounded-md border border-[#DCDAC6] px-3 py-2 text-left text-xs hover:bg-[#F7F6EE]"
                    >
                      <span className="flex items-center gap-2 font-medium text-slate-800">
                        {doc.verified ? (
                          <CheckSquare className="h-4 w-4 text-emerald-600 shrink-0" />
                        ) : (
                          <Square className="h-4 w-4 text-slate-400 shrink-0" />
                        )}
                        {doc.label}
                      </span>
                      <span className="text-[11px] text-slate-400 shrink-0">
                        {doc.verified ? doc.verifiedBy || 'Verified' : 'Pending'}
                      </span>
                    </button>
                  ))}
                </div>
              </section>

              {/* Omnichannel Reply Composer */}
              <section className="space-y-3 border-b border-[#DCDAC6] pb-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#172544]">Send Message or Log Interaction</h3>
                  <span className="text-xs text-slate-500">All channels route through office server</span>
                </div>

                <form onSubmit={handleSendMessage} className="space-y-3">
                  <div className="flex flex-wrap gap-1 rounded-md bg-[#F0EFE0] p-1">
                    {REPLY_CHANNELS.map((item) => (
                      <button
                        key={item.value}
                        type="button"
                        onClick={() => setChannel(item.value)}
                        className={`rounded px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          channel === item.value
                            ? 'bg-white text-[#172544] shadow-sm'
                            : 'text-slate-600 hover:text-[#172544]'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>

                  <textarea
                    rows={3}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder={
                      channel === 'internal_note'
                        ? 'Add a private note for counsellors and team leaders...'
                        : `Type ${CHANNEL_LABELS[channel]} message to send via masked relay...`
                    }
                    className="w-full rounded-md border border-[#C9C6B1] bg-white px-3 py-2 text-sm text-[#172544] focus:border-[#304B8E] focus:outline-none focus:ring-1 focus:ring-[#304B8E]"
                  />

                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                      <ShieldAlert className="h-3.5 w-3.5 text-slate-400" />
                      Logged permanently under {currentUser.name}
                    </span>
                    <button
                      type="submit"
                      disabled={sending || !body.trim()}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#304B8E] px-4 py-2 text-xs font-medium text-white hover:bg-[#243A70] disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {sending ? 'Sending...' : channel === 'internal_note' ? 'Save Note' : `Send ${CHANNEL_LABELS[channel]}`}
                    </button>
                  </div>
                </form>
              </section>

              {/* Unified Omnichannel Timeline */}
              <section className="space-y-3 pb-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#172544]">
                    Unified Communication Timeline ({student.messages.length})
                  </h3>
                  <select
                    aria-label="Filter timeline channel"
                    value={activeFilter}
                    onChange={(e) => setActiveFilter(e.target.value as 'all' | CommunicationChannel)}
                    className="rounded-md border border-[#C9C6B1] bg-white px-2.5 py-1 text-xs text-slate-700"
                  >
                    <option value="all">All channels</option>
                    {Object.entries(CHANNEL_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                {visibleMessages.length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-500">No messages recorded for this channel yet.</p>
                ) : (
                  <div className="divide-y divide-[#DCDAC6] border-t border-[#DCDAC6]">
                    {visibleMessages.map((msg) => (
                      <article key={msg.id} className="py-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                          <div className="flex items-center gap-2">
                            <span className={`font-semibold ${channelAccentColor(msg.channel)}`}>
                              {CHANNEL_LABELS[msg.channel]}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="capitalize">{msg.direction}</span>
                            <span aria-hidden="true">·</span>
                            <span className="text-slate-700">{msg.author}</span>
                            {msg.durationSec ? (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">{formatDuration(msg.durationSec)}</span>
                              </>
                            ) : null}
                          </div>
                          <span className="font-mono tabular-nums">{formatDateTime(msg.timestamp)}</span>
                        </div>
                        <p className="mt-1 text-sm font-medium text-[#172544]">{msg.summary}</p>
                        <p className="mt-1 text-sm leading-relaxed text-slate-600">{msg.body}</p>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
