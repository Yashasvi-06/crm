# CampusVault EduCRM

**Office-contained education admissions CRM** built with server-side RBAC, encrypted persistent storage, tamper-evident hash-chained audit logs, employee authentication with device registration & lockout, unified HMAC webhook gateway, and a full interactive 58-item improvement checklist.

> **Ready-to-Submit Files:** See [`/submission/`](./submission/SUBMISSION_GUIDE.md) for standalone deliverables: `ARCHITECTURE_DIAGRAM.svg`, `SECURITY_EXPLANATION.md`, `MONTHLY_COST_MODEL.csv`, `SAMPLE_STUDENTS.json`, and `SAMPLE_STUDENTS.csv`.

---

## 1. Key Capabilities (Updated After P0/P1 Hardening)

- **Office Security & Auth (P0):**
  - Salted `scrypt` employee password authentication for **all staff** (Counsellors, Team Leaders, Managers) via `/api/auth/setup-password`, `/api/admin/staff/:id/set-password`, & `/api/auth/login` with 5-attempt / 15-minute lockout.
  - Registered device fingerprint allowlist for all 5 staff accounts, managed from the **Security Console** (register/revoke devices).
  - Server-side session registry (`jti`) with 8-hour expiry, clean logout revocation, and instant Manager revocation.
  - Configurable strict office-network IP enforcement (`OFFICE_ALLOWED_IPS`) and gated demo role switcher (`ALLOW_DEMO_SWITCH=false` disables preview switching in production).
  - AES-256-GCM encrypted persistence (`data/vault.enc.json`, gitignored) with `schemaVersion: 2`.
  - Encrypted timestamped backups (`data/backups/`) with SHA-256 integrity & decryption verification.
  - Tamper-evident **SHA-256 hash-chained audit log** with live integrity verification (`GET /api/audit/verify`).
  - Default-masked PII across all list APIs, Manager-only logged reveal, blocked bulk CSV export (`HTTP 403`), copy/print deterrents, and RAM-only session tokens.
- **Omnichannel Gateway & Real-Time Sync (P0):**
  - Single gateway (`server/gateway.ts`) tracking adapter readiness for WhatsApp, Email, SMS, VoIP, Web Chat, Web Forms, and Walk-In intake.
  - Honest adapter mode: when vendor env vars are unset, outbound messages are queued transparently rather than faking delivery.
  - HMAC-SHA256-verified inbound webhook endpoint (`POST /api/webhooks/inbound/:channel`) with automatic lead creation, duplicate merging (by normalized phone or email), workload-aware smart routing, and real-time Server-Sent Events (`/api/events`).
  - Persistent outbound delivery/retry queue (up to 3 attempts with manual retry trigger).
- **Lead & Admission Tracking (P1):**
  - Transparent rule-based lead scoring (`0–100`), duplicate detection, smart counsellor routing (active quota ratio + overdue penalty), and overdue SLA escalation sweeps (`POST /api/leads/run-escalations`).
  - 6-stage Kanban pipeline, document verification checklist, and unified student profile timeline.
- **Built-In Review Tabs:**
  - **58-Item Checklist** — exact status of every limitation (`Done` / `Partial` / `Not Done`).
  - **Architecture** — interactive custom SVG architecture diagram.
  - **Security Brief** — printable one-page executive security explanation.
  - **Cost & Rubric** — interactive monthly cost-per-counsellor calculator & 100-mark rubric review.

---

## 2. 58-Item Improvement Checklist Summary

| Status | Count | Items |
| :--- | :---: | :--- |
| **Done (verified in code)** | **24** | #1, 3–10, 18, 19, 21–23, 25, 30–35, 42, 55, 56 |
| **Partial (needs env config / QA / automation)** | **13** | #2, 15, 20, 26, 29, 36, 37, 43, 45, 49, 50, 54, 57 |
| **Not Done (requires live external vendors / infra / video)** | **21** | #11–14, 16, 17, 24, 27, 28, 38–41, 44, 46–48, 51–53, 58 |
| **Total** | **58** | View full evidence per item inside the **58-Item Checklist** tab |

---

## 3. Running Locally

```bash
npm install
npm run dev      # Express API + Vite SPA on http://localhost:3000
npm run lint     # Type-check TypeScript
npm run build    # Production frontend bundle
npm start        # Serve production app via tsx server.ts
```

### Environment Variables (`.env`, see `.env.example`)
- `SESSION_SECRET` — Secret (16+ chars) for HMAC-signed Bearer tokens.
- `DATA_ENCRYPTION_KEY` — Secret (16+ chars) to derive the AES-256-GCM encryption key for persistent vault & backups.
- `WEBHOOK_SECRET` — HMAC-SHA256 secret for inbound `/api/webhooks/inbound/:channel`.
- `OFFICE_ALLOWED_IPS` — Comma-separated IP prefixes allowed when strict office enforcement is turned on.
- `ALLOW_DEMO_SWITCH` — Set to `false` in production to disable one-click demo evaluation switching.
- Optional live channel credentials: `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `SMS_GATEWAY_URL`, `SMS_API_KEY`, `VOIP_SIP_ENDPOINT`, `VOIP_API_KEY`.

> **Production Readiness Reminder:** Never commit `data/` or `.env`. Before storing real student data, migrate `data/vault.enc.json` to **PostgreSQL 16** with `pgcrypto`, set `ALLOW_DEMO_SWITCH=false`, set strong `SESSION_SECRET` / `DATA_ENCRYPTION_KEY` / `WEBHOOK_SECRET`, connect live vendor relay credentials, and deploy inside an office LAN or WireGuard VPN.
