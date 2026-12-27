import { useState } from 'react';

interface ArchNode {
  id: string;
  title: string;
  layer: string;
  summary: string;
  controls: string[];
  costNote: string;
}

const ARCH_NODES: ArchNode[] = [
  {
    id: 'office',
    title: 'Office Workstations (LAN / WireGuard VPN)',
    layer: 'Layer 1 · Physical & Network Boundary',
    summary:
      'Staff access CampusVault only from managed office computers or an authenticated WireGuard VPN tunnel. Public internet access to the CRM database or admin endpoints is disabled.',
    controls: [
      'IP allowlist enforced at reverse proxy (Caddy / Nginx)',
      'Managed Chrome kiosk policies disable extensions & USB file downloads',
      'Optional VDI / remote browser isolation for contract counsellors',
      'Short 8-hour signed Bearer sessions kept strictly in RAM (never localStorage)',
    ],
    costNote: 'WireGuard VPN is open source ($0 license).',
  },
  {
    id: 'gateway',
    title: 'Auth, RBAC & Anti-Export API Gateway',
    layer: 'Layer 2 · Server-Side Enforcement',
    summary:
      'Node.js + Express API validates every session token, enforces strict role boundaries (Counsellor vs Team Leader vs Manager), masks phone/email before JSON leaves the server, and blocks bulk CSV/JSON downloads.',
    controls: [
      'Server-side row scoping: counsellors cannot fetch another counsellor’s student ID (HTTP 403)',
      'Default-masked PII on every list response across all roles',
      'Manager-only PII reveal writes an immutable audit log record',
      'POST /api/export/students returns 403 Forbidden and alerts the audit trail',
    ],
    costNote: 'Runs cleanly on a single 2 vCPU / 4 GB VPS or office mini-server (~$18–$28/mo total).',
  },
  {
    id: 'channels',
    title: 'Omnichannel Relay Hub',
    layer: 'Layer 3 · Communication Integration',
    summary:
      'All external channels connect server-to-server using masked relays so counsellors call, message, and email students without ever seeing or copying raw contact numbers onto personal phones.',
    controls: [
      'WhatsApp Business Cloud API webhook -> single student timeline',
      'Masked VoIP / SIP Click-to-Call (Exotel / Plivo / Asterisk) hides raw number',
      'Transactional SMTP/IMAP & SMS gateway bound to office domain',
      'Website enquiry form & front-desk walk-in intake auto-routed round-robin',
    ],
    costNote: 'Pay-as-you-go carrier usage (~$1.50–$2.50 / counsellor / month at typical enquiry volume).',
  },
  {
    id: 'storage',
    title: 'Encrypted Office Database & Backups',
    layer: 'Layer 4 · Data At Rest',
    summary:
      'Production deploys PostgreSQL 16 (with pgcrypto column encryption on phone/email/guardian fields) on an office server or India-region private VPS, paired with encrypted nightly off-site backups.',
    controls: [
      'AES-256 full-disk encryption + TLS 1.3 database transport',
      'Separate encrypted backups retained 30 days with restore drills',
      'Append-only audit_logs table with DB role revoked from UPDATE/DELETE',
      'Zero third-party analytics trackers or ad pixels loaded inside the app',
    ],
    costNote: 'PostgreSQL is open source ($0 license); encrypted object backups cost ~$2–$4/mo total.',
  },
  {
    id: 'audit',
    title: 'Immutable Audit Log & Alerting',
    layer: 'Layer 5 · Monitoring & Compliance',
    summary:
      'Every sign-in, stage update, document check, lead reassignment, blocked export, copy/print deterrent event, and Manager PII reveal is recorded with actor ID, IP address, and timestamp.',
    controls: [
      'Manager-only audit log dashboard with severity filters',
      'Instant webhook alert (Slack/Email) on repeated blocked export attempts',
      'Supports India DPDP Act 2023, FERPA, and ISO 27001 access-log evidence',
    ],
    costNote: 'Included in core stack ($0 extra SaaS SIEM required for small/mid teams).',
  },
];

