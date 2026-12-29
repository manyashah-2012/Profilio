import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Award,
  ExternalLink,
  FileText,
  FolderKanban,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  Users,
} from 'lucide-react';
import { formatBytes, isSafeUrl } from '../lib/fileUtils.ts';
import type { Achievement, AdminAuditLog, Project } from '../types/proflio.ts';

let hostBearerToken: string | null = null;

async function hostFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'Proflio',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (hostBearerToken) {
    headers['Authorization'] = `Bearer ${hostBearerToken}`;
  }
  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Request failed.');
  }
  return data as T;
}

interface HostStatus {
  authenticated: boolean;
  email: string | null;
  needs_setup: boolean;
  env_configured: boolean;
  email_hint: string;
}

interface HostUserRow {
  user_id: string;
  display_name: string;
  email: string;
  user_category: string | null;
  age_band: string | null;
  created_at: string;
  updated_at: string;
  last_active_at: string;
  counts: {
    projects: number;
    achievements: number;
    certificates: number;
    documents: number;
    actions: number;
  };
}

interface HostUsersResponse {
  stats: {
    total_users: number;
    active_24h: number;
    total_projects: number;
    total_achievements: number;
    total_certificates: number;
    total_documents: number;
  };
  users: HostUserRow[];
  recent_activity: AdminAuditLog[];
}

interface HostUserDetail {
  profile: {
    user_id: string;
    display_name: string;
    email: string;
    user_category: string | null;
    age_band: string | null;
    created_at: string;
    updated_at: string;
    last_active_at: string;
  };
  projects: Project[];
  achievements: Achievement[];
  certificates: Array<{
    id: string;
    title: string;
    issuer: string;
    date_year: string;
    original_filename: string;
    mime_type: string;
    file_size: number;
    archived: boolean;
    created_at: string;
    updated_at: string;
    signed_url: string;
  }>;
  documents: Array<{
    id: string;
    doc_type: 'portfolio' | 'resume';
    title: string;
    template: string;
    created_at: string;
    updated_at: string;
  }>;
  activity: AdminAuditLog[];
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function relativeTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const ms = Date.now() - new Date(iso).getTime();
  if (ms < 60_000) return 'Just now';
  if (ms < 3_600_000) return `${Math.floor(ms / 60_000)}m ago`;
  if (ms < 86_400_000) return `${Math.floor(ms / 3_600_000)}h ago`;
  return `${Math.floor(ms / 86_400_000)}d ago`;
}

