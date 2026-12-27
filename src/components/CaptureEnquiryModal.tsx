import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { api, type ApiMeta } from '../lib/api.ts';
import type { CommunicationChannel, StaffMember, StudentRecord } from '../types.ts';

interface CaptureEnquiryModalProps {
  open: boolean;
  onClose: () => void;
  meta: ApiMeta | null;
  currentUser: StaffMember;
  onCreated: (student: StudentRecord) => void;
}

const SOURCE_OPTIONS: Array<{ value: Exclude<CommunicationChannel, 'internal_note'>; label: string }> = [
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'web_form', label: 'Website Form' },
  { value: 'call', label: 'Phone Call' },
  { value: 'walk_in', label: 'Walk-In Visit' },
  { value: 'email', label: 'Email' },
  { value: 'sms', label: 'SMS Campaign' },
];

export function CaptureEnquiryModal({ open, onClose, meta, currentUser, onCreated }: CaptureEnquiryModalProps) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('');
  const [program, setProgram] = useState(meta?.programs[0] || 'B.Tech Computer Science');
  const [campus, setCampus] = useState<StudentRecord['campus']>(meta?.campuses[0] || 'Bengaluru Main');
  const [sourceChannel, setSourceChannel] = useState<Exclude<CommunicationChannel, 'internal_note'>>('whatsapp');
  const [intake, setIntake] = useState('July 2027');
  const [guardianName, setGuardianName] = useState('');
  const [assignedCounsellorId, setAssignedCounsellorId] = useState(
    currentUser.role === 'counsellor' ? currentUser.id : 'auto',
  );
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const { student } = await api.createLead({
        fullName,
        phone,
        email,
        city,
        program,
        campus,
        sourceChannel,
        intake,
        guardianName,
        assignedCounsellorId,
        notes,
      });
      setFullName('');
      setPhone('');
      setEmail('');
      setCity('');
      setGuardianName('');
      setNotes('');
      onCreated(student);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to capture enquiry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#172544]/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="capture-enquiry-title"
    >
      <div className="w-full max-w-2xl rounded-lg border border-[#DCDAC6] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#DCDAC6] px-6 py-4">
          <div>
            <h2 id="capture-enquiry-title" className="text-lg font-semibold text-[#172544]">
              Capture New Enquiry
            </h2>
            <p className="text-xs text-slate-500">
              Record an incoming lead from any channel. Contact numbers are masked immediately after saving.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-500 hover:bg-[#F0EFE0] hover:text-[#172544]"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="max-h-[80vh] overflow-y-auto px-6 py-5 space-y-4">
          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="lead-name" className="block text-xs font-medium text-slate-700 mb-1">
                Student full name *
              </label>
              <input
                id="lead-name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Kavya Sundaram"
                className="w-full rounded-md border border-[#C9C6B1] bg-white px-3 py-2 text-sm text-[#172544] focus:border-[#304B8E] focus:outline-none focus:ring-1 focus:ring-[#304B8E]"
              />
            </div>

            <div>
              <label htmlFor="lead-city" className="block text-xs font-medium text-slate-700 mb-1">
                City
              </label>
              <input
                id="lead-city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. Bengaluru"
                className="w-full rounded-md border border-[#C9C6B1] bg-white px-3 py-2 text-sm text-[#172544] focus:border-[#304B8E] focus:outline-none focus:ring-1 focus:ring-[#304B8E]"
              />
            </div>

            <div>
              <label htmlFor="lead-phone" className="block text-xs font-medium text-slate-700 mb-1">
                Mobile number *
              </label>
              <input
                id="lead-phone"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98000 00000"
                className="w-full rounded-md border border-[#C9C6B1] bg-white px-3 py-2 text-sm font-mono text-[#172544] focus:border-[#304B8E] focus:outline-none focus:ring-1 focus:ring-[#304B8E]"
              />
            </div>

            <div>
              <label htmlFor="lead-email" className="block text-xs font-medium text-slate-700 mb-1">
                Email address *
              </label>
              <input
                id="lead-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@example.edu"
                className="w-full rounded-md border border-[#C9C6B1] bg-white px-3 py-2 text-sm text-[#172544] focus:border-[#304B8E] focus:outline-none focus:ring-1 focus:ring-[#304B8E]"
              />
            </div>

            <div>
              <label htmlFor="lead-program" className="block text-xs font-medium text-slate-700 mb-1">
                Program of interest *
              </label>
              <select
                id="lead-program"
                value={program}
                onChange={(e) => setProgram(e.target.value)}
                className="w-full rounded-md border border-[#C9C6B1] bg-white px-3 py-2 text-sm text-[#172544] focus:border-[#304B8E] focus:outline-none focus:ring-1 focus:ring-[#304B8E]"
              >
                {(meta?.programs || [program]).map((prog) => (
                  <option key={prog} value={prog}>
                    {prog}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="lead-campus" className="block text-xs font-medium text-slate-700 mb-1">
                Preferred campus
              </label>
              <select
                id="lead-campus"
                value={campus}
                onChange={(e) => setCampus(e.target.value as StudentRecord['campus'])}
                className="w-full rounded-md border border-[#C9C6B1] bg-white px-3 py-2 text-sm text-[#172544] focus:border-[#304B8E] focus:outline-none focus:ring-1 focus:ring-[#304B8E]"
              >
                {(meta?.campuses || ['Bengaluru Main', 'Pune West', 'Hyderabad East']).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="lead-channel" className="block text-xs font-medium text-slate-700 mb-1">
                Source channel
              </label>
              <select
                id="lead-channel"
                value={sourceChannel}
                onChange={(e) => setSourceChannel(e.target.value as Exclude<CommunicationChannel, 'internal_note'>)}
                className="w-full rounded-md border border-[#C9C6B1] bg-white px-3 py-2 text-sm text-[#172544] focus:border-[#304B8E] focus:outline-none focus:ring-1 focus:ring-[#304B8E]"
              >
                {SOURCE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="lead-intake" className="block text-xs font-medium text-slate-700 mb-1">
                Target intake
              </label>
              <select
                id="lead-intake"
                value={intake}
                onChange={(e) => setIntake(e.target.value)}
                className="w-full rounded-md border border-[#C9C6B1] bg-white px-3 py-2 text-sm text-[#172544] focus:border-[#304B8E] focus:outline-none focus:ring-1 focus:ring-[#304B8E]"
              >
                <option value="July 2027">July 2027</option>
                <option value="January 2028">January 2028</option>
              </select>
            </div>

            <div>
              <label htmlFor="lead-guardian" className="block text-xs font-medium text-slate-700 mb-1">
                Guardian name
              </label>
              <input
                id="lead-guardian"
                value={guardianName}
                onChange={(e) => setGuardianName(e.target.value)}
                placeholder="Parent or guardian name"
                className="w-full rounded-md border border-[#C9C6B1] bg-white px-3 py-2 text-sm text-[#172544] focus:border-[#304B8E] focus:outline-none focus:ring-1 focus:ring-[#304B8E]"
              />
            </div>

            <div>
              <label htmlFor="lead-assign" className="block text-xs font-medium text-slate-700 mb-1">
                Assignment
              </label>
              {currentUser.role === 'counsellor' ? (
                <div className="rounded-md border border-[#DCDAC6] bg-[#F7F6EE] px-3 py-2 text-sm text-slate-600">
                  Assigned to you ({currentUser.name})
                </div>
              ) : (
                <select
                  id="lead-assign"
                  value={assignedCounsellorId}
                  onChange={(e) => setAssignedCounsellorId(e.target.value)}
                  className="w-full rounded-md border border-[#C9C6B1] bg-white px-3 py-2 text-sm text-[#172544] focus:border-[#304B8E] focus:outline-none focus:ring-1 focus:ring-[#304B8E]"
                >
                  <option value="auto">Auto round-robin assignment</option>
                  <option value="unassigned">Leave in unassigned queue</option>
                  {(meta?.counsellors || []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.podName})
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="lead-notes" className="block text-xs font-medium text-slate-700 mb-1">
              Initial enquiry summary
            </label>
            <textarea
              id="lead-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Scholarship query, exam score, preferred callback window, or campus visit notes..."
              className="w-full rounded-md border border-[#C9C6B1] bg-white px-3 py-2 text-sm text-[#172544] focus:border-[#304B8E] focus:outline-none focus:ring-1 focus:ring-[#304B8E]"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[#DCDAC6] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-[#C9C6B1] px-4 py-2 text-sm font-medium text-slate-700 hover:bg-[#F7F6EE] whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-[#304B8E] px-4 py-2 text-sm font-medium text-white hover:bg-[#243A70] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {submitting ? 'Saving...' : 'Save Enquiry'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