export function ArchitectureView() {
  const [selectedId, setSelectedId] = useState<string>('gateway');
  const selected = ARCH_NODES.find((n) => n.id === selectedId) || ARCH_NODES[1];

  return (
    <div className="space-y-6">
      <div className="border-b border-[#DCDAC6] pb-4">
        <h1 className="text-2xl font-semibold tracking-tight text-[#172544]">System Architecture Diagram</h1>
        <p className="mt-1 text-sm text-slate-600">
          Office-contained deployment model designed for maximum data security and minimal cost per counsellor. Click any
          component below to inspect controls and cost notes.
        </p>
      </div>

      {/* Custom Interactive SVG Architecture Diagram */}
      <div className="overflow-x-auto rounded-md border border-[#DCDAC6] bg-white p-5">
        <svg
          viewBox="0 0 980 420"
          className="h-auto w-full min-w-[760px]"
          role="img"
          aria-label="CampusVault EduCRM Office-Contained Architecture Diagram"
        >
          <defs>
            <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#64748B" />
            </marker>
          </defs>

          {/* Outer Office Security Perimeter */}
          <rect
            x="16"
            y="16"
            width="670"
            height="388"
            rx="10"
            fill="#F0EFE0"
            stroke="#304B8E"
            strokeWidth="1.5"
            strokeDasharray="6 4"
          />
          <text x="34" y="42" fill="#304B8E" fontSize="12" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">
            PRIVATE OFFICE PERIMETER (LAN / WIREGUARD VPN · ZERO PUBLIC DB ACCESS)
          </text>

          {/* External Channels Zone */}
          <rect
            x="714"
            y="16"
            width="250"
            height="388"
            rx="10"
            fill="#E5F6FA"
            stroke="#4688BD"
            strokeWidth="1.2"
          />
          <text x="732" y="42" fill="#304B8E" fontSize="11" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">
            EXTERNAL CHANNELS (MASKED)
          </text>

          {/* Node 1: Office Workstations */}
          <g
            className="cursor-pointer"
            onClick={() => setSelectedId('office')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && setSelectedId('office')}
          >
            <rect
              x="44"
              y="76"
              width="210"
              height="122"
              rx="8"
              fill={selectedId === 'office' ? '#304B8E' : '#FFFFFF'}
              stroke={selectedId === 'office' ? '#304B8E' : '#CBD5E1'}
              strokeWidth="1.5"
            />
            <text
              x="60"
              y="102"
              fill={selectedId === 'office' ? '#CBD5E1' : '#64748B'}
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
            >
              LAYER 1 · ENDPOINTS
            </text>
            <text
              x="60"
              y="124"
              fill={selectedId === 'office' ? '#FFFFFF' : '#0F172A'}
              fontSize="13.5"
              fontWeight="700"
              fontFamily="Plus Jakarta Sans, sans-serif"
            >
              Office Browsers & VPN
            </text>
            <text x="60" y="148" fill={selectedId === 'office' ? '#DCDAC6' : '#475569'} fontSize="11" fontFamily="DM Sans, sans-serif">
              Counsellor · Team Lead · Manager
            </text>
            <text x="60" y="166" fill={selectedId === 'office' ? '#DCDAC6' : '#475569'} fontSize="11" fontFamily="DM Sans, sans-serif">
              Watermarked views · Copy/print block
            </text>
            <text x="60" y="184" fill={selectedId === 'office' ? '#CBD5E1' : '#64748B'} fontSize="10.5" fontFamily="JetBrains Mono, monospace">
              RAM Bearer token · Zero localStorage
            </text>
          </g>

          {/* Node 2: API Gateway & RBAC */}
          <g
            className="cursor-pointer"
            onClick={() => setSelectedId('gateway')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && setSelectedId('gateway')}
          >
            <rect
              x="298"
              y="76"
              width="354"
              height="122"
              rx="8"
              fill={selectedId === 'gateway' ? '#304B8E' : '#FFFFFF'}
              stroke={selectedId === 'gateway' ? '#304B8E' : '#CBD5E1'}
              strokeWidth="1.5"
            />
            <text
              x="316"
              y="102"
              fill={selectedId === 'gateway' ? '#CBD5E1' : '#64748B'}
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
            >
              LAYER 2 · NODE.JS + EXPRESS API
            </text>
            <text
              x="316"
              y="124"
              fill={selectedId === 'gateway' ? '#FFFFFF' : '#0F172A'}
              fontSize="13.5"
              fontWeight="700"
              fontFamily="Plus Jakarta Sans, sans-serif"
            >
              Auth, RBAC & Masked PII Gateway
            </text>
            <text x="316" y="148" fill={selectedId === 'gateway' ? '#DCDAC6' : '#475569'} fontSize="11" fontFamily="DM Sans, sans-serif">
              Row-level ownership checks · Anti-export policy (403)
            </text>
            <text x="316" y="166" fill={selectedId === 'gateway' ? '#DCDAC6' : '#475569'} fontSize="11" fontFamily="DM Sans, sans-serif">
              Masks phone/email server-side before response
            </text>
            <text x="316" y="184" fill={selectedId === 'gateway' ? '#CBD5E1' : '#64748B'} fontSize="10.5" fontFamily="JetBrains Mono, monospace">
              HMAC/SSO · IP allowlist · TLS 1.3
            </text>
          </g>

          {/* Node 4: Encrypted Database */}
          <g
            className="cursor-pointer"
            onClick={() => setSelectedId('storage')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && setSelectedId('storage')}
          >
            <rect
              x="44"
              y="252"
              width="300"
              height="120"
              rx="8"
              fill={selectedId === 'storage' ? '#304B8E' : '#FFFFFF'}
              stroke={selectedId === 'storage' ? '#304B8E' : '#CBD5E1'}
              strokeWidth="1.5"
            />
            <text
              x="60"
              y="278"
              fill={selectedId === 'storage' ? '#CBD5E1' : '#64748B'}
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
            >
              LAYER 4 · STORAGE (ON-PREM / INDIA VPS)
            </text>
            <text
              x="60"
              y="300"
              fill={selectedId === 'storage' ? '#FFFFFF' : '#0F172A'}
              fontSize="13.5"
              fontWeight="700"
              fontFamily="Plus Jakarta Sans, sans-serif"
            >
              Encrypted Vault (Target: PostgreSQL)
            </text>
            <text x="60" y="324" fill={selectedId === 'storage' ? '#DCDAC6' : '#475569'} fontSize="11" fontFamily="DM Sans, sans-serif">
              AES-256 disk + pgcrypto PII columns
            </text>
            <text x="60" y="342" fill={selectedId === 'storage' ? '#DCDAC6' : '#475569'} fontSize="11" fontFamily="DM Sans, sans-serif">
              Nightly encrypted off-site snapshots (30 days)
            </text>
          </g>

          {/* Node 5: Immutable Audit Log */}
          <g
            className="cursor-pointer"
            onClick={() => setSelectedId('audit')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && setSelectedId('audit')}
          >
            <rect
              x="376"
              y="252"
              width="276"
              height="120"
              rx="8"
              fill={selectedId === 'audit' ? '#304B8E' : '#FFFFFF'}
              stroke={selectedId === 'audit' ? '#304B8E' : '#CBD5E1'}
              strokeWidth="1.5"
            />
            <text
              x="394"
              y="278"
              fill={selectedId === 'audit' ? '#CBD5E1' : '#64748B'}
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
            >
              LAYER 5 · COMPLIANCE
            </text>
            <text
              x="394"
              y="300"
              fill={selectedId === 'audit' ? '#FFFFFF' : '#0F172A'}
              fontSize="13.5"
              fontWeight="700"
              fontFamily="Plus Jakarta Sans, sans-serif"
            >
              Immutable Audit Log
            </text>
            <text x="394" y="324" fill={selectedId === 'audit' ? '#DCDAC6' : '#475569'} fontSize="11" fontFamily="DM Sans, sans-serif">
              Append-only exports, reveals & copy blocks
            </text>
            <text x="394" y="342" fill={selectedId === 'audit' ? '#DCDAC6' : '#475569'} fontSize="11" fontFamily="DM Sans, sans-serif">
              Manager review + DPDP/FERPA evidence
            </text>
          </g>

          {/* Node 3: External Omnichannel Relays */}
          <g
            className="cursor-pointer"
            onClick={() => setSelectedId('channels')}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && setSelectedId('channels')}
          >
            <rect
              x="732"
              y="76"
              width="214"
              height="296"
              rx="8"
              fill={selectedId === 'channels' ? '#304B8E' : '#F7F6EE'}
              stroke={selectedId === 'channels' ? '#304B8E' : '#CBD5E1'}
              strokeWidth="1.5"
            />
            <text
              x="748"
              y="102"
              fill={selectedId === 'channels' ? '#CBD5E1' : '#64748B'}
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
            >
              LAYER 3 · RELAY HUB
            </text>
            <text
              x="748"
              y="124"
              fill={selectedId === 'channels' ? '#FFFFFF' : '#0F172A'}
              fontSize="13"
              fontWeight="700"
              fontFamily="Plus Jakarta Sans, sans-serif"
            >
              Omnichannel Relays
            </text>

            {[
              { label: 'WhatsApp Business API', y: 162 },
              { label: 'VoIP / SIP Click-to-Call', y: 202 },
              { label: 'SMTP / IMAP Email', y: 242 },
              { label: 'SMS Gateway (DLT)', y: 282 },
              { label: 'Website Enquiry Webhook', y: 322 },
            ].map((ch) => (
              <g key={ch.label}>
                <rect
                  x="748"
                  y={ch.y - 18}
                  width="182"
                  height="30"
                  rx="5"
                  fill={selectedId === 'channels' ? 'rgba(255,255,255,0.14)' : '#FFFFFF'}
                  stroke={selectedId === 'channels' ? 'rgba(255,255,255,0.28)' : '#DCDAC6'}
                />
                <text
                  x="760"
                  y={ch.y + 1}
                  fill={selectedId === 'channels' ? '#FFFFFF' : '#334155'}
                  fontSize="11"
                  fontWeight="500"
                  fontFamily="DM Sans, sans-serif"
                >
                  {ch.label}
                </text>
              </g>
            ))}
          </g>

          {/* Connecting Arrows */}
          <line x1="254" y1="137" x2="294" y2="137" stroke="#64748B" strokeWidth="1.5" markerEnd="url(#arrow)" markerStart="url(#arrow)" />
          <line x1="652" y1="137" x2="728" y2="137" stroke="#64748B" strokeWidth="1.5" markerEnd="url(#arrow)" markerStart="url(#arrow)" />
          <line x1="396" y1="198" x2="240" y2="248" stroke="#64748B" strokeWidth="1.5" markerEnd="url(#arrow)" />
          <line x1="514" y1="198" x2="514" y2="248" stroke="#64748B" strokeWidth="1.5" markerEnd="url(#arrow)" />

          {/* Arrow captions */}
          <text x="274" y="128" textAnchor="middle" fill="#64748B" fontSize="9.5" fontFamily="JetBrains Mono, monospace">HTTPS</text>
          <text x="690" y="128" textAnchor="middle" fill="#64748B" fontSize="9.5" fontFamily="JetBrains Mono, monospace">Relay</text>
        </svg>
      </div>

      {/* Selected Node Detail */}
      <section className="rounded-md border border-[#DCDAC6] bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#DCDAC6] pb-4">
          <div>
            <p className="font-mono text-xs text-[#304B8E]">{selected.layer}</p>
            <h2 className="mt-1 text-lg font-semibold text-[#172544]">{selected.title}</h2>
          </div>
          <span className="text-xs font-mono text-slate-500">{selected.costNote}</span>
        </div>

        <p className="mt-4 max-w-3xl text-sm leading-relaxed text-slate-600">{selected.summary}</p>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {selected.controls.map((control) => (
            <div key={control} className="rounded-md border border-[#DCDAC6] bg-[#F7F6EE] px-4 py-3 text-xs text-slate-700">
              {control}
            </div>
          ))}
        </div>
      </section>

      {/* Data Flow Summary */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-md border border-[#DCDAC6] bg-white p-4">
          <h3 className="text-sm font-semibold text-[#172544]">01. Inbound Capture</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Enquiries from WhatsApp, web forms, SMS, calls, email, and front-desk walk-ins hit the office API gateway
            and are stored inside one unified student profile.
          </p>
        </div>
        <div className="rounded-md border border-[#DCDAC6] bg-white p-4">
          <h3 className="text-sm font-semibold text-[#172544]">02. Masked Counselling</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Counsellors view only their assigned students with phone and email masked. Calls and WhatsApp replies route
            through server relays so raw contacts stay off personal devices.
          </p>
        </div>
        <div className="rounded-md border border-[#DCDAC6] bg-white p-4">
          <h3 className="text-sm font-semibold text-[#172544]">03. Audited Oversight</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Team Leaders balance workload inside their pod, while Managers track full-funnel conversion and review every
            blocked export, reveal, or suspicious action.
          </p>
        </div>
      </section>
    </div>
  );
}
