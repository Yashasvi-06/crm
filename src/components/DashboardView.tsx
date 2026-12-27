import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, ShieldAlert } from 'lucide-react';
import type { DashboardResponse } from '../types.ts';
import { STAGE_LABELS } from '../types.ts';
import { formatDateTime, stageTextColor } from '../lib/format.ts';

interface DashboardViewProps {
  data: DashboardResponse | null;
  loading: boolean;
  onSelectStudent: (id: string) => void;
  onNavigate: (tab: string) => void;
}

export function DashboardView({ data, loading, onSelectStudent, onNavigate }: DashboardViewProps) {
  if (loading || !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="h-24 rounded-md border border-[#DCDAC6] bg-white animate-pulse" />
          ))}
        </div>
        <div className="h-72 rounded-md border border-[#DCDAC6] bg-white animate-pulse" />
      </div>
    );
  }

  const { role, metrics, funnel, channels, counsellorWorkload, followUpsDue, recentAuditAlerts } = data;

  const headingByRole = {
    counsellor: 'My Counselling Desk',
    team_leader: 'North Wing Team Operations',
    manager: 'Executive Admissions Overview',
  }[role];

  const subtitleByRole = {
    counsellor: 'Only your assigned students are visible. Student phone numbers and emails remain masked for office protection.',
    team_leader: 'Monitor North Wing pod workload, assign queued enquiries, and clear overdue follow-ups.',
    manager: 'Cross-team admissions funnel, channel conversion yield, and live office security audit alerts.',
  }[role];

  const kpis =
    role === 'counsellor'
      ? [
          { label: 'My Active Leads', value: String(metrics.totalLeads), note: 'Assigned solely to you' },
          { label: 'Active Applications', value: String(metrics.activeApplications), note: 'Application & offer stage' },
          { label: 'Admitted', value: String(metrics.admittedCount), note: `${metrics.conversionRate}% conversion rate` },
          { label: 'Overdue Follow-Ups', value: String(metrics.overdueFollowUps), note: `Avg response ${metrics.avgResponseHours}h` },
        ]
      : role === 'team_leader'
        ? [
            { label: 'Pod Leads', value: String(metrics.totalLeads), note: `${metrics.unassignedLeads} unassigned in queue` },
            { label: 'Active Applications', value: String(metrics.activeApplications), note: 'Application & offer stage' },
            { label: 'Admitted (Pod)', value: String(metrics.admittedCount), note: `${metrics.conversionRate}% conversion rate` },
            { label: 'Overdue Follow-Ups', value: String(metrics.overdueFollowUps), note: `SLA target under 2.5h` },
          ]
        : [
            { label: 'Total Enquiries', value: String(metrics.totalLeads), note: `${metrics.unassignedLeads} unassigned awaiting routing` },
            { label: 'Admitted Students', value: String(metrics.admittedCount), note: `${metrics.conversionRate}% overall conversion` },
            { label: 'Overdue Follow-Ups', value: String(metrics.overdueFollowUps), note: `${metrics.activeApplications} in late-stage review` },
            { label: 'Blocked Data Events', value: String(metrics.blockedEventsCount), note: 'Export & reveal attempts stopped' },
          ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DCDAC6] pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#172544]">{headingByRole}</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">{subtitleByRole}</p>
        </div>
        <div className="text-xs text-slate-500">
          <span>{data.officeZone}</span>
          <span className="mx-1.5" aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{data.clientIp}</span>
        </div>
      </div>

      {/* Warm single-elevation KPI grid with palette color coding */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((item, idx) => {
          const topBands = ['bg-[#83D7EA]', 'bg-[#4688BD]', 'bg-[#304B8E]', 'bg-[#6BC8DD]'];
          return (
            <div key={item.label} className="overflow-hidden rounded-md border border-[#DCDAC6] bg-white">
              <div className={`h-1 w-full ${topBands[idx % topBands.length]}`} />
              <div className="px-5 py-4">
                <p className="text-xs font-medium text-slate-600">{item.label}</p>
                <p className="mt-2 font-mono text-3xl font-semibold tracking-tight text-[#304B8E] tabular-nums">
                  {item.value}
                </p>
                <p className="mt-1 text-xs text-slate-500">{item.note}</p>
              </div>
            </div>
          );
        })}
      </section>

      {/* Funnel + Channel charts */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-md border border-[#DCDAC6] bg-white p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#172544]">Admission Funnel by Stage</h2>
              <p className="text-xs text-slate-500">Current student count from first enquiry to confirmed seat</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('pipeline')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#304B8E] hover:underline whitespace-nowrap shrink-0"
            >
              Open pipeline
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={funnel} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#DCDAC6" />
                <XAxis dataKey="label" tick={{ fill: '#334155', fontSize: 12 }} axisLine={{ stroke: '#DCDAC6' }} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: '#E5F6FA' }}
                  contentStyle={{
                    borderRadius: '6px',
                    border: '1px solid #DCDAC6',
                    backgroundColor: '#FFFFFF',
                    boxShadow: 'none',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" name="Students" fill="#4688BD" radius={[5, 5, 0, 0]} maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-md border border-[#DCDAC6] bg-white p-5 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#172544]">Enquiries by Channel</h2>
              <p className="text-xs text-slate-500">All sources unified in one record</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('inbox')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#304B8E] hover:underline whitespace-nowrap shrink-0"
            >
              Open inbox
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="divide-y divide-[#E9E7D8]">
            {channels.map((row, idx) => {
              const pct = metrics.totalLeads > 0 ? Math.round((row.count / metrics.totalLeads) * 100) : 0;
              const barColors = ['bg-[#304B8E]', 'bg-[#4688BD]', 'bg-[#83D7EA]', 'bg-[#5CA2CE]'];
              return (
                <div key={row.channel} className="py-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#172544]">{row.channel}</span>
                    <span className="font-mono text-slate-600 tabular-nums">
                      {row.count} leads · {row.admitted} admitted
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#F0EFE0]">
                    <div
                      className={`h-full rounded-full ${barColors[idx % barColors.length]}`}
                      style={{ width: `${Math.max(pct, 6)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Follow-Ups Queue */}
      <section className="rounded-md border border-[#DCDAC6] bg-white">
        <div className="flex items-center justify-between border-b border-[#DCDAC6] px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-[#172544]">Upcoming & Overdue Follow-Ups</h2>
            <p className="text-xs text-slate-500">Click any student row to open their unified omnichannel profile</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('leads')}
            className="text-xs font-medium text-[#304B8E] hover:underline whitespace-nowrap shrink-0"
          >
            View all leads
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#DCDAC6] bg-[#F7F6EE] text-xs font-medium text-slate-500">
              <tr>
                <th className="px-5 py-2.5">Student</th>
                <th className="px-4 py-2.5">Program</th>
                <th className="px-4 py-2.5">Stage</th>
                <th className="px-4 py-2.5">Counsellor</th>
                <th className="px-5 py-2.5 text-right">Follow-Up Due</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E9E7D8]">
              {followUpsDue.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-sm text-slate-500">
                    All follow-ups are complete.
                  </td>
                </tr>
              ) : (
                followUpsDue.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => onSelectStudent(row.id)}
                    className="cursor-pointer transition-colors hover:bg-[#F7F6EE]"
                  >
                    <td className="px-5 py-3">
                      <div className="font-medium text-[#172544]">{row.fullName}</div>
                      <div className="font-mono text-xs text-slate-500 tabular-nums">{row.studentCode}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">{row.program}</td>
                    <td className="px-4 py-3 text-xs font-medium">
                      <span className={stageTextColor(row.stage)}>{STAGE_LABELS[row.stage]}</span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{row.assignedCounsellorName}</td>
                    <td className="px-5 py-3 text-right font-mono text-xs tabular-nums">
                      <span className={row.overdue ? 'font-semibold text-red-700' : 'text-slate-600'}>
                        {row.overdue ? 'Overdue · ' : ''}
                        {formatDateTime(row.nextFollowUp)}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Role-specific lower row: Counsellor Workload (TL + Manager) & Security Alerts (Manager only) */}
      {(role === 'team_leader' || role === 'manager') && (
        <section className={`grid grid-cols-1 gap-6 ${role === 'manager' ? 'lg:grid-cols-12' : ''}`}>
          <div className={`rounded-md border border-[#DCDAC6] bg-white ${role === 'manager' ? 'lg:col-span-7' : ''}`}>
            <div className="border-b border-[#DCDAC6] px-5 py-3.5">
              <h2 className="text-sm font-semibold text-[#172544]">Counsellor Workload & Yield</h2>
              <p className="text-xs text-slate-500">Balance active enquiries and monitor overdue SLAs across the team</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#DCDAC6] bg-[#F7F6EE] text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-5 py-2.5">Counsellor</th>
                    <th className="px-4 py-2.5">Pod</th>
                    <th className="px-4 py-2.5 text-right">Assigned / Cap</th>
                    <th className="px-4 py-2.5 text-right">Admitted</th>
                    <th className="px-5 py-2.5 text-right">Overdue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9E7D8]">
                  {counsellorWorkload.map((c) => (
                    <tr key={c.id}>
                      <td className="px-5 py-3 font-medium text-[#172544]">{c.name}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{c.podName}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-slate-800 tabular-nums">
                        {c.assigned} / {c.quota}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-emerald-700 tabular-nums">
                        {c.admitted}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-xs tabular-nums">
                        <span className={c.overdue > 0 ? 'font-semibold text-red-700' : 'text-slate-500'}>
                          {c.overdue}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {role === 'manager' && (
            <div className="rounded-md border border-[#DCDAC6] bg-white lg:col-span-5">
              <div className="flex items-center justify-between border-b border-[#DCDAC6] px-5 py-3.5">
                <h2 className="text-sm font-semibold text-[#172544]">Recent Security Audit Events</h2>
                <button
                  type="button"
                  onClick={() => onNavigate('audit')}
                  className="text-xs font-medium text-[#304B8E] hover:underline whitespace-nowrap shrink-0"
                >
                  Full log
                </button>
              </div>
              <div className="divide-y divide-[#E9E7D8] px-5">
                {recentAuditAlerts.map((evt) => (
                  <div key={evt.id} className="py-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          evt.severity === 'blocked'
                            ? 'text-red-700'
                            : evt.severity === 'warning'
                              ? 'text-amber-700'
                              : 'text-slate-700'
                        }`}
                      >
                        <ShieldAlert className="h-3.5 w-3.5" />
                        {evt.action.replaceAll('_', ' ')}
                      </span>
                      <span className="font-mono text-slate-400 tabular-nums">{formatDateTime(evt.timestamp)}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-700">{evt.detail}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {evt.actorName} · {evt.ipAddress}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
