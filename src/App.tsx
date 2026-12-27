import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Calculator,
  CheckSquare,
  FileText,
  Inbox,
  Kanban,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Network,
  Plus,
  ShieldCheck,
  Users,
  Webhook,
  X,
} from 'lucide-react';
import { api, getSessionToken, type ApiMeta } from './lib/api.ts';
import { AVATAR_MAP, roleLabel } from './lib/format.ts';
import type { AuthSessionPayload, DashboardResponse, StaffMember, StudentRecord, UserRole } from './types.ts';
import { DashboardView } from './components/DashboardView.tsx';
import { LeadsView } from './components/LeadsView.tsx';
import { PipelineView } from './components/PipelineView.tsx';
import { InboxView } from './components/InboxView.tsx';
import { GatewayView } from './components/GatewayView.tsx';
import { AuditLogView } from './components/AuditLogView.tsx';
import { SecurityConsoleView } from './components/SecurityConsoleView.tsx';
import { ChecklistView } from './components/ChecklistView.tsx';
import { ArchitectureView } from './components/ArchitectureView.tsx';
import { SecurityBriefView } from './components/SecurityBriefView.tsx';
import { CostAndRubricView } from './components/CostAndRubricView.tsx';
import { StudentProfileDrawer } from './components/StudentProfileDrawer.tsx';
import { CaptureEnquiryModal } from './components/CaptureEnquiryModal.tsx';
import { EmployeeSignInModal } from './components/EmployeeSignInModal.tsx';

type NavTab =
  | 'dashboard'
  | 'leads'
  | 'pipeline'
  | 'inbox'
  | 'gateway'
  | 'security_console'
  | 'audit'
  | 'checklist'
  | 'architecture'
  | 'security'
  | 'cost';

interface NoticeState {
  message: string;
  tone: 'info' | 'warning' | 'error';
}

