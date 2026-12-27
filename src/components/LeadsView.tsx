import { useState } from 'react';
import { AlertTriangle, Download, Search, ShieldAlert } from 'lucide-react';
import { api, type ApiMeta } from '../lib/api.ts';
import type { StaffMember, StudentRecord } from '../types.ts';
import { CHANNEL_LABELS, STAGE_LABELS } from '../types.ts';
import { formatRelative, stageTextColor } from '../lib/format.ts';

interface LeadsViewProps {
  students: StudentRecord[];
  roleScope: string;
  loading: boolean;
  currentUser: StaffMember;
  meta: ApiMeta | null;
  search: string;
  onSearchChange: (q: string) => void;
  stageFilter: string;
  onStageFilterChange: (s: string) => void;
  channelFilter: string;
  onChannelFilterChange: (c: string) => void;
  onSelectStudent: (id: string) => void;
  onUpdated: (student?: StudentRecord) => void;
  onNotice: (message: string, tone?: 'info' | 'warning' | 'error') => void;
  onOpenCapture: () => void;
}

const FILTER_TABS = [
  { id: 'all', label: 'All' },
  { id: 'unassigned', label: 'Unassigned' },
  { id: 'escalated', label: 'Escalated' },
  { id: 'enquiry', label: 'Enquiry' },
  { id: 'contacted', label: 'Contacted' },
  { id: 'campus_visit', label: 'Campus Visit' },
  { id: 'application', label: 'Application' },
  { id: 'offer_issued', label: 'Offer' },
  { id: 'admitted', label: 'Admitted' },
];

