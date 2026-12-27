import { useEffect, useState } from 'react';
import { CheckCircle2, Lock, RefreshCw, ShieldAlert } from 'lucide-react';
import { api } from '../lib/api.ts';
import type { AuditLogEntry, StaffMember, UserRole } from '../types.ts';
import { formatDateTime, roleLabel } from '../lib/format.ts';

interface AuditLogViewProps {
  currentUser: StaffMember;
  onSwitchRole: (role: UserRole) => void;
  onNotice?: (message: string, tone?: 'info' | 'warning' | 'error') => void;
}

export function AuditLogView({ currentUser, onSwitchRole, onNotice }: AuditLogViewProps) {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [chain, setChain] = useState<{ valid: boolean; checkedCount: number; brokenAtId: string | null } | null>(null);
  const [filter, setFilter] = useState<'all' | 'blocked' | 'warning' | 'info'>('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = () => {
    if (currentUser.role !== 'manager') return;
    setLoading(true);
    setError(null);
    api
      .getAuditLogs()
      .then((res) => {
        setLogs(res.logs);
        setChain(res.chain);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to fetch audit logs.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadLogs();
  }, [currentUser.id]);

  const handleVerifyChain = async () => {
    try {
      const res = await api.verifyAuditChain();
      setChain(res);
      onNotice?.(
        res.valid
          ? `SHA-256 chain verified intact across ${res.checkedCount} audit records.`
          : `Integrity check failed at entry ${res.brokenAtId}.`,
        res.valid ? 'info' : 'error',
      );
    } catch (err) {
      onNotice?.(err instanceof Error ? err.message : 'Chain verification failed.', 'error');
    }
  };

  if (currentUser.role !== 'manager') {
    return (
      <div className="mx-auto max-w-xl rounded-md border border-[#DCDAC6] bg-white p-8 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#F0EFE0] text-slate-600">
          <Lock className="h-5 w-5" />
        </div>
        <h1 className="mt-4 text-xl font-semibold text-[#172544]">Audit Log Restricted</h1>
        <p className="mt-2 text-sm text-slate-600">
          Your current role ({roleLabel(currentUser.role)}) does not have permission to inspect security logs. Only the
          Admissions Director (Manager) can review access attempts, blocked exports, and contact reveals.
        </p>
        <button
          type="button"
          onClick={() => onSwitchRole('manager')}
          className="mt-5 rounded-md bg-[#304B8E] px-4 py-2 text-xs font-medium text-white hover:bg-[#243A70]"
        >
          Switch to Manager View
        </button>
      </div>
    );
  }

  const visibleLogs = logs.filter((l) => filter === 'all' || l.severity === filter);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DCDAC6] pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#172544]">Tamper-Evident Security Audit Log</h1>
          <p className="mt-1 text-sm text-slate-600">
            Persistent, SHA-256 hash-chained log inside the AES-256-GCM encrypted vault.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleVerifyChain}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#C9C6B1] bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-[#F7F6EE] whitespace-nowrap shrink-0"
          >
            {chain?.valid === false ? (
              <ShieldAlert className="h-3.5 w-3.5 text-red-700" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
            )}
            Verify Hash Chain
          </button>
          <button
            type="button"
            onClick={loadLogs}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#C9C6B1] bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-[#F7F6EE] whitespace-nowrap shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {chain && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-md border px-4 py-2.5 text-xs ${
            chain.valid
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          <span>
            {chain.valid
              ? `Hash chain intact — ${chain.checkedCount} encrypted audit entries verified against previous SHA-256 digests.`
              : `Tamper warning — hash mismatch detected at entry ${chain.brokenAtId}.`}
          </span>
          <span className="font-mono text-[11px]">Algorithm: SHA-256 chain</span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1 rounded-md bg-[#F0EFE0] p-1 w-fit">
        {(
          [
            { id: 'all', label: `All (${logs.length})` },
            { id: 'blocked', label: `Blocked (${logs.filter((l) => l.severity === 'blocked').length})` },
            { id: 'warning', label: `Warnings (${logs.filter((l) => l.severity === 'warning').length})` },
            { id: 'info', label: `Activity (${logs.filter((l) => l.severity === 'info').length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              filter === tab.id ? 'bg-white text-[#172544] shadow-sm' : 'text-slate-600 hover:text-[#172544]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">{error}</div>
      )}

      <div className="overflow-hidden rounded-md border border-[#DCDAC6] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#DCDAC6] bg-[#F7F6EE] text-xs font-medium text-slate-500">
              <tr>
                <th className="px-5 py-3">Timestamp</th>
                <th className="px-4 py-3">Event</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Detail</th>
                <th className="px-4 py-3">Hash</th>
                <th className="px-5 py-3 text-right">Origin IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E9E7D8]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                    Loading audit log...
                  </td>
                </tr>
              ) : (
                visibleLogs.map((log) => (
                  <tr key={log.id} className="align-top">
                    <td className="px-5 py-3 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDateTime(log.timestamp)}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold whitespace-nowrap">
                      <span
                        className={
                          log.severity === 'blocked'
                            ? 'text-red-700'
                            : log.severity === 'warning'
                              ? 'text-amber-700'
                              : 'text-slate-700'
                        }
                      >
                        {log.action.replaceAll('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="text-xs font-medium text-[#172544]">{log.actorName}</div>
                      <div className="text-[11px] text-slate-500">{roleLabel(log.actorRole)}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700 max-w-md">
                      <div>{log.detail}</div>
                      {log.targetLabel && (
                        <div className="mt-0.5 font-mono text-[11px] text-slate-400">{log.targetLabel}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                      {log.entryHash ? `${log.entryHash.slice(0, 10)}...` : '—'}
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {log.ipAddress}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
