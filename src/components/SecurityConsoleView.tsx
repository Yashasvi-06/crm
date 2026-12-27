import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, KeyRound, Lock, RefreshCw, ShieldAlert } from 'lucide-react';
import { api, type ApiMeta } from '../lib/api.ts';
import type { SecurityStatusPayload, StaffMember, UserRole } from '../types.ts';
import { formatDateTime, roleLabel } from '../lib/format.ts';

interface SecurityConsoleViewProps {
  currentUser: StaffMember;
  meta: ApiMeta | null;
  onSwitchRole: (role: UserRole) => void;
  onNotice: (message: string, tone?: 'info' | 'warning' | 'error') => void;
}

export function SecurityConsoleView({ currentUser, meta, onSwitchRole, onNotice }: SecurityConsoleViewProps) {
  const [status, setStatus] = useState<SecurityStatusPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [deviceLabel, setDeviceLabel] = useState('');
  const [deviceFingerprint, setDeviceFingerprint] = useState('');
  const [ownerStaffId, setOwnerStaffId] = useState('staff-priya');
  const [busyBackup, setBusyBackup] = useState(false);
  const [staffPasswords, setStaffPasswords] = useState<Record<string, string>>({});
  const [savingStaffId, setSavingStaffId] = useState<string | null>(null);

  const loadStatus = () => {
    if (currentUser.role !== 'manager') return;
    setLoading(true);
    api
      .getSecurityStatus()
      .then((res) => setStatus(res))
      .catch((err) => onNotice(err instanceof Error ? err.message : 'Unable to load security status.', 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadStatus();
  }, [currentUser.id]);

  if (currentUser.role !== 'manager') {
    return (
      <div className="mx-auto max-w-xl rounded-md border border-[#DCDAC6] bg-white p-8 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#F0EFE0] text-slate-600">
          <Lock className="h-5 w-5" />
        </div>
        <h1 className="mt-4 text-xl font-semibold text-[#172544]">Security Console Restricted</h1>
        <p className="mt-2 text-sm text-slate-600">
          Device registration, active session revocation, IP enforcement, and encrypted backups are restricted to the
          Admissions Director (Manager).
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

  const handleToggleOfficeEnforcement = async () => {
    if (!status) return;
    try {
      await api.updateSecurityPolicy({ officeEnforcementEnabled: !status.officeEnforcementEnabled });
      onNotice(
        !status.officeEnforcementEnabled
          ? 'Strict office IP allowlist enforcement enabled.'
          : 'Office IP enforcement switched to Monitor Mode.',
        'warning',
      );
      loadStatus();
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Could not change policy.', 'error');
    }
  };

  const handleRegisterDevice = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await api.registerDevice({
        label: deviceLabel.trim(),
        fingerprint: deviceFingerprint.trim().toUpperCase(),
        ownerStaffId,
      });
      setDeviceLabel('');
      setDeviceFingerprint('');
      onNotice('Office device registered in allowlist.', 'info');
      loadStatus();
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Could not register device.', 'error');
    }
  };

  const handleToggleDevice = async (deviceId: string) => {
    try {
      await api.toggleDeviceStatus(deviceId);
      onNotice('Device authorization status updated.', 'warning');
      loadStatus();
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Failed to update device.', 'error');
    }
  };

  const handleRevokeSession = async (jti: string) => {
    try {
      await api.revokeSession(jti);
      onNotice('Session revoked on server immediately.', 'warning');
      loadStatus();
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Failed to revoke session.', 'error');
    }
  };

  const handleCreateBackup = async () => {
    setBusyBackup(true);
    try {
      const { backup } = await api.createBackup();
      onNotice(`Created encrypted backup ${backup.fileName}.`, 'info');
      loadStatus();
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Backup creation failed.', 'error');
    } finally {
      setBusyBackup(false);
    }
  };

  const handleVerifyBackup = async (backupId: string) => {
    try {
      const res = await api.verifyBackup(backupId);
      onNotice(
        res.valid
          ? 'Backup verified: SHA-256 checksum and AES-256-GCM decryption passed.'
          : `Backup verification failed: ${res.reason}`,
        res.valid ? 'info' : 'error',
      );
      loadStatus();
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Verification failed.', 'error');
    }
  };

  const handleSetStaffPassword = async (staffId: string, staffName: string) => {
    const pw = (staffPasswords[staffId] || '').trim();
    if (pw.length < 8) {
      onNotice('Password must be at least 8 characters.', 'warning');
      return;
    }
    setSavingStaffId(staffId);
    try {
      await api.setStaffPassword(staffId, pw);
      setStaffPasswords((prev) => ({ ...prev, [staffId]: '' }));
      onNotice(`Sign-in password saved for ${staffName} (salted scrypt hash).`, 'info');
      loadStatus();
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Failed to save password.', 'error');
    } finally {
      setSavingStaffId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DCDAC6] pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#172544]">Security Console (P0 Controls)</h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage office-network enforcement, registered devices, active session revocation, encrypted backups, and
            tamper-evident audit verification.
          </p>
        </div>
        <button
          type="button"
          onClick={loadStatus}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#C9C6B1] bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-[#F7F6EE] whitespace-nowrap shrink-0"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {loading && !status ? (
        <div className="h-64 rounded-md border border-[#DCDAC6] bg-white animate-pulse" />
      ) : status ? (
        <div className="space-y-6">
          {/* Posture Grid */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="overflow-hidden rounded-md border border-[#DCDAC6] bg-white">
              <div className="h-1 bg-[#304B8E]" />
              <div className="p-4">
                <p className="text-xs font-medium text-[#4688BD]">Encryption At Rest</p>
                <p className="mt-1.5 font-mono text-sm font-semibold text-[#172544]">
                  {status.encryptionAtRest.algorithm}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Schema v{status.encryptionAtRest.schemaVersion} ·{' '}
                  {status.encryptionAtRest.keyConfiguredViaEnv ? 'Env key active' : 'Ephemeral dev key'}
                </p>
              </div>
            </div>

            <div className="overflow-hidden rounded-md border border-[#DCDAC6] bg-white">
              <div className="h-1 bg-[#4688BD]" />
              <div className="p-4">
                <p className="text-xs font-medium text-[#4688BD]">Audit Hash Chain</p>
                <p className={`mt-1.5 text-sm font-semibold flex items-center gap-1.5 ${status.auditChain.valid ? 'text-emerald-700' : 'text-red-700'}`}>
                  {status.auditChain.valid ? <CheckCircle2 className="h-4 w-4" /> : <ShieldAlert className="h-4 w-4" />}
                  {status.auditChain.valid ? 'Integrity Verified' : 'Chain Broken'}
                </p>
                <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
                  {status.auditChain.checkedCount} SHA-256 entries checked
                </p>
              </div>
            </div>

            <div className="overflow-hidden rounded-md border border-[#DCDAC6] bg-white">
              <div className="h-1 bg-[#83D7EA]" />
              <div className="p-4">
                <p className="text-xs font-medium text-[#4688BD]">Office IP Perimeter</p>
                <p className={`mt-1.5 text-sm font-semibold ${status.officeEnforcementEnabled ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {status.officeEnforcementEnabled ? 'Strictly Enforced' : 'Monitor Mode'}
                </p>
                <button
                  type="button"
                  onClick={handleToggleOfficeEnforcement}
                  className="mt-1.5 text-xs font-medium text-[#304B8E] underline underline-offset-2"
                >
                  {status.officeEnforcementEnabled ? 'Switch to Monitor' : 'Enable Strict IP Block'}
                </button>
              </div>
            </div>

            <div className="overflow-hidden rounded-md border border-[#DCDAC6] bg-white">
              <div className="h-1 bg-[#6BC8DD]" />
              <div className="p-4">
                <p className="text-xs font-medium text-[#4688BD]">Login Protection</p>
                <p className="mt-1.5 text-sm font-semibold text-[#172544]">
                  {status.lockoutPolicy.maxAttempts} attempts · {status.lockoutPolicy.lockoutMinutes}m lock
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {status.demoSwitchAllowed ? 'Sandbox switch ON (preview)' : 'Demo switch disabled'}
                </p>
              </div>
            </div>
          </section>

          {/* Employee Sign-In Accounts (All Staff) */}
          <section className="rounded-md border border-[#DCDAC6] bg-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCDAC6] bg-[#E5F6FA]/55 px-5 py-3.5">
              <div>
                <h2 className="flex items-center gap-1.5 text-sm font-semibold text-[#172544]">
                  <KeyRound className="h-4 w-4 text-[#304B8E]" />
                  Employee Sign-In Accounts (All Staff)
                </h2>
                <p className="text-xs text-slate-600">
                  Provision or reset login passwords for every Counsellor, Team Leader, and Manager. Passwords are
                  hashed with salted <span className="font-mono">scrypt</span> and clear any active failed-login lockout.
                </p>
              </div>
              <span className="rounded-md bg-white border border-[#DCDAC6] px-2.5 py-1 text-[11px] font-medium text-[#304B8E]">
                {(status.staffDirectory || []).filter((s) => s.passwordConfigured).length}/
                {(status.staffDirectory || []).length} Configured
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#DCDAC6] bg-[#F7F6EE] text-[#4688BD]">
                  <tr>
                    <th className="px-5 py-2.5 font-semibold">Employee</th>
                    <th className="px-4 py-2.5 font-semibold">Role</th>
                    <th className="px-4 py-2.5 font-semibold">Email</th>
                    <th className="px-4 py-2.5 font-semibold">Sign-In Status</th>
                    <th className="px-5 py-2.5 text-right font-semibold">Set / Reset Password</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9E7D8]">
                  {(status.staffDirectory || []).map((member) => (
                    <tr key={member.id} className="hover:bg-[#E5F6FA]/40">
                      <td className="px-5 py-3 font-medium text-[#172544]">{member.name}</td>
                      <td className="px-4 py-3 text-[#4688BD] font-medium">{roleLabel(member.role)}</td>
                      <td className="px-4 py-3 font-mono text-slate-600">{member.email}</td>
                      <td className="px-4 py-3 font-semibold">
                        <span className={member.passwordConfigured ? 'text-emerald-700' : 'text-amber-700'}>
                          {member.passwordConfigured ? 'Configured' : 'Not set'}
                        </span>
                      </td>
                      <td className="px-5 py-2.5 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <input
                            type="password"
                            minLength={8}
                            value={staffPasswords[member.id] || ''}
                            onChange={(e) =>
                              setStaffPasswords((prev) => ({ ...prev, [member.id]: e.target.value }))
                            }
                            placeholder="New password (8+ chars)"
                            className="w-44 rounded-md border border-[#DCDAC6] bg-white px-2.5 py-1.5 text-xs text-[#172544] focus:border-[#304B8E] focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={savingStaffId === member.id || (staffPasswords[member.id] || '').trim().length < 8}
                            onClick={() => handleSetStaffPassword(member.id, member.name)}
                            className="rounded-md bg-[#304B8E] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#243A70] disabled:opacity-45 whitespace-nowrap"
                          >
                            {savingStaffId === member.id
                              ? 'Saving...'
                              : member.passwordConfigured
                                ? 'Reset'
                                : 'Set Password'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Registered Office Devices */}
          <section className="rounded-md border border-[#DCDAC6] bg-white overflow-hidden">
            <div className="border-b border-[#DCDAC6] px-5 py-3.5">
              <h2 className="text-sm font-semibold text-[#172544]">Registered Office Devices</h2>
              <p className="text-xs text-slate-500">
                Employee password login verifies that the device fingerprint is active in this allowlist.
              </p>
            </div>

            <form onSubmit={handleRegisterDevice} className="grid grid-cols-1 gap-3 border-b border-[#DCDAC6] bg-[#F7F6EE] p-4 sm:grid-cols-4">
              <input
                required
                value={deviceLabel}
                onChange={(e) => setDeviceLabel(e.target.value)}
                placeholder="Device label (e.g. South Desk 02)"
                className="rounded-md border border-[#C9C6B1] bg-white px-3 py-2 text-xs text-[#172544]"
              />
              <input
                required
                value={deviceFingerprint}
                onChange={(e) => setDeviceFingerprint(e.target.value)}
                placeholder="Fingerprint (e.g. CV-DESK-SW-02)"
                className="rounded-md border border-[#C9C6B1] bg-white px-3 py-2 text-xs font-mono text-[#172544]"
              />
              <select
                value={ownerStaffId}
                onChange={(e) => setOwnerStaffId(e.target.value)}
                className="rounded-md border border-[#C9C6B1] bg-white px-3 py-2 text-xs text-[#172544]"
              >
                {(meta?.demoPersonas || []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({roleLabel(p.role)})
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="rounded-md bg-[#304B8E] px-3 py-2 text-xs font-medium text-white hover:bg-[#243A70] whitespace-nowrap"
              >
                Register Device
              </button>
            </form>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#DCDAC6] text-slate-500">
                  <tr>
                    <th className="px-5 py-2.5 font-medium">Device</th>
                    <th className="px-4 py-2.5 font-medium">Fingerprint</th>
                    <th className="px-4 py-2.5 font-medium">Assigned Staff</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-5 py-2.5 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9E7D8]">
                  {status.devices.map((dev) => (
                    <tr key={dev.id}>
                      <td className="px-5 py-3 font-medium text-[#172544]">{dev.label}</td>
                      <td className="px-4 py-3 font-mono text-slate-700">{dev.fingerprint}</td>
                      <td className="px-4 py-3 text-slate-600">{dev.ownerName}</td>
                      <td className="px-4 py-3 font-semibold">
                        <span className={dev.status === 'active' ? 'text-emerald-700' : 'text-red-700'}>
                          {dev.status === 'active' ? 'Active' : 'Revoked'}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleToggleDevice(dev.id)}
                          className="font-medium text-[#304B8E] underline underline-offset-2"
                        >
                          {dev.status === 'active' ? 'Revoke' : 'Restore'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Encrypted Backups */}
          <section className="rounded-md border border-[#DCDAC6] bg-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCDAC6] px-5 py-3.5">
              <div>
                <h2 className="text-sm font-semibold text-[#172544]">Encrypted Backups & Recovery Verification</h2>
                <p className="text-xs text-slate-500">
                  Creates AES-256-GCM encrypted snapshots inside <span className="font-mono">data/backups/</span> with SHA-256 checksums.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCreateBackup}
                disabled={busyBackup}
                className="rounded-md bg-[#304B8E] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#243A70] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {busyBackup ? 'Encrypting...' : 'Create Encrypted Backup'}
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#DCDAC6] text-slate-500">
                  <tr>
                    <th className="px-5 py-2.5 font-medium">Archive</th>
                    <th className="px-4 py-2.5 font-medium">Created</th>
                    <th className="px-4 py-2.5 font-medium">Records</th>
                    <th className="px-4 py-2.5 font-medium">SHA-256</th>
                    <th className="px-5 py-2.5 text-right font-medium">Verify</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9E7D8]">
                  {status.backups.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-6 text-center text-slate-500">
                        No encrypted backups created yet. Click “Create Encrypted Backup” to generate and verify one.
                      </td>
                    </tr>
                  ) : (
                    status.backups.map((b) => (
                      <tr key={b.id}>
                        <td className="px-5 py-3 font-mono text-[#172544]">{b.fileName}</td>
                        <td className="px-4 py-3 font-mono text-slate-500 tabular-nums">{formatDateTime(b.createdAt)}</td>
                        <td className="px-4 py-3 font-mono text-slate-600 tabular-nums">
                          {b.studentCount} stu · {b.auditCount} logs
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-500">{b.checksumSha256.slice(0, 14)}...</td>
                        <td className="px-5 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleVerifyBackup(b.id)}
                            className="font-medium text-[#304B8E] underline underline-offset-2 whitespace-nowrap"
                          >
                            {b.verifiedAt ? 'Re-verify' : 'Verify Integrity'}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Active Sessions Registry */}
          <section className="rounded-md border border-[#DCDAC6] bg-white overflow-hidden">
            <div className="border-b border-[#DCDAC6] px-5 py-3.5">
              <h2 className="text-sm font-semibold text-[#172544]">Active & Recent Sessions</h2>
              <p className="text-xs text-slate-500">Revoke any session immediately to block further API calls from that token.</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#DCDAC6] text-slate-500">
                  <tr>
                    <th className="px-5 py-2.5 font-medium">Employee</th>
                    <th className="px-4 py-2.5 font-medium">Auth Method</th>
                    <th className="px-4 py-2.5 font-medium">Device / IP</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-5 py-2.5 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9E7D8]">
                  {status.sessions.map((s) => (
                    <tr key={s.jti}>
                      <td className="px-5 py-3">
                        <div className="font-medium text-[#172544]">{s.staffName}</div>
                        <div className="font-mono text-[11px] text-slate-400">{s.jti}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {s.authMethod === 'password' ? 'Scrypt Password' : 'Demo Sandbox'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-700">{s.deviceLabel}</div>
                        <div className="font-mono text-[11px] text-slate-400">{s.ipAddress}</div>
                      </td>
                      <td className="px-4 py-3 font-semibold">
                        <span className={s.revoked ? 'text-red-700' : 'text-emerald-700'}>
                          {s.revoked ? 'Revoked' : 'Active'}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right">
                        {!s.revoked && (
                          <button
                            type="button"
                            onClick={() => handleRevokeSession(s.jti)}
                            className="font-medium text-red-700 underline underline-offset-2 whitespace-nowrap"
                          >
                            Revoke
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
