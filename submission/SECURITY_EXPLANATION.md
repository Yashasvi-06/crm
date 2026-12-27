# CampusVault EduCRM — One-Page Security Explanation

**Purpose:** Keep student enquiries, contact details, documents, and counselling conversations **inside the office** with zero unauthorised access, copying, or bulk exporting.

> **Evaluation Honesty Note:** All student records in this repository are **100% synthetic**. Current persistence uses an **AES-256-GCM encrypted file vault (`data/vault.enc.json`)** for local/demo reliability. **PostgreSQL 16 (`pgcrypto`) is planned for production rollout and is not yet deployed.**

---

## 1. Office Network & Device Containment
- **Office IP Perimeter:** Configurable allowlist (`OFFICE_ALLOWED_IPS`) blocks requests outside approved office LAN/VPN IP prefixes when strict enforcement is turned on in the **Security Console**.
- **Registered Office Devices:** Employee password login checks an explicit device fingerprint allowlist (`CV-DESK-NW-04`, `CV-DESK-NW-01`, `CV-DESK-NW-05`, `CV-DESK-SW-02`, `CV-EXEC-MBA-01`). Managers can register or revoke devices instantly.
- **Data-Leak Deterrents:** Default-masked phone numbers and emails across all list APIs, Manager-only logged PII reveal, blocked bulk student CSV exports (`HTTP 403`), copy/selection deterrents on sensitive views, and RAM-only session tokens (never stored in `localStorage`).

## 2. Authentication, Sessions & Role-Based Access (RBAC)
- **Sign-In for All Staff:** Counsellors, Team Leaders, and Managers authenticate with email, salted **`scrypt`** password hash, and registered device fingerprint. Passwords are provisioned/reset inside **Security Console → Employee Sign-In Accounts**.
- **Account Lockout:** 5 consecutive failed logins trigger an automatic **15-minute lockout** (cleared automatically when a Manager resets the password).
- **Session Control:** Server-side session registry (`jti`) with HMAC-signed Bearer tokens, **8-hour expiry**, clean logout invalidation, and instant Manager revocation.
- **Demo Mode Gate:** During presentations, `ALLOW_DEMO_SWITCH="true"` enables the quick role switcher. Setting `ALLOW_DEMO_SWITCH="false"` disables sandbox switching completely for production.
- **Three Enforced Role Scopes (Server-Side):**
  - **Counsellor:** Views and updates only their assigned students. Blocked (`403`) from other counsellors' records, Audit Log, Security Console, and PII export.
  - **Team Leader:** Monitors pod-wide queues, runs smart routing & overdue escalations, and reassigns enquiries. Blocked (`403`) from Security Console and bulk export.
  - **Manager (Director):** Full visibility across all campuses, PII reveal with audit reason, device & session revocation, encrypted backups, staff password resets, and hash-chain verification.

## 3. Encryption, Backups & Tamper-Evident Audit Trail
- **Encryption at Rest:** Application state is encrypted using **AES-256-GCM** (`data/vault.enc.json`, gitignored) using a key derived from `DATA_ENCRYPTION_KEY`.
- **Encrypted Backups:** One-click timestamped snapshots inside `data/backups/` with **SHA-256 checksum** and live decryption verification.
- **Tamper-Evident Audit Log:** Every login, role switch, PII reveal, blocked export, stage move, message send, and admin action is appended to a **SHA-256 hash-chained log** verified via `GET /api/audit/verify`.

## 4. Production Go-Live Hardening (Before Real Student Data)
1. Migrate `data/vault.enc.json` to managed **PostgreSQL 16** with `pgcrypto` and automated off-site encrypted snapshots.
2. Set strong `SESSION_SECRET`, `DATA_ENCRYPTION_KEY`, `WEBHOOK_SECRET`, and `OFFICE_ALLOWED_IPS`, and set `ALLOW_DEMO_SWITCH="false"`.
3. Enforce office **WireGuard VPN / VLAN isolation**, institutional **SSO/SAML 2.0 + MFA**, and USB-locked managed desktops.
4. Connect live vendor credentials (WhatsApp Cloud API, SMTP/IMAP, SMS DLT gateway, VoIP SIP) so queued messages deliver externally.
