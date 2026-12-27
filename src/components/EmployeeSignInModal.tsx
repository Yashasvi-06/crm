import { useEffect, useState, type FormEvent } from 'react';
import { Lock, X } from 'lucide-react';
import { api, type ApiMeta } from '../lib/api.ts';
import type { AuthSessionPayload } from '../types.ts';

interface EmployeeSignInModalProps {
  open: boolean;
  onClose: () => void;
  meta: ApiMeta | null;
  onAuthenticated: (session: AuthSessionPayload) => void;
}

const STAFF_ACCOUNTS = [
  { label: 'Ananya Kulkarni (Manager)', email: 'ananya.kulkarni@campusvault.example', device: 'CV-EXEC-MBA-01' },
  { label: 'Rohan Mehta (Team Leader)', email: 'rohan.mehta@campusvault.example', device: 'CV-DESK-NW-01' },
  { label: 'Priya Sharma (Counsellor)', email: 'priya.sharma@campusvault.example', device: 'CV-DESK-NW-04' },
  { label: 'Arjun Nair (Counsellor)', email: 'arjun.nair@campusvault.example', device: 'CV-DESK-NW-05' },
  { label: 'Neha Deshmukh (Counsellor)', email: 'neha.deshmukh@campusvault.example', device: 'CV-DESK-SW-02' },
];

export function EmployeeSignInModal({ open, onClose, meta, onAuthenticated }: EmployeeSignInModalProps) {
  const [mode, setMode] = useState<'login' | 'setup'>(meta?.hasConfiguredPasswords ? 'login' : 'setup');
  const [email, setEmail] = useState('ananya.kulkarni@campusvault.example');
  const [password, setPassword] = useState('');
  const [deviceFingerprint, setDeviceFingerprint] = useState('CV-EXEC-MBA-01');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode(meta?.hasConfiguredPasswords ? 'login' : 'setup');
      setError(null);
    }
  }, [open, meta?.hasConfiguredPasswords]);

  if (!open) return null;

  const handleSelectAccount = (nextEmail: string) => {
    setEmail(nextEmail);
    const match = STAFF_ACCOUNTS.find((a) => a.email === nextEmail);
    if (match) {
      setDeviceFingerprint(match.device);
    }
    setError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const session =
        mode === 'setup'
          ? await api.setupInitialPassword({ email, password, deviceFingerprint })
          : await api.login({ email, password, deviceFingerprint });
      setPassword('');
      onAuthenticated(session);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#172544]/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="employee-login-title"
    >
      <div className="w-full max-w-md overflow-hidden rounded-lg border border-[#DCDAC6] bg-white shadow-xl">
        <div className="flex items-center justify-between bg-[#304B8E] px-6 py-4">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-[#83D7EA]" />
            <h2 id="employee-login-title" className="text-base font-semibold text-white">
              {mode === 'setup' ? 'Initialize Director Password' : 'Staff Sign-In (All Roles)'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-[#83D7EA] hover:bg-white/10"
            aria-label="Close sign-in modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5">
          <div className="flex items-center gap-1 rounded-md bg-[#F0EFE0] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 rounded py-1.5 text-xs font-medium transition-colors ${
                mode === 'login' ? 'bg-white text-[#304B8E] shadow-sm' : 'text-[#4688BD]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('setup');
                setError(null);
              }}
              className={`flex-1 rounded py-1.5 text-xs font-medium transition-colors ${
                mode === 'setup' ? 'bg-white text-[#304B8E] shadow-sm' : 'text-[#4688BD]'
              }`}
            >
              First-Run Setup
            </button>
          </div>

          <p className="text-xs leading-relaxed text-slate-600">
            {mode === 'setup'
              ? 'Set the initial Director password (hashed with salted scrypt). Once set, you can provision passwords for every Counsellor and Team Leader in the Security Console.'
              : 'Every Counsellor, Team Leader, and Manager can sign in once their password is set in Security Console. While presenting, demo role switching remains enabled.'}
          </p>

          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>
          )}

          {mode === 'login' && (
            <div>
              <label htmlFor="auth-account-pick" className="block text-xs font-medium text-[#304B8E] mb-1">
                Quick-pick staff account
              </label>
              <select
                id="auth-account-pick"
                value={STAFF_ACCOUNTS.some((a) => a.email === email) ? email : ''}
                onChange={(e) => handleSelectAccount(e.target.value)}
                className="w-full rounded-md border border-[#DCDAC6] bg-[#F7F6EE] px-3 py-2 text-xs text-[#172544] focus:border-[#304B8E] focus:outline-none"
              >
                <option value="">Select staff member or type email below...</option>
                {STAFF_ACCOUNTS.map((acct) => (
                  <option key={acct.email} value={acct.email}>
                    {acct.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-[#172544] mb-1">
              Employee email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-md border border-[#DCDAC6] bg-white px-3 py-2 text-sm text-[#172544] focus:border-[#304B8E] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-medium text-[#172544] mb-1">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="w-full rounded-md border border-[#DCDAC6] bg-white px-3 py-2 text-sm text-[#172544] focus:border-[#304B8E] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="auth-device" className="block text-xs font-medium text-[#172544] mb-1">
              Registered device fingerprint
            </label>
            <input
              id="auth-device"
              required
              value={deviceFingerprint}
              onChange={(e) => setDeviceFingerprint(e.target.value)}
              placeholder="e.g. CV-EXEC-MBA-01"
              className="w-full rounded-md border border-[#DCDAC6] bg-white px-3 py-2 text-sm font-mono text-[#172544] focus:border-[#304B8E] focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-[#4688BD]">
              Locks for 15 minutes after 5 failed attempts. Unregistered device IDs are blocked.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#DCDAC6]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-[#DCDAC6] px-4 py-2 text-xs font-medium text-[#172544] hover:bg-[#F7F6EE]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-[#304B8E] px-4 py-2 text-xs font-medium text-white hover:bg-[#243A70] disabled:opacity-60"
            >
              {submitting ? 'Verifying...' : mode === 'setup' ? 'Save & Sign In' : 'Sign In'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
