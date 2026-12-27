# CampusVault EduCRM — Submission Packet Guide

Everything requested for submission is bundled in this repository and inside `/submission/`.

## 1. Deliverables Checklist

| Required Deliverable | Ready File / Location |
| :--- | :--- |
| **Working Software** | Run `npm install && npm run dev` (or open the live URL below) |
| **GitHub Repository** | Push directly using the **GitHub** button in AI Studio (clean `.gitignore` excludes `data/`, `node_modules/`, `.env`) |
| **Architecture Diagram** | `/submission/ARCHITECTURE_DIAGRAM.svg` (plus interactive **Architecture** tab in the app) |
| **Sample (Fake) Student Data** | `/submission/SAMPLE_STUDENTS.json` and `/submission/SAMPLE_STUDENTS.csv` (18 synthetic records) |
| **One-Page Security Explanation** | `/submission/SECURITY_EXPLANATION.md` (plus printable **Security Brief** tab in the app) |
| **Monthly Cost Per Counsellor** | `/submission/MONTHLY_COST_MODEL.csv` — **₹516.80 / $6.08 per counsellor/month** (25 seats, Cloud VPS, ₹12,920 / $152.00 total) |
| **9-Slide Presentation (PPT)** | `/submission/CampusVault_EduCRM_Deck.pptx` (standalone PowerPoint file) |
| **README Notes** | `/README.md` (setup, env vars, 58-item checklist summary, production caveats) |

## 2. Live Links
- **Shared Preview URL:** https://ais-pre-mn4wanxz7u35utvkw4ty2l-886180314932.asia-northeast1.run.app
- **Development URL:** https://ais-dev-mn4wanxz7u35utvkw4ty2l-886180314932.asia-northeast1.run.app

## 3. Quick Presentation Flow (2 Minutes)
1. **Dashboard** — Role-scoped KPIs, funnel chart, and channel mix. Use the sidebar **Presenting as** switcher to show Manager vs. Team Leader vs. Counsellor views.
2. **Leads & Unified Inbox** — Open any student profile to see all communication channels inside one timeline, masked PII, and logged Manager-only reveal.
3. **Security Console & Audit Log** — Demonstrate employee password provisioning (all 5 staff), registered office devices (`CV-DESK-NW-04`, `CV-DESK-NW-01`, `CV-DESK-NW-05`, `CV-DESK-SW-02`, `CV-EXEC-MBA-01`), encrypted backups, and SHA-256 hash-chain verification.
4. **Architecture, Security Brief, Cost & Rubric, and 58-Item Checklist** — Show honest evaluation readiness (**24 Done · 13 Partial · 21 Not Done**).

## 4. Honest Build Notes
- **PostgreSQL is planned, not deployed** in this build; persistence currently uses AES-256-GCM encrypted file storage (`data/vault.enc.json`).
- **Demo switching is enabled** (`ALLOW_DEMO_SWITCH="true"`) for smooth presentations; set it to `"false"` for production so every user must sign in with password + registered device.
- **External vendors** (WhatsApp Cloud API, SMTP/IMAP, SMS DLT, VoIP SIP) operate honestly in queued mode until vendor credentials are added to `.env`.