export function HostApp() {
  const [status, setStatus] = useState<HostStatus | null>(null);
  const [booting, setBooting] = useState(true);
  const [email, setEmail] = useState('profilio.resume@gmail.com');
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [tab, setTab] = useState<'users' | 'activity'>('users');
  const [search, setSearch] = useState('');
  const [overview, setOverview] = useState<HostUsersResponse | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [userDetail, setUserDetail] = useState<HostUserDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoadingData(true);
    setDataError(null);
    try {
      const res = await hostFetch<HostUsersResponse>('/api/host/users');
      setOverview(res);
    } catch (err) {
      setDataError((err as Error).message || 'Could not load host data.');
    } finally {
      setLoadingData(false);
    }
  }, []);

  const loadUserDetail = useCallback(async (userId: string) => {
    setSelectedUserId(userId);
    setLoadingDetail(true);
    setUserDetail(null);
    try {
      const res = await hostFetch<HostUserDetail>(`/api/host/users/${encodeURIComponent(userId)}`);
      setUserDetail(res);
    } catch (err) {
      setDataError((err as Error).message || 'Could not load user activity.');
      setSelectedUserId(null);
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    hostFetch<HostStatus>('/api/host/status')
      .then((res) => {
        setStatus(res);
        setEmail(res.email_hint || 'profilio.resume@gmail.com');
        if (res.authenticated) {
          void loadOverview();
        }
      })
      .catch(() => {
        setStatus({
          authenticated: false,
          email: null,
          needs_setup: false,
          env_configured: false,
          email_hint: 'profilio.resume@gmail.com',
        });
      })
      .finally(() => setBooting(false));
  }, [loadOverview]);

  async function handleAuthSubmit(e: FormEvent) {
    e.preventDefault();
    setAuthError(null);
    if (!email.trim() || !password) {
      setAuthError('Enter your host email and password.');
      return;
    }
    setAuthLoading(true);
    try {
      const endpoint = status?.needs_setup ? '/api/host/setup' : '/api/host/login';
      const res = await hostFetch<{ ok: boolean; token: string; email: string }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password }),
      });
      hostBearerToken = res.token;
      setPassword('');
      setStatus((prev) => ({
        authenticated: true,
        email: res.email,
        needs_setup: false,
        env_configured: prev?.env_configured || false,
        email_hint: res.email,
      }));
      await loadOverview();
    } catch (err) {
      setAuthError((err as Error).message || 'Sign-in failed.');
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleLogout() {
    try {
      await hostFetch('/api/host/logout', { method: 'POST' });
    } catch {
      // Clear local state regardless
    }
    hostBearerToken = null;
    setOverview(null);
    setSelectedUserId(null);
    setUserDetail(null);
    setStatus((prev) => (prev ? { ...prev, authenticated: false, email: null } : null));
  }

  if (booting) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F1F5F9]">
        <Loader2 className="h-5 w-5 animate-spin text-[#14B8A6]" aria-label="Loading host console" />
      </div>
    );
  }

  if (!status?.authenticated) {
    const isSetup = Boolean(status?.needs_setup);
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F1F5F9] px-4 py-12">
        <div className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-7 shadow-sm">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#101B3D] text-white">
            <Lock className="h-5 w-5" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold text-[#101B3D]">
            {isSetup ? 'Set Up Host Console' : 'Proflio Host Console'}
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[#64748B]">
            {isSetup
              ? 'First-run setup: claim your host login now. It is hashed securely with scrypt and locked once saved. On Render, you can also set HOST_ADMIN_EMAIL and HOST_ADMIN_PASSWORD in environment variables to override it.'
              : 'Sign in with your host email and password to view registered accounts and activity.'}
          </p>

          {authError ? (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/5 px-3.5 py-2.5 text-sm text-[#DC2626]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{authError}</span>
            </div>
          ) : null}

          <form onSubmit={handleAuthSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="host-email" className="block text-sm font-medium text-[#172033]">
                Host Email
              </label>
              <input
                id="host-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="profilio.resume@gmail.com"
                className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] px-3.5 py-2.5 text-sm focus:border-[#14B8A6] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="host-password" className="block text-sm font-medium text-[#172033]">
                {isSetup ? 'Choose Host Password' : 'Host Password'}
              </label>
              <input
                id="host-password"
                type="password"
                required
                minLength={isSetup ? 6 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isSetup ? 'At least 6 characters' : 'Enter host password'}
                className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] px-3.5 py-2.5 text-sm focus:border-[#14B8A6] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={authLoading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#101B3D] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#172554] transition-colors disabled:opacity-60"
            >
              {authLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {isSetup ? 'Save Password & Enter Console' : 'Sign In to Host Console'}
            </button>
          </form>
        </div>
        <p className="mt-6 text-xs text-[#94A3B8]">
          Proflio Host · Separate from the public workspace
        </p>
      </div>
    );
  }

  const filteredUsers = (overview?.users || []).filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      u.display_name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      (u.user_category || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-[#F1F5F9] text-[#172033]">
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-[#101B3D] text-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap">
              Proflio Host
            </span>
            <span className="hidden sm:inline text-xs text-slate-300 truncate">
              {status.email}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (selectedUserId) {
                  void loadUserDetail(selectedUserId);
                } else {
                  void loadOverview();
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#14B8A6] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0D9488] transition-colors whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
        {dataError ? (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg border border-[#DC2626]/30 bg-white px-4 py-3 text-sm text-[#DC2626]"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{dataError}</span>
          </div>
        ) : null}

        {selectedUserId ? (
          <div className="space-y-6">
            <button
              type="button"
              onClick={() => {
                setSelectedUserId(null);
                setUserDetail(null);
              }}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#64748B] hover:text-[#101B3D]"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Registered People
            </button>

            {loadingDetail || !userDetail ? (
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-12 text-center text-sm text-[#64748B]">
                <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-[#14B8A6]" />
                Loading user activity...
              </div>
            ) : (
              <>
                <section className="rounded-xl border border-[#E2E8F0] bg-white p-6">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <h1 className="font-display text-2xl font-bold text-[#101B3D]">
                        {userDetail.profile.display_name}
                      </h1>
                      <p className="mt-1 text-sm text-[#64748B]">{userDetail.profile.email}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#64748B]">
                        <span>{userDetail.profile.user_category || 'Onboarding pending'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{userDetail.profile.age_band || 'Age band unset'}</span>
                        <span aria-hidden="true">·</span>
                        <span>Joined {formatDateTime(userDetail.profile.created_at)}</span>
                      </div>
                    </div>
                    <div className="text-left sm:text-right">
                      <p className="text-xs text-[#64748B]">Last Active</p>
                      <p className="mt-0.5 font-display text-base font-semibold text-[#0D9488] tabular-nums">
                        {relativeTime(userDetail.profile.last_active_at)}
                      </p>
                      <p className="font-mono text-[11px] text-[#94A3B8] tabular-nums">
                        {formatDateTime(userDetail.profile.last_active_at)}
                      </p>
                    </div>
                  </div>
                </section>

                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  {/* Projects */}
                  <section className="rounded-xl border border-[#E2E8F0] bg-white p-5">
                    <h2 className="flex items-center gap-2 font-display text-base font-semibold text-[#101B3D]">
                      <FolderKanban className="h-4 w-4 text-[#14B8A6]" />
                      Projects ({userDetail.projects.length})
                    </h2>
                    {userDetail.projects.length === 0 ? (
                      <p className="mt-3 text-sm text-[#94A3B8]">No projects added yet.</p>
                    ) : (
                      <div className="mt-4 space-y-3">
                        {userDetail.projects.map((p) => (
                          <div key={p.id} className="rounded-lg border border-[#E2E8F0] p-3.5 text-sm">
                            <div className="flex items-baseline justify-between gap-2">
                              <p className="font-semibold text-[#172033]">
                                {p.title} {p.archived ? '(Archived)' : ''}
                              </p>
                              <span className="text-xs text-[#94A3B8] tabular-nums">
                                {p.year || formatDateTime(p.updated_at)}
                              </span>
                            </div>
                            {(p.category || p.role_contribution || p.technologies) ? (
                              <p className="mt-0.5 text-xs text-[#64748B]">
                                {[p.category, p.role_contribution, p.technologies].filter(Boolean).join(' · ')}
                              </p>
                            ) : null}
                            {p.description ? (
                              <p className="mt-1.5 text-xs leading-relaxed text-[#172033]/85">
                                {p.description}
                              </p>
                            ) : null}
                            {p.links.length > 0 ? (
                              <div className="mt-2 flex flex-wrap gap-3 text-xs">
                                {p.links.map((l) =>
                                  isSafeUrl(l.url) ? (
                                    <a
                                      key={l.id}
                                      href={l.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 font-medium text-[#0D9488] hover:text-[#101B3D]"
                                    >
                                      <ExternalLink className="h-3 w-3" />
                                      {l.label || l.type}
                                    </a>
                                  ) : null
                                )}
                              </div>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Saved Portfolios & Resumes */}
                  <section className="rounded-xl border border-[#E2E8F0] bg-white p-5">
                    <h2 className="flex items-center gap-2 font-display text-base font-semibold text-[#101B3D]">
                      <FileText className="h-4 w-4 text-[#14B8A6]" />
                      Portfolios & Resumes ({userDetail.documents.length})
                    </h2>
                    {userDetail.documents.length === 0 ? (
                      <p className="mt-3 text-sm text-[#94A3B8]">No saved drafts yet.</p>
                    ) : (
                      <div className="mt-4 space-y-2.5">
                        {userDetail.documents.map((d) => (
                          <div
                            key={d.id}
                            className="flex items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] px-3.5 py-2.5 text-sm"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-medium text-[#172033]">{d.title}</p>
                              <p className="text-xs text-[#64748B]">
                                {d.doc_type === 'portfolio' ? 'Portfolio' : 'Resume'} · {d.template}
                              </p>
                            </div>
                            <span className="text-[11px] text-[#94A3B8] whitespace-nowrap tabular-nums">
                              {relativeTime(d.updated_at)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Achievements & Certificates */}
                  <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-5">
                    <div>
                      <h2 className="flex items-center gap-2 font-display text-base font-semibold text-[#101B3D]">
                        <Award className="h-4 w-4 text-[#14B8A6]" />
                        Achievements ({userDetail.achievements.length})
                      </h2>
                      {userDetail.achievements.length === 0 ? (
                        <p className="mt-2 text-sm text-[#94A3B8]">No achievements recorded.</p>
                      ) : (
                        <div className="mt-3 space-y-2">
                          {userDetail.achievements.map((a) => (
                            <div key={a.id} className="rounded-lg border border-[#E2E8F0] p-3 text-xs">
                              <p className="font-semibold text-[#172033]">{a.title}</p>
                              <p className="text-[#64748B]">
                                {[a.event_organization, a.date_year].filter(Boolean).join(' · ')}
                              </p>
                              {a.description ? (
                                <p className="mt-1 text-[#172033]/85">{a.description}</p>
                              ) : null}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="border-t border-[#E2E8F0] pt-4">
                      <h3 className="font-display text-sm font-semibold text-[#101B3D]">
                        Certificates ({userDetail.certificates.length})
                      </h3>
                      {userDetail.certificates.length === 0 ? (
                        <p className="mt-2 text-sm text-[#94A3B8]">No certificates uploaded.</p>
                      ) : (
                        <div className="mt-3 space-y-2">
                          {userDetail.certificates.map((c) => (
                            <div
                              key={c.id}
                              className="flex items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-[#172033]">{c.title}</p>
                                <p className="text-[#64748B]">
                                  {c.issuer} · {formatBytes(c.file_size)}
                                </p>
                              </div>
                              <a
                                href={c.signed_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-medium text-[#0D9488] hover:text-[#101B3D] whitespace-nowrap"
                              >
                                Open
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </section>

                  {/* Full Activity History */}
                  <section className="rounded-xl border border-[#E2E8F0] bg-white p-5">
                    <h2 className="flex items-center gap-2 font-display text-base font-semibold text-[#101B3D]">
                      <Activity className="h-4 w-4 text-[#14B8A6]" />
                      Activity Timeline ({userDetail.activity.length})
                    </h2>
                    {userDetail.activity.length === 0 ? (
                      <p className="mt-3 text-sm text-[#94A3B8]">No actions logged yet.</p>
                    ) : (
                      <div className="mt-4 max-h-96 space-y-2.5 overflow-y-auto pr-1">
                        {userDetail.activity.map((log) => (
                          <div key={log.id} className="border-b border-[#E2E8F0] pb-2.5 last:border-0">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="text-xs font-semibold text-[#172033]">
                                {log.action.replace(/_/g, ' ')}
                              </span>
                              <span className="font-mono text-[11px] text-[#94A3B8] tabular-nums">
                                {formatDateTime(log.created_at)}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-[#64748B]">{log.details}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              </>
            )}
          </div>
        ) : (
          <>
            {/* Summary Metrics */}
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
              {[
                { label: 'Registered', value: overview?.stats.total_users ?? 0 },
                { label: 'Active (24h)', value: overview?.stats.active_24h ?? 0 },
                { label: 'Projects', value: overview?.stats.total_projects ?? 0 },
                { label: 'Achievements', value: overview?.stats.total_achievements ?? 0 },
                { label: 'Certificates', value: overview?.stats.total_certificates ?? 0 },
                { label: 'Saved Docs', value: overview?.stats.total_documents ?? 0 },
              ].map((stat) => (
                <div key={stat.label} className="rounded-xl border border-[#E2E8F0] bg-white p-4">
                  <p className="text-xs text-[#64748B]">{stat.label}</p>
                  <p className="mt-1 font-display text-2xl font-bold text-[#101B3D] tabular-nums">
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-1">
                <button
                  type="button"
                  onClick={() => setTab('users')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    tab === 'users' ? 'bg-[#101B3D] text-white' : 'text-[#64748B] hover:text-[#172033]'
                  }`}
                >
                  <Users className="h-4 w-4" />
                  Registered People
                </button>
                <button
                  type="button"
                  onClick={() => setTab('activity')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    tab === 'activity' ? 'bg-[#101B3D] text-white' : 'text-[#64748B] hover:text-[#172033]'
                  }`}
                >
                  <Activity className="h-4 w-4" />
                  Recent Activity
                </button>
              </div>

              {tab === 'users' ? (
                <div className="relative w-full sm:w-72">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search name, email, category..."
                    className="w-full rounded-lg border border-[#E2E8F0] bg-white py-2 pl-9 pr-3 text-sm focus:border-[#14B8A6] focus:outline-none"
                  />
                </div>
              ) : null}
            </div>

            {tab === 'users' ? (
              <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
                {loadingData && !overview ? (
                  <p className="p-8 text-center text-sm text-[#64748B]">Loading registered users...</p>
                ) : filteredUsers.length === 0 ? (
                  <p className="p-10 text-center text-sm text-[#64748B]">
                    No registered accounts match your search yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#E2E8F0] text-xs font-medium text-[#64748B]">
                          <th className="px-5 py-3">Name & Email</th>
                          <th className="px-5 py-3">Category</th>
                          <th className="px-5 py-3">Last Active</th>
                          <th className="px-5 py-3 text-right">Projects</th>
                          <th className="px-5 py-3 text-right">Docs</th>
                          <th className="px-5 py-3 text-right">Certs</th>
                          <th className="px-5 py-3 text-right">Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {filteredUsers.map((u) => (
                          <tr
                            key={u.user_id}
                            onClick={() => void loadUserDetail(u.user_id)}
                            className="cursor-pointer hover:bg-[#F8FAFC] transition-colors"
                          >
                            <td className="px-5 py-3.5">
                              <p className="font-semibold text-[#101B3D]">{u.display_name}</p>
                              <p className="text-xs text-[#64748B]">{u.email}</p>
                            </td>
                            <td className="px-5 py-3.5 text-xs text-[#64748B]">
                              {[u.user_category || 'Pending', u.age_band].filter(Boolean).join(' · ')}
                            </td>
                            <td className="px-5 py-3.5 text-xs">
                              <p className="font-medium text-[#172033] tabular-nums">
                                {relativeTime(u.last_active_at)}
                              </p>
                              <p className="text-[#94A3B8] tabular-nums">
                                {formatDateTime(u.last_active_at)}
                              </p>
                            </td>
                            <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums">
                              {u.counts.projects}
                            </td>
                            <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums">
                              {u.counts.documents}
                            </td>
                            <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums">
                              {u.counts.certificates}
                            </td>
                            <td className="px-5 py-3.5 text-right">
                              <span className="text-xs font-medium text-[#0D9488]">Inspect →</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
                {!overview?.recent_activity.length ? (
                  <p className="p-10 text-center text-sm text-[#64748B]">
                    No recent activity recorded yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#E2E8F0] text-xs font-medium text-[#64748B]">
                          <th className="px-5 py-3">Time</th>
                          <th className="px-5 py-3">Person</th>
                          <th className="px-5 py-3">Action</th>
                          <th className="px-5 py-3">Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {overview.recent_activity.map((log) => (
                          <tr key={log.id}>
                            <td className="whitespace-nowrap px-5 py-3 font-mono text-xs text-[#64748B] tabular-nums">
                              {formatDateTime(log.created_at)}
                            </td>
                            <td className="px-5 py-3 text-xs text-[#172033]">{log.actor_email}</td>
                            <td className="whitespace-nowrap px-5 py-3 text-xs font-semibold text-[#101B3D]">
                              {log.action.replace(/_/g, ' ')}
                            </td>
                            <td className="px-5 py-3 text-xs text-[#64748B]">{log.details}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
