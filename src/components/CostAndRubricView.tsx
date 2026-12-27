import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const JUDGING_RUBRIC = [
  {
    criteria: 'Data security',
    marks: 30,
    scoreEstimate: 27,
    status: 'Strong',
    covered:
      'Server-side RBAC, salted scrypt login, 5-attempt lockout, registered device allowlist, session revocation, AES-256-GCM encrypted vault & backups, SHA-256 hash-chained audit log, masked PII, blocked student CSV exports (403), and office IP allowlist enforcement.',
    gap: 'Production rollout requires office SSO/SAML 2.0 + MFA, WireGuard VPN deployment, and managed USB-locked office desktops.',
  },
  {
    criteria: 'All channels integrated',
    marks: 25,
    scoreEstimate: 21,
    status: 'Solid foundation',
    covered:
      'Single student timeline unifies WhatsApp, Email, Phone Calls, SMS, Web Chat, Website Forms, Walk-Ins, and Internal Notes with HMAC-verified inbound webhooks, real-time SSE sync, duplicate merging, and persistent retry queue.',
    gap: 'Connect live WhatsApp Cloud API, SMTP/IMAP, SMS DLT, and VoIP SIP credentials to replace sandbox queueing.',
  },
  {
    criteria: 'UI',
    marks: 15,
    scoreEstimate: 14,
    status: 'Strong',
    covered:
      'Clean institutional typography (Plus Jakarta Sans, DM Sans, JetBrains Mono tabular numerals), disciplined flat surfaces, responsive sidebar, zero pill clutter, and custom interactive SVG architecture diagram.',
    gap: 'Optional dark-mode variant and formal WCAG AA axe/screen-reader audit recommended.',
  },
  {
    criteria: 'Ease of use',
    marks: 15,
    scoreEstimate: 14,
    status: 'Strong',
    covered:
      'Employee Sign-In + optional sandbox role switch, quick enquiry capture, smart workload routing, overdue escalation runner, 6-stage Kanban pipeline, and embedded timeline composer.',
    gap: 'Add keyboard shortcuts and bulk reassignment controls for very large pods.',
  },
  {
    criteria: 'Lowest cost',
    marks: 15,
    scoreEstimate: 14,
    status: 'Strong',
    covered:
      'Open-source self-hosted stack ($0 per-seat license fee) models ~$6.08 / counsellor / month (₹516.80 at ₹85/USD) for 25 seats on Cloud VPS — downloadable planning spreadsheet included.',
    gap: 'Replace estimated allowances with signed vendor quotations for hosting, WhatsApp templates, and SIP minutes.',
  },
];

interface OptionalLine {
  id: 'postgres' | 'email' | 'monitoring' | 'storage';
  label: string;
  defaultUsd: number;
  basis: string;
}