export function LeadsView({
  students,
  roleScope,
  loading,
  currentUser,
  meta,
  search,
  onSearchChange,
  stageFilter,
  onStageFilterChange,
  channelFilter,
  onChannelFilterChange,
  onSelectStudent,
  onUpdated,
  onNotice,
  onOpenCapture,
}: LeadsViewProps) {
  const [exportChecking, setExportChecking] = useState(false);
  const [escalating, setEscalating] = useState(false);

  const handleAttemptExport = async () => {
    setExportChecking(true);
    try {
      await api.attemptExport();
    } catch (err) {
      onNotice(
        err instanceof Error
          ? err.message
          : 'Export blocked by security policy and recorded in the audit log.',
        'error',
      );
    } finally {
      setExportChecking(false);
    }
  };

  const handleRunEscalations = async () => {
    setEscalating(true);
    try {
      const res = await api.runEscalations();
      onNotice(
        res.escalatedCount > 0
          ? `Escalated ${res.escalatedCount} overdue lead(s): ${res.escalatedCodes.join(', ')}.`
          : 'No new overdue leads require escalation.',
        res.escalatedCount > 0 ? 'warning' : 'info',
      );
      onUpdated();
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Escalation sweep failed.', 'error');
    } finally {
      setEscalating(false);
    }
  };

  const handleQuickAssign = async (studentId: string, counsellorId: string) => {
    try {
      const { student } = await api.assignLead(studentId, counsellorId);
      onUpdated(student);
      onNotice(`Assigned ${student.fullName} to ${student.assignedCounsellorName}.`, 'info');
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Unable to assign lead.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DCDAC6] pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#172544]">Leads & Enquiries</h1>
          <p className="mt-1 text-sm text-slate-600">
            {roleScope} · Contact numbers remain masked in every directory query.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {currentUser.role !== 'counsellor' && (
            <button
              type="button"
              onClick={handleRunEscalations}
              disabled={escalating}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#C9C6B1] bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-[#F7F6EE] whitespace-nowrap shrink-0"
            >
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
              {escalating ? 'Checking...' : 'Run Escalations'}
            </button>
          )}
          <button
            type="button"
            onClick={handleAttemptExport}
            disabled={exportChecking}
            className="inline-flex items-center gap-2 rounded-md border border-[#C9C6B1] bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-[#F7F6EE] whitespace-nowrap shrink-0"
            title="Demonstrates live server-side anti-export blocking"
          >
            <Download className="h-3.5 w-3.5 text-slate-500" />
            Export CSV (Policy Protected)
          </button>
        </div>
      </div>

      {/* Filters toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-md bg-[#F0EFE0] p-1">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onStageFilterChange(tab.id)}
              className={`rounded px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                stageFilter === tab.id
                  ? 'bg-white text-[#172544] shadow-sm'
                  : 'text-slate-600 hover:text-[#172544]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1 sm:flex-none">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search student, ID, program..."
              className="w-full rounded-md border border-[#C9C6B1] bg-white py-2 pl-9 pr-3 text-xs text-[#172544] focus:border-[#304B8E] focus:outline-none focus:ring-1 focus:ring-[#304B8E]"
            />
          </div>

          <select
            aria-label="Filter by source channel"
            value={channelFilter}
            onChange={(e) => onChannelFilterChange(e.target.value)}
            className="rounded-md border border-[#C9C6B1] bg-white px-3 py-2 text-xs text-slate-700 focus:border-[#304B8E] focus:outline-none"
          >
            <option value="all">All channels</option>
            <option value="whatsapp">WhatsApp</option>
            <option value="web_chat">Web Chat</option>
            <option value="web_form">Website Form</option>
            <option value="call">Phone Call</option>
            <option value="walk_in">Walk-In</option>
            <option value="email">Email</option>
            <option value="sms">SMS</option>
          </select>
        </div>
      </div>

      {/* High-density data grid */}
      <div className="overflow-hidden rounded-md border border-[#DCDAC6] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#DCDAC6] bg-[#F7F6EE] text-xs font-medium text-slate-500">
              <tr>
                <th className="px-5 py-3">Student</th>
                <th className="px-4 py-3">Masked Contact</th>
                <th className="px-4 py-3">Program & Campus</th>
                <th className="px-4 py-3">Source</th>
                <th className="px-4 py-3 text-right">Score</th>
                <th className="px-4 py-3">Stage</th>
                <th className="px-4 py-3">Assigned To</th>
                <th className="px-5 py-3 text-right">Last Activity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E9E7D8]">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-5 py-10 text-center text-sm text-slate-500">
                    Loading enquiries...
                  </td>
                </tr>
              ) : students.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-10 text-center">
                    <p className="text-sm font-medium text-slate-700">No students match the current filters.</p>
                    <button
                      type="button"
                      onClick={onOpenCapture}
                      className="mt-3 rounded-md bg-[#304B8E] px-4 py-2 text-xs font-medium text-white hover:bg-[#243A70]"
                    >
                      Capture First Enquiry
                    </button>
                  </td>
                </tr>
              ) : (
                students.map((stu) => (
                  <tr
                    key={stu.id}
                    onClick={() => onSelectStudent(stu.id)}
                    className="cursor-pointer transition-colors hover:bg-[#F7F6EE]"
                  >
                    <td className="px-5 py-3">
                      <div className="font-medium text-[#172544]">
                        {stu.fullName}
                        {stu.escalated && (
                          <span className="ml-1.5 text-[11px] font-semibold text-red-700">· Escalated</span>
                        )}
                      </div>
                      <div className="font-mono text-xs text-slate-500 tabular-nums">
                        {stu.studentCode} · {stu.city}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs text-slate-700 tabular-nums select-none">{stu.phone}</div>
                      <div className="font-mono text-[11px] text-slate-400 select-none">{stu.email}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-xs font-medium text-slate-800">{stu.program}</div>
                      <div className="text-[11px] text-slate-500">{stu.campus}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{CHANNEL_LABELS[stu.sourceChannel]}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-slate-800">
                      {stu.leadScore ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium">
                      <span className={stageTextColor(stu.stage)}>{STAGE_LABELS[stu.stage]}</span>
                    </td>
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      {currentUser.role === 'counsellor' ? (
                        <span className="text-xs text-slate-600">{stu.assignedCounsellorName}</span>
                      ) : (
                        <select
                          aria-label={`Assign ${stu.fullName}`}
                          value={stu.assignedCounsellorId || ''}
                          onChange={(e) => handleQuickAssign(stu.id, e.target.value)}
                          className={`rounded border px-2 py-1 text-xs focus:border-[#304B8E] focus:outline-none ${
                            stu.assignedCounsellorId
                              ? 'border-[#DCDAC6] bg-white text-slate-700'
                              : 'border-amber-300 bg-amber-50 text-amber-800 font-medium'
                          }`}
                        >
                          <option value="" disabled>
                            Assign...
                          </option>
                          {(meta?.counsellors || []).map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-xs text-slate-500 tabular-nums">
                      {formatRelative(stu.lastActivityAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DCDAC6] bg-[#F7F6EE] px-5 py-2.5 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <ShieldAlert className="h-3.5 w-3.5 text-slate-400" />
            Click “Export CSV” to verify HTTP 403 anti-export enforcement or “Run Escalations” to flag overdue SLAs.
          </span>
          <span className="font-mono tabular-nums">{students.length} records shown</span>
        </div>
      </div>
    </div>
  );
}