const TAB_LABELS: Record<NavTab, string> = {
  dashboard: 'Dashboard',
  leads: 'Leads & Enquiries',
  pipeline: 'Admission Pipeline',
  inbox: 'Unified Inbox',
  gateway: 'Gateway & Webhooks',
  security_console: 'Security Console',
  audit: 'Security Audit Log',
  checklist: '58-Item Checklist',
  architecture: 'Architecture Diagram',
  security: 'One-Page Security Brief',
  cost: 'Cost & Judging Rubric',
};

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [meta, setMeta] = useState<ApiMeta | null>(null);
  const [currentUser, setCurrentUser] = useState<StaffMember | null>(null);
  const [authMethod, setAuthMethod] = useState<'password' | 'demo_sandbox'>('demo_sandbox');
  const [clientIp, setClientIp] = useState('127.0.0.1');
  const [switchingRole, setSwitchingRole] = useState(false);
  const [signedOut, setSignedOut] = useState(false);

  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);

  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [roleScope, setRoleScope] = useState('');
  const [studentsLoading, setStudentsLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('all');
  const [channelFilter, setChannelFilter] = useState('all');

  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [signInOpen, setSignInOpen] = useState(false);
  const [notice, setNotice] = useState<NoticeState | null>(null);

  const showNotice = useCallback((message: string, tone: NoticeState['tone'] = 'info') => {
    setNotice({ message, tone });
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 5500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const refreshData = useCallback(async () => {
    if (!getSessionToken()) return;
    setDashboardLoading(true);
    setStudentsLoading(true);
    try {
      const [dashRes, stuRes] = await Promise.all([
        api.getDashboard(),
        api.getStudents({ stage: stageFilter, channel: channelFilter, q: search }),
      ]);
      setDashboard(dashRes);
      setStudents(stuRes.students);
      setRoleScope(stuRes.roleScope);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Unable to refresh workspace data.', 'error');
    } finally {
      setDashboardLoading(false);
      setStudentsLoading(false);
    }
  }, [stageFilter, channelFilter, search, showNotice]);

  // Initial boot: load public metadata and open preview session if demo switching is enabled
  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const metaData = await api.getMeta();
        if (cancelled) return;
        setMeta(metaData);
        if (metaData.demoSwitchAllowed) {
          const session = await api.switchRole('manager');
          if (cancelled) return;
          setCurrentUser(session.user);
          setClientIp(session.clientIp);
          setAuthMethod(session.authMethod);
        } else {
          setSignedOut(true);
        }
      } catch (err) {
        if (!cancelled) {
          setSignedOut(true);
          showNotice(err instanceof Error ? err.message : 'Please sign in to continue.', 'warning');
        }
      }
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, [showNotice]);

  // Refetch role-scoped data when user or filters change
  useEffect(() => {
    if (!currentUser) return;
    void refreshData();
  }, [currentUser, refreshData]);

  // Real-time Server-Sent Events subscription for live inbound webhooks & escalations
  useEffect(() => {
    const token = getSessionToken();
    if (!currentUser || !token) return;
    const stream = new EventSource(`/api/events?token=${encodeURIComponent(token)}`);
    stream.addEventListener('webhook_ingested', () => {
      showNotice('Inbound webhook received — timeline and queue refreshed in real time.', 'info');
      void refreshData();
    });
    stream.addEventListener('student_updated', () => {
      void refreshData();
    });
    return () => {
      stream.close();
    };
  }, [currentUser, refreshData, showNotice]);

  const applyAuthenticatedSession = (session: AuthSessionPayload) => {
    setCurrentUser(session.user);
    setClientIp(session.clientIp);
    setAuthMethod(session.authMethod);
    setSignedOut(false);
    setSelectedStudentId(null);
    void api.getMeta().then(setMeta).catch(() => undefined);
    showNotice(
      session.authMethod === 'password'
        ? `Signed in securely as ${session.user.name} (${roleLabel(session.user.role)}).`
        : `Switched demo sandbox to ${session.user.name} (${roleLabel(session.user.role)}).`,
      'info',
    );
  };

  const handleSwitchRole = async (role: UserRole) => {
    if (currentUser?.role === role || switchingRole) return;
    setSwitchingRole(true);
    setSelectedStudentId(null);
    try {
      const session = await api.switchRole(role);
      setCurrentUser(session.user);
      setClientIp(session.clientIp);
      setAuthMethod(session.authMethod);
      setStageFilter('all');
      setSearch('');
      showNotice(
        `Switched workspace to ${session.user.name} (${roleLabel(session.user.role)}). Server-side permissions updated.`,
        'info',
      );
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Failed to switch role.', 'error');
    } finally {
      setSwitchingRole(false);
    }
  };

  const handleSignOut = async () => {
    await api.logout();
    setCurrentUser(null);
    setSignedOut(true);
    setSelectedStudentId(null);
    setSignInOpen(true);
  };

  const handleStudentUpdated = useCallback(() => {
    void refreshData();
  }, [refreshData]);

  const handleLeadCreated = useCallback(
    (student: StudentRecord) => {
      showNotice(`Captured enquiry ${student.studentCode} for ${student.fullName}.`, 'info');
      setSelectedStudentId(student.id);
      void refreshData();
    },
    [refreshData, showNotice],
  );

  const navigate = (tab: string) => {
    setActiveTab(tab as NavTab);
    setMobileMenuOpen(false);
  };

  const workspaceNav: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'leads', label: 'Leads & Enquiries', icon: Users },
    { id: 'pipeline', label: 'Admission Pipeline', icon: Kanban },
    { id: 'inbox', label: 'Unified Inbox', icon: Inbox },
    { id: 'gateway', label: 'Gateway & Webhooks', icon: Webhook },
  ];

  const reviewNav: Array<{ id: NavTab; label: string; icon: typeof Activity; locked?: boolean }> = [
    {
      id: 'security_console',
      label: 'Security Console',
      icon: currentUser?.role === 'manager' ? ShieldCheck : Lock,
      locked: currentUser?.role !== 'manager',
    },
    {
      id: 'audit',
      label: 'Audit Log',
      icon: currentUser?.role === 'manager' ? Activity : Lock,
      locked: currentUser?.role !== 'manager',
    },
    { id: 'checklist', label: '58-Item Checklist', icon: CheckSquare },
    { id: 'architecture', label: 'Architecture', icon: Network },
    { id: 'security', label: 'Security Brief', icon: FileText },
    { id: 'cost', label: 'Cost & Rubric', icon: Calculator },
  ];

  if (!currentUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F6EE] px-4">
        <div className="w-full max-w-md rounded-lg border border-[#DCDAC6] bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#304B8E]">
            <ShieldCheck className="h-6 w-6 text-[#83D7EA]" />
          </div>
          <p className="mt-4 font-display text-lg font-semibold text-[#172544]">CampusVault EduCRM</p>
          <p className="mt-1 text-sm text-[#4688BD]">
            {signedOut
              ? 'Session ended. Sign in with your verified employee account to resume.'
              : 'Establishing encrypted office session...'}
          </p>
          {signedOut && (
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setSignInOpen(true)}
                className="w-full rounded-md bg-[#304B8E] px-4 py-2 text-sm font-medium text-white hover:bg-[#243A70]"
              >
                Employee Sign-In
              </button>
              {meta?.demoSwitchAllowed && (
                <button
                  type="button"
                  onClick={() => void handleSwitchRole('manager').then(() => setSignedOut(false))}
                  className="w-full rounded-md border border-[#DCDAC6] bg-[#F7F6EE] px-4 py-2 text-xs font-medium text-[#304B8E] hover:bg-[#E5F6FA]"
                >
                  Open Demo Evaluation Sandbox
                </button>
              )}
            </div>
          )}
        </div>
        <EmployeeSignInModal
          open={signInOpen}
          onClose={() => setSignInOpen(false)}
          meta={meta}
          onAuthenticated={applyAuthenticatedSession}
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#F7F6EE] text-[#172544]">
      {/* Mobile backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-[#172544]/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[256px] flex-col border-r border-[#DCDAC6] bg-white transition-transform lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-14 items-center justify-between bg-[#304B8E] px-5">
          <button
            type="button"
            onClick={() => navigate('dashboard')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0"
          >
            <ShieldCheck className="h-5 w-5 text-[#83D7EA]" />
            <span className="font-display text-base font-bold tracking-tight text-white">CampusVault</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-md p-1 text-[#83D7EA] hover:bg-white/10 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          <div>
            <p className="px-2.5 pb-1.5 text-[11px] font-semibold tracking-wide text-[#4688BD]">
              Admissions & Channels
            </p>
            <ul className="space-y-0.5">
              {workspaceNav.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => navigate(item.id)}
                      className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#E5F6FA] text-[#304B8E]'
                          : 'text-[#172544]/75 hover:bg-[#F0EFE0]/80 hover:text-[#172544]'
                      }`}
                    >
                      <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#304B8E]' : 'text-[#4688BD]'}`} />
                      <span>{item.label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          <div>
            <p className="px-2.5 pb-1.5 text-[11px] font-semibold tracking-wide text-[#4688BD]">
              Security & Plan
            </p>
            <ul className="space-y-0.5">
              {reviewNav.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => navigate(item.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#E5F6FA] text-[#304B8E]'
                          : 'text-[#172544]/75 hover:bg-[#F0EFE0]/80 hover:text-[#172544]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#304B8E]' : 'text-[#4688BD]'}`} />
                        <span>{item.label}</span>
                      </span>
                      {item.locked && <span className="text-[11px] text-[#4688BD]">Mgr</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </nav>

        {/* Presentation Role Switcher (front & center) + Staff Sign-In tucked below */}
        <div className="border-t border-[#DCDAC6] bg-[#F7F6EE] p-3 space-y-2.5">
          {meta?.demoSwitchAllowed && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] font-semibold text-[#304B8E]">Presenting as</span>
                <span className="font-mono text-[10px] font-medium text-[#4688BD]">Demo</span>
              </div>
              {(meta?.demoPersonas || []).map((persona) => {
                const isActive = currentUser.role === persona.role;
                const avatarUrl = persona.avatarKey ? AVATAR_MAP[persona.avatarKey] : undefined;
                return (
                  <button
                    key={persona.id}
                    type="button"
                    disabled={switchingRole}
                    onClick={() => handleSwitchRole(persona.role)}
                    className={`flex w-full items-center gap-2 rounded-md border px-2 py-1.5 text-left transition-colors ${
                      isActive
                        ? 'border-[#304B8E] bg-[#304B8E] text-white'
                        : 'border-[#DCDAC6] bg-white text-[#172544] hover:border-[#83D7EA] hover:bg-[#E5F6FA]'
                    }`}
                  >
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt={persona.name}
                        referrerPolicy="no-referrer"
                        className="h-6 w-6 rounded-full object-cover object-top shrink-0"
                      />
                    ) : (
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold shrink-0 ${
                          isActive ? 'bg-[#83D7EA] text-[#172544]' : 'bg-[#F0EFE0] text-[#304B8E]'
                        }`}
                      >
                        {persona.name.slice(0, 1)}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-semibold leading-tight">{persona.name}</div>
                      <div className={`text-[10px] leading-tight ${isActive ? 'text-[#83D7EA]' : 'text-[#4688BD]'}`}>
                        {roleLabel(persona.role)}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          <div className={`flex items-center justify-between gap-2 px-1 ${meta?.demoSwitchAllowed ? 'pt-2 border-t border-[#DCDAC6]' : ''}`}>
            <button
              type="button"
              onClick={() => setSignInOpen(true)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#4688BD] hover:text-[#304B8E] hover:underline"
              title="Sign in with a verified employee account (ready for production rollout)"
            >
              <KeyRound className="h-3 w-3" />
              {authMethod === 'password' ? 'Verified Login' : 'Staff Sign-In (Ready)'}
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-red-700"
            >
              <LogOut className="h-3 w-3" />
              Exit
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-[#DCDAC6] bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md p-1.5 text-slate-600 hover:bg-[#F0EFE0] lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="hidden font-medium text-[#4688BD] sm:inline">{roleLabel(currentUser.role)}</span>
              <span className="hidden text-[#DCDAC6] sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-[#172544] truncate">{TAB_LABELS[activeTab]}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setCaptureOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#304B8E] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#243A70] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Capture Enquiry
          </button>
        </header>

        {notice && (
          <div className="px-4 pt-4 sm:px-6 lg:px-8">
            <div
              role="status"
              className={`flex items-center justify-between gap-4 rounded-md border px-4 py-2.5 text-xs font-medium ${
                notice.tone === 'error'
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : notice.tone === 'warning'
                    ? 'border-amber-200 bg-amber-50 text-amber-800'
                    : 'border-[#83D7EA] bg-[#E5F6FA] text-[#172544]'
              }`}
            >
              <span>{notice.message}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="text-current opacity-60 hover:opacity-100"
                aria-label="Dismiss message"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl">
            {activeTab === 'dashboard' && (
              <DashboardView
                data={dashboard}
                loading={dashboardLoading}
                onSelectStudent={setSelectedStudentId}
                onNavigate={navigate}
              />
            )}

            {activeTab === 'leads' && (
              <LeadsView
                students={students}
                roleScope={roleScope}
                loading={studentsLoading}
                currentUser={currentUser}
                meta={meta}
                search={search}
                onSearchChange={setSearch}
                stageFilter={stageFilter}
                onStageFilterChange={setStageFilter}
                channelFilter={channelFilter}
                onChannelFilterChange={setChannelFilter}
                onSelectStudent={setSelectedStudentId}
                onUpdated={handleStudentUpdated}
                onNotice={showNotice}
                onOpenCapture={() => setCaptureOpen(true)}
              />
            )}

            {activeTab === 'pipeline' && (
              <PipelineView
                students={students}
                loading={studentsLoading}
                onSelectStudent={setSelectedStudentId}
                onUpdated={handleStudentUpdated}
                onNotice={showNotice}
              />
            )}

            {activeTab === 'inbox' && (
              <InboxView currentUser={currentUser} onSelectStudent={setSelectedStudentId} />
            )}

            {activeTab === 'gateway' && (
              <GatewayView
                currentUser={currentUser}
                meta={meta}
                onSelectStudent={setSelectedStudentId}
                onNotice={showNotice}
              />
            )}

            {activeTab === 'security_console' && (
              <SecurityConsoleView
                currentUser={currentUser}
                meta={meta}
                onSwitchRole={handleSwitchRole}
                onNotice={showNotice}
              />
            )}

            {activeTab === 'audit' && (
              <AuditLogView
                currentUser={currentUser}
                onSwitchRole={handleSwitchRole}
                onNotice={showNotice}
              />
            )}

            {activeTab === 'checklist' && <ChecklistView />}

            {activeTab === 'architecture' && <ArchitectureView />}

            {activeTab === 'security' && <SecurityBriefView />}

            {activeTab === 'cost' && <CostAndRubricView />}
          </div>
        </main>
      </div>

      <StudentProfileDrawer
        studentId={selectedStudentId}
        onClose={() => setSelectedStudentId(null)}
        currentUser={currentUser}
        clientIp={clientIp}
        meta={meta}
        onUpdated={handleStudentUpdated}
        onNotice={showNotice}
      />

      <CaptureEnquiryModal
        open={captureOpen}
        onClose={() => setCaptureOpen(false)}
        meta={meta}
        currentUser={currentUser}
        onCreated={handleLeadCreated}
      />

      <EmployeeSignInModal
        open={signInOpen}
        onClose={() => setSignInOpen(false)}
        meta={meta}
        onAuthenticated={applyAuthenticatedSession}
      />
    </div>
  );
}