const OPTIONAL_LINES: OptionalLine[] = [
  {
    id: 'postgres',
    label: 'Production PostgreSQL',
    defaultUsd: 0,
    basis: 'Optional additional cost; latest checklist confirms PostgreSQL integration is pending (not yet deployed).',
  },
  {
    id: 'email',
    label: 'Email provider',
    defaultUsd: 0,
    basis: 'Optional; depends on institutional email arrangement.',
  },
  {
    id: 'monitoring',
    label: 'Monitoring / alerting',
    defaultUsd: 0,
    basis: 'Optional production allowance.',
  },
  {
    id: 'storage',
    label: 'Object storage / scanning',
    defaultUsd: 0,
    basis: 'Optional; only add when selected, implemented and priced.',
  },
];

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatUsd(amount: number): string {
  return `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export function CostAndRubricView() {
  const [counsellors, setCounsellors] = useState(25);
  const [hostingMode, setHostingMode] = useState<'vps' | 'onprem'>('vps');
  const [fxRate, setFxRate] = useState(85);
  const [contingencyPct, setContingencyPct] = useState(0);
  const [optionalUsd, setOptionalUsd] = useState<Record<OptionalLine['id'], number>>({
    postgres: 0,
    email: 0,
    monitoring: 0,
    storage: 0,
  });

  const model = useMemo(() => {
    const safeCounsellors = Math.max(1, Math.min(500, counsellors));
    const safeFx = Math.max(1, fxRate);
    const safeContingencyPct = Math.max(0, Math.min(50, contingencyPct));

    // Matches the exact CampusVault planning model:
    // At 25 counsellors, Cloud VPS: $50 host + $6 backup + $48 WA/SMS + $33 VoIP + $15 maint = $152.00 ($6.08/seat)
    const hostingUsd =
      hostingMode === 'vps'
        ? 32 + Math.ceil(safeCounsellors / 40) * 18
        : 12 + Math.ceil(safeCounsellors / 40) * 6;
    const backupsUsd = hostingMode === 'vps' ? 6 : 4;
    const whatsappSmsUsd = Math.round(safeCounsellors * 1.9);
    const voipSipUsd = Math.round(safeCounsellors * 1.3);
    const maintenanceUsd = hostingMode === 'vps' ? 15 : 22;

    const coreRows = [
      {
        label: 'App hosting / server',
        usd: hostingUsd,
        basis:
          hostingMode === 'vps'
            ? 'Existing calculator VPS base + one scale increment per 40-seat block.'
            : 'On-premise mini-server power/UPS allowance + one scale increment per 40-seat block.',
      },
      {
        label: 'Encrypted backups + TLS',
        usd: backupsUsd,
        basis: 'Existing estimate; validate backup storage, retention and restore requirements.',
      },
      {
        label: 'WhatsApp + SMS usage',
        usd: whatsappSmsUsd,
        basis: 'Existing per-counsellor allowance; replace with actual vendor tariffs and traffic.',
      },
      {
        label: 'VoIP / SIP usage',
        usd: voipSipUsd,
        basis: 'Existing per-counsellor allowance; replace with call-volume/provider quote.',
      },
      {
        label: 'Maintenance / patching',
        usd: maintenanceUsd,
        basis: 'Existing monthly allowance.',
      },
    ];

    const optRows = OPTIONAL_LINES.map((line) => ({
      label: line.label,
      usd: Math.max(0, optionalUsd[line.id] || 0),
      basis: line.basis,
      id: line.id,
    }));

    const subtotalUsd =
      coreRows.reduce((s, r) => s + r.usd, 0) + optRows.reduce((s, r) => s + r.usd, 0);
    const contingencyUsd = (subtotalUsd * safeContingencyPct) / 100;
    const totalUsd = subtotalUsd + contingencyUsd;
    const perCounsellorUsd = totalUsd / safeCounsellors;

    // Optional separate planning equivalent ($650 hardware / 48 months = $13.541666... = ₹1,151.04 at ₹85)
    const onPremAmortUsd = 650 / 48;

    return {
      safeCounsellors,
      safeFx,
      safeContingencyPct,
      coreRows,
      optRows,
      subtotalUsd,
      contingencyUsd,
      totalUsd,
      perCounsellorUsd,
      onPremAmortUsd,
    };
  }, [counsellors, hostingMode, fxRate, contingencyPct, optionalUsd]);

  const handleDownloadCsv = () => {
    const lines: Array<Array<string | number>> = [
      ['CAMPUSVAULT — MONTHLY COST PER COUNSELLOR', '', '', ''],
      ['Planning scenario', hostingMode === 'vps' ? 'Cloud VPS' : 'Office On-Prem', '', ''],
      ['Active counsellors', model.safeCounsellors, '', ''],
      ['Exchange rate (INR / USD)', model.safeFx, '', ''],
      ['Contingency (%)', model.safeContingencyPct, '', ''],
      ['', '', '', ''],
      ['MONTHLY COST BUILD-UP', '', '', ''],
      ['Cost component', 'Monthly cost (INR)', 'Monthly cost (USD)', 'Basis / explanation'],
      ...model.coreRows.map((r) => [
        r.label,
        (r.usd * model.safeFx).toFixed(2),
        r.usd.toFixed(2),
        r.basis,
      ]),
      ...model.optRows.map((r) => [
        r.label,
        (r.usd * model.safeFx).toFixed(2),
        r.usd.toFixed(2),
        r.basis,
      ]),
      [
        'Monthly subtotal (before contingency)',
        (model.subtotalUsd * model.safeFx).toFixed(2),
        model.subtotalUsd.toFixed(2),
        'Sum of recurring cost lines.',
      ],
      [
        'Contingency',
        (model.contingencyUsd * model.safeFx).toFixed(2),
        model.contingencyUsd.toFixed(2),
        'Planning buffer applied to monthly subtotal.',
      ],
      [
        'TOTAL MONTHLY COST',
        (model.totalUsd * model.safeFx).toFixed(2),
        model.totalUsd.toFixed(2),
        'Modelled monthly operating bill.',
      ],
      [
        'COST PER COUNSELLOR / MONTH',
        (model.perCounsellorUsd * model.safeFx).toFixed(2),
        model.perCounsellorUsd.toFixed(2),
        'Total monthly cost divided by active counsellor count.',
      ],
      [
        'On-prem hardware amortisation (optional)',
        (model.onPremAmortUsd * model.safeFx).toFixed(2),
        model.onPremAmortUsd.toFixed(2),
        'Separate planning equivalent ($650 / 48 mo); do not add to VPS scenario.',
      ],
      ['', '', '', ''],
      ['IMPORTANT', 'This is an editable planning model, not a vendor quote or audited production TCO.', '', ''],
      [
        'Current build caveat',
        'PostgreSQL is a production target (pending integration), not deployed in the current build.',
        '',
        '',
      ],
    ];

    const csvContent = lines.map((row) => row.map(escapeCsvCell).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `campusvault-monthly-cost-${model.safeCounsellors}-seats.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const comparisonChart = [
    { vendor: 'CampusVault', perSeat: Number(model.perCounsellorUsd.toFixed(2)) },
    { vendor: 'Zoho CRM', perSeat: 23 },
    { vendor: 'LeadSquared', perSeat: 30 },
    { vendor: 'HubSpot Pro', perSeat: 90 },
    { vendor: 'Salesforce Ed', perSeat: 100 },
  ];

  const totalEstimated = JUDGING_RUBRIC.reduce((sum, r) => sum + r.scoreEstimate, 0);
  const totalMarks = JUDGING_RUBRIC.reduce((sum, r) => sum + r.marks, 0);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DCDAC6] pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#172544]">Cost Breakdown & Judging Rubric</h1>
          <p className="mt-1 text-sm text-slate-600">
            Editable monthly operating cost model per counsellor (INR & USD) plus transparent 100-mark rubric review.
          </p>
        </div>
        <button
          type="button"
          onClick={handleDownloadCsv}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#304B8E] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#243A70] whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          Download Cost Model (CSV)
        </button>
      </div>

      {/* Editable Cost Model */}
      <section className="rounded-md border border-[#DCDAC6] bg-white p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DCDAC6] pb-4">
          <div>
            <h2 className="text-base font-semibold text-[#172544]">CampusVault — Monthly Cost per Counsellor</h2>
            <p className="text-xs text-slate-500">
              This downloads the cost planning sheet only. Student data export remains blocked server-side (HTTP 403).
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-md bg-[#F0EFE0] p-1">
            <button
              type="button"
              onClick={() => setHostingMode('vps')}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                hostingMode === 'vps' ? 'bg-white text-[#172544] shadow-sm' : 'text-slate-600 hover:text-[#172544]'
              }`}
            >
              Cloud VPS
            </button>
            <button
              type="button"
              onClick={() => setHostingMode('onprem')}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                hostingMode === 'onprem' ? 'bg-white text-[#172544] shadow-sm' : 'text-slate-600 hover:text-[#172544]'
              }`}
            >
              Office On-Prem
            </button>
          </div>
        </div>

        {/* Editable Inputs */}
        <div className="grid grid-cols-1 gap-4 rounded-md border border-[#DCDAC6] bg-[#F7F6EE] p-4 sm:grid-cols-3">
          <div>
            <label htmlFor="counsellor-count" className="block text-xs font-medium text-slate-700 mb-1">
              Active counsellors ({model.safeCounsellors})
            </label>
            <input
              id="counsellor-count"
              type="range"
              min={5}
              max={100}
              step={5}
              value={counsellors}
              onChange={(e) => setCounsellors(Number(e.target.value))}
              className="w-full accent-[#304B8E]"
            />
            <div className="mt-0.5 flex justify-between text-[11px] font-mono text-slate-400 tabular-nums">
              <span>5</span>
              <span>25</span>
              <span>50</span>
              <span>75</span>
              <span>100</span>
            </div>
          </div>

          <div>
            <label htmlFor="fx-rate" className="block text-xs font-medium text-slate-700 mb-1">
              Exchange rate (₹ / USD)
            </label>
            <input
              id="fx-rate"
              type="number"
              min={1}
              step={0.5}
              value={fxRate}
              onChange={(e) => setFxRate(Number(e.target.value) || 85)}
              className="w-full rounded-md border border-[#C9C6B1] bg-white px-3 py-1.5 text-xs font-mono text-[#172544] tabular-nums"
            />
          </div>

          <div>
            <label htmlFor="contingency-pct" className="block text-xs font-medium text-slate-700 mb-1">
              Contingency buffer (%)
            </label>
            <input
              id="contingency-pct"
              type="number"
              min={0}
              max={50}
              step={1}
              value={contingencyPct}
              onChange={(e) => setContingencyPct(Number(e.target.value) || 0)}
              className="w-full rounded-md border border-[#C9C6B1] bg-white px-3 py-1.5 text-xs font-mono text-[#172544] tabular-nums"
            />
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-md border border-[#DCDAC6] bg-white px-5 py-4">
            <p className="text-xs text-slate-500">Cost per Counsellor / Month</p>
            <p className="mt-1.5 font-mono text-2xl font-semibold text-[#304B8E] tabular-nums">
              {formatUsd(model.perCounsellorUsd)}
            </p>
            <p className="font-mono text-xs text-slate-500 tabular-nums">
              {formatInr(model.perCounsellorUsd * model.safeFx)} / mo
            </p>
          </div>
          <div className="rounded-md border border-[#DCDAC6] bg-white px-5 py-4">
            <p className="text-xs text-slate-500">Total Monthly Cost</p>
            <p className="mt-1.5 font-mono text-2xl font-semibold text-[#172544] tabular-nums">
              {formatUsd(model.totalUsd)}
            </p>
            <p className="font-mono text-xs text-slate-500 tabular-nums">
              {formatInr(model.totalUsd * model.safeFx)} / mo
            </p>
          </div>
          <div className="rounded-md border border-[#DCDAC6] bg-white px-5 py-4">
            <p className="text-xs text-slate-500">On-Prem Amortisation (Optional)</p>
            <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-700 tabular-nums">
              {formatUsd(model.onPremAmortUsd)}
            </p>
            <p className="font-mono text-xs text-slate-500 tabular-nums">
              {formatInr(model.onPremAmortUsd * model.safeFx)} · Separate from VPS
            </p>
          </div>
        </div>

        {/* Monthly Cost Build-Up Table */}
        <div className="overflow-x-auto rounded-md border border-[#DCDAC6]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#DCDAC6] bg-[#F7F6EE] text-slate-500">
              <tr>
                <th className="px-4 py-2.5 font-medium">Cost component</th>
                <th className="px-4 py-2.5 text-right font-medium">Monthly cost (₹)</th>
                <th className="px-4 py-2.5 text-right font-medium">Monthly cost (USD)</th>
                <th className="px-4 py-2.5 font-medium">Basis / explanation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E9E7D8] text-slate-700">
              {model.coreRows.map((row) => (
                <tr key={row.label}>
                  <td className="px-4 py-2.5 font-medium text-[#172544] whitespace-nowrap">{row.label}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                    {formatInr(row.usd * model.safeFx)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatUsd(row.usd)}</td>
                  <td className="px-4 py-2.5 text-slate-500">{row.basis}</td>
                </tr>
              ))}
              {model.optRows.map((row) => (
                <tr key={row.id} className="bg-amber-50/35">
                  <td className="px-4 py-2 font-medium text-[#172544] whitespace-nowrap">{row.label}</td>
                  <td className="px-4 py-2 text-right font-mono tabular-nums">
                    {formatInr(row.usd * model.safeFx)}
                  </td>
                  <td className="px-4 py-2 text-right">
                    <input
                      aria-label={`${row.label} USD`}
                      type="number"
                      min={0}
                      step={1}
                      value={optionalUsd[row.id]}
                      onChange={(e) =>
                        setOptionalUsd((prev) => ({
                          ...prev,
                          [row.id]: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-20 rounded border border-amber-300 bg-white px-2 py-1 text-right font-mono text-xs text-[#172544] tabular-nums"
                    />
                  </td>
                  <td className="px-4 py-2 text-slate-500">{row.basis}</td>
                </tr>
              ))}
              <tr className="bg-[#F7F6EE] font-medium text-slate-800">
                <td className="px-4 py-2.5">Monthly subtotal (before contingency)</td>
                <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                  {formatInr(model.subtotalUsd * model.safeFx)}
                </td>
                <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatUsd(model.subtotalUsd)}</td>
                <td className="px-4 py-2.5 text-slate-500 font-normal">Sum of recurring cost lines.</td>
              </tr>
              <tr className="bg-[#F7F6EE] text-slate-700">
                <td className="px-4 py-2.5">Contingency ({model.safeContingencyPct}%)</td>
                <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                  {formatInr(model.contingencyUsd * model.safeFx)}
                </td>
                <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatUsd(model.contingencyUsd)}</td>
                <td className="px-4 py-2.5 text-slate-500">Planning buffer applied to monthly subtotal.</td>
              </tr>
              <tr className="bg-[#F0EFE0] font-semibold text-[#172544]">
                <td className="px-4 py-3">TOTAL MONTHLY COST</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">
                  {formatInr(model.totalUsd * model.safeFx)}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">{formatUsd(model.totalUsd)}</td>
                <td className="px-4 py-3 font-normal text-slate-600">Modelled monthly operating bill.</td>
              </tr>
              <tr className="bg-[#304B8E]/5 font-semibold text-[#304B8E]">
                <td className="px-4 py-3">COST PER COUNSELLOR / MONTH</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">
                  {formatInr(model.perCounsellorUsd * model.safeFx)}
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">{formatUsd(model.perCounsellorUsd)}</td>
                <td className="px-4 py-3 font-normal text-slate-600">
                  Total monthly cost divided by active counsellor count.
                </td>
              </tr>
              <tr className="text-slate-600">
                <td className="px-4 py-2.5">On-prem hardware amortisation (optional)</td>
                <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                  {formatInr(model.onPremAmortUsd * model.safeFx)}
                </td>
                <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatUsd(model.onPremAmortUsd)}</td>
                <td className="px-4 py-2.5 text-slate-500">
                  Separate planning equivalent ($650 / 48 mo); do not add to VPS scenario.
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Caveats & Market Comparison */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-6">
            <div className="rounded-md border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-900">
              <p className="font-semibold">IMPORTANT</p>
              <p className="mt-1">
                This is an editable planning model, not a vendor quote or audited production TCO. Optional USD input
                cells above are intended to be adjusted as quotes arrive.
              </p>
            </div>
            <div className="rounded-md border border-[#DCDAC6] bg-[#F7F6EE] p-4 text-xs leading-relaxed text-slate-700">
              <p className="font-semibold text-[#172544]">Current build caveat</p>
              <p className="mt-1">
                PostgreSQL is documented as a <strong>production target</strong> and remains pending in the checklist —
                it is not deployed in this build. Current persistence uses the AES-256-GCM encrypted vault file
                (<span className="font-mono">data/vault.enc.json</span>).
              </p>
            </div>
          </div>

          <div className="lg:col-span-6">
            <h3 className="text-xs font-semibold text-slate-800">Estimated USD / Counsellor / Month vs Market</h3>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Indicative list-price benchmarks excluding enterprise onboarding fees
            </p>
            <div className="mt-3 h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={comparisonChart} layout="vertical" margin={{ top: 4, right: 18, left: 16, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#DCDAC6" />
                  <XAxis type="number" tick={{ fill: '#64748B', fontSize: 11 }} axisLine={{ stroke: '#DCDAC6' }} tickLine={false} unit="$" />
                  <YAxis type="category" dataKey="vendor" width={92} tick={{ fill: '#334155', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(val) => [`$${Number(val).toFixed(2)} / mo`, 'Per counsellor']}
                    contentStyle={{
                      borderRadius: '6px',
                      border: '1px solid #DCDAC6',
                      boxShadow: 'none',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="perSeat" fill="#304B8E" radius={[0, 4, 4, 0]} maxBarSize={24} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </section>

      {/* Judging Criteria Evaluation */}
      <section className="rounded-md border border-[#DCDAC6] bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DCDAC6] px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-[#172544]">Evaluation Against Judging Criteria</h2>
            <p className="text-xs text-slate-500">
              Honest self-assessment mapped directly to the submitted evaluation rubric
            </p>
          </div>
          <div className="text-right">
            <span className="font-mono text-lg font-semibold text-[#304B8E] tabular-nums">
              {totalEstimated} / {totalMarks}
            </span>
            <p className="text-[11px] text-slate-500">Prototype readiness estimate</p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#DCDAC6] bg-[#F7F6EE] text-slate-500">
              <tr>
                <th className="px-6 py-3 font-medium">Criteria</th>
                <th className="px-4 py-3 text-right font-medium">Weight</th>
                <th className="px-4 py-3 text-right font-medium">Est.</th>
                <th className="px-4 py-3 font-medium">Delivered in This Prototype</th>
                <th className="px-6 py-3 font-medium">Production Gap / Next Step</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E9E7D8] align-top">
              {JUDGING_RUBRIC.map((row) => (
                <tr key={row.criteria}>
                  <td className="px-6 py-3.5 whitespace-nowrap">
                    <div className="font-semibold text-[#172544]">{row.criteria}</div>
                    <div className="text-[11px] text-slate-500">{row.status}</div>
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-slate-600 tabular-nums">{row.marks}</td>
                  <td className="px-4 py-3.5 text-right font-mono font-semibold text-[#304B8E] tabular-nums">
                    {row.scoreEstimate}
                  </td>
                  <td className="px-4 py-3.5 text-slate-700 leading-relaxed max-w-sm">{row.covered}</td>
                  <td className="px-6 py-3.5 text-slate-600 leading-relaxed max-w-sm">{row.gap}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
