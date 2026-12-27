import { Printer } from 'lucide-react';

export function SecurityBriefView() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DCDAC6] pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#172544]">One-Page Security Explanation</h1>
          <p className="mt-1 text-sm text-slate-600">
            Executive summary of how CampusVault keeps student data inside the office and prevents unauthorized access,
            copying, or exporting.
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#C9C6B1] bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-[#F7F6EE] whitespace-nowrap shrink-0 print:hidden"
        >
          <Printer className="h-3.5 w-3.5" />
          Print one-pager
        </button>
      </div>

      {/* Single-page institutional document */}
      <article className="space-y-6 rounded-md border border-[#DCDAC6] bg-white p-6 sm:p-8">
        <header className="border-b border-[#DCDAC6] pb-5">
          <p className="font-mono text-xs text-[#304B8E]">CampusVault EduCRM · Security Brief</p>
          <h2 className="mt-1 text-xl font-semibold text-[#172544]">
            Keeping Student Records Strictly Inside the Office Perimeter
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            In education admissions, the largest data-leak risk is not a movie-style hacker — it is staff exporting CSV
            sheets, screenshotting phone lists, or saving student numbers onto personal WhatsApp devices. CampusVault
            reduces this risk through five layered controls that operate from the office network down to each API call.
          </p>
        </header>

        <section className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <h3 className="text-sm font-semibold text-[#172544]">1. No Unauthorised Access (Server-Side RBAC)</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Every API route verifies a signed session token (8-hour expiry, held strictly in browser memory rather than
              localStorage). Counsellors can read only their own assigned students; Team Leaders see only their pod plus
              the unassigned queue; Managers hold cross-team visibility. Cross-account record requests return HTTP 403
              and log immediately to the audit trail. Production replaces the demo switcher with Office SSO / SAML 2.0 +
              MFA behind a WireGuard VPN and IP allowlist.
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-[#172544]">2. Zero Raw Exports (Anti-Exfiltration)</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              There is no download-CSV, Excel dump, or bulk JSON export endpoint for counsellors or team leaders. Even
              the Manager directory list masks contact numbers by default so bulk scraping through browser dev tools is
              prevented. Direct calls to the export route return HTTP 403 and create a high-severity audit alert with
              actor ID, role, and IP address.
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-[#172544]">3. Masked Relay Communication</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Phone numbers, email addresses, and guardian contacts are masked on the server before JSON leaves the
              backend (for example, <span className="font-mono">+91 ••••• •4812</span>). Counsellors click “Call via
              Relay”, “WhatsApp Reply”, or “Send Email” to communicate through office-owned gateways — students receive
              messages from the official institute identity while staff never touch the raw number on personal phones.
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-[#172544]">4. Copying, Printing & Watermark Deterrents</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Protected student cards disable text selection and right-click copy gestures, hide sensitive content via a
              print stylesheet, apply a subtle employee-ID/IP/timestamp session watermark, and report copy/print attempts
              to the server audit log.
            </p>
          </div>
        </section>

        <section className="rounded-md border border-[#DCDAC6] bg-[#F7F6EE] p-4">
          <h3 className="text-xs font-semibold text-[#172544]">
            5. Honest Engineering Boundary: What Software Alone Cannot Stop
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            No web browser can physically stop someone from taking a photo of a monitor with a personal phone. That is
            why CampusVault treats browser deterrents as a <strong>visibility layer</strong>, not the primary security
            wall. Real protection comes from combining CampusVault with: (a) managed office desktops with USB and
            personal-cloud blocking, (b) server-side PII masking + masked VoIP/WhatsApp relays, (c) on-premise or
            India-region encrypted PostgreSQL behind a WireGuard VPN, and (d) periodic Manager review of the immutable
            audit log.
          </p>
        </section>

        <section className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#DCDAC6] text-slate-500">
              <tr>
                <th className="py-2 pr-4 font-medium">Threat Scenario</th>
                <th className="py-2 px-4 font-medium">CampusVault Control</th>
                <th className="py-2 pl-4 font-medium">Enforcement Layer</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E9E7D8] text-slate-700">
              <tr>
                <td className="py-2.5 pr-4">Counsellor leaving with lead spreadsheet</td>
                <td className="py-2.5 px-4">Bulk export disabled (403) + masked list APIs</td>
                <td className="py-2.5 pl-4 font-mono text-[11px] text-slate-500">Backend API</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4">Staff messaging students from personal WhatsApp</td>
                <td className="py-2.5 px-4">Masked WhatsApp Business & VoIP SIP relay</td>
                <td className="py-2.5 pl-4 font-mono text-[11px] text-slate-500">Relay Hub</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4">Counsellor opening another team’s student URL</td>
                <td className="py-2.5 px-4">Row-level ownership check returns HTTP 403 + alert</td>
                <td className="py-2.5 pl-4 font-mono text-[11px] text-slate-500">Backend RBAC</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4">Remote login from home or public Wi-Fi</td>
                <td className="py-2.5 px-4">Office LAN / WireGuard VPN + IP allowlist + MFA</td>
                <td className="py-2.5 pl-4 font-mono text-[11px] text-slate-500">Network Perimeter</td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4">Manager misusing full contact access</td>
                <td className="py-2.5 px-4">Every unmasked PII reveal is append-only audit logged</td>
                <td className="py-2.5 pl-4 font-mono text-[11px] text-slate-500">Audit Log</td>
              </tr>
            </tbody>
          </table>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DCDAC6] pt-4 text-[11px] text-slate-500">
          <span>Aligned with India DPDP Act 2023 · FERPA principles · ISO 27001 access-control & logging practices</span>
          <span className="font-mono">Document Type: One-Page Security Brief</span>
        </footer>
      </article>
    </div>
  );
}
