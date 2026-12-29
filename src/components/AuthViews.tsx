import { useState, type FormEvent } from 'react';
import { AlertCircle, ArrowRight, FileText, FolderKanban, Loader2, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api.ts';
import type { AgeBand, AppView, Profile, UserCategory } from '../types/proflio.ts';

interface LandingViewProps {
  onGetStarted: (mode: 'register' | 'login') => void;
  onNavigate: (view: AppView) => void;
}

export function LandingView({ onGetStarted, onNavigate }: LandingViewProps) {
  return (
    <div className="bg-[#F8FAFC]">
      <section className="mx-auto grid max-w-6xl grid-cols-1 items-stretch gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:py-20">
        <div className="flex flex-col justify-center lg:col-span-6">
          <p className="text-xs font-medium text-[#0D9488]">Created by Manya Shah</p>
          <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-[#101B3D] sm:text-5xl text-balance leading-[1.12]">
            Organize your work once. Export refined PDFs anytime.
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-[#64748B]">
            Proflio brings your projects, achievements, certificates, and links into one structured workspace so students, developers, and professionals can build crisp, publication-quality portfolios and resumes without retyping every detail.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onGetStarted('register')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#14B8A6] px-6 py-3 text-sm font-medium text-white hover:bg-[#0D9488] transition-colors whitespace-nowrap shrink-0"
            >
              Create Account
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onGetStarted('login')}
              className="rounded-lg border border-[#E2E8F0] bg-white px-6 py-3 text-sm font-medium text-[#101B3D] hover:bg-[#F1F5F9] transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
          </div>
          <p className="mt-6 text-xs text-[#94A3B8]">
            Private by default · Email stays excluded from PDFs unless you opt in · A4 vector output
          </p>
        </div>

        <div className="lg:col-span-6">
          <div className="relative h-full min-h-[280px] overflow-hidden rounded-2xl border border-[#E2E8F0] bg-gradient-to-br from-[#101B3D] to-[#172554]">
            <img
              src="/src/assets/images/proflio_hero_workspace_1798470817306.jpg"
              alt="Neatly arranged A4 portfolio layouts beside a navy notebook on a bright desk"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
          </div>
        </div>
      </section>

      <section className="border-t border-[#E2E8F0] bg-white">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-14 sm:px-6 md:grid-cols-3">
          <div>
            <FolderKanban className="h-5 w-5 text-[#14B8A6]" aria-hidden="true" />
            <h2 className="mt-3 font-display text-lg font-semibold text-[#172033]">
              Unified Project Records
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
              Store projects, achievements, certificates, and links once. Pick only the exact entries you want for each document.
            </p>
          </div>
          <div>
            <FileText className="h-5 w-5 text-[#14B8A6]" aria-hidden="true" />
            <h2 className="mt-3 font-display text-lg font-semibold text-[#172033]">
              Category-Aware Templates
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
              Choose from six portfolio templates and five resume layouts engineered for crisp A4 pagination, selectable text, and clickable links.
            </p>
          </div>
          <div>
            <ShieldCheck className="h-5 w-5 text-[#14B8A6]" aria-hidden="true" />
            <h2 className="mt-3 font-display text-lg font-semibold text-[#172033]">
              Strict Privacy & Honest AI
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
              Keep personal details under your control. Optional text polishing never invents skills, experience, or claims, and requires your approval.
            </p>
          </div>
        </div>
      </section>

      <section className="border-t border-[#E2E8F0] bg-[#F8FAFC]">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 py-10 sm:flex-row sm:items-center sm:px-6">
          <div>
            <h2 className="font-display text-base font-semibold text-[#101B3D]">
              Ready to build your first document?
            </h2>
            <p className="mt-1 text-sm text-[#64748B]">
              Learn more on{' '}
              <button
                type="button"
                onClick={() => onNavigate('about')}
                className="underline underline-offset-4 hover:text-[#101B3D]"
              >
                About Us
              </button>{' '}
              or reach out via{' '}
              <button
                type="button"
                onClick={() => onNavigate('contact')}
                className="underline underline-offset-4 hover:text-[#101B3D]"
              >
                Contact & Support
              </button>
              .
            </p>
          </div>
          <button
            type="button"
            onClick={() => onGetStarted('register')}
            className="rounded-lg bg-[#101B3D] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#172554] transition-colors whitespace-nowrap shrink-0"
          >
            Get Started
          </button>
        </div>
      </section>
    </div>
  );
}

interface AuthViewProps {
  initialMode: 'login' | 'register';
  onAuthenticated: (profile: Profile, token: string) => void;
}

export function AuthView({ initialMode, onAuthenticated }: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Please enter your email address.');
      return;
    }
    if (mode === 'register' && !displayName.trim()) {
      setError('Please enter your name.');
      return;
    }
    setLoading(true);
    try {
      const res =
        mode === 'register'
          ? await api.register({
              display_name: displayName.trim(),
              email: trimmedEmail,
            })
          : await api.login({ email: trimmedEmail });
      onAuthenticated(res.profile, res.token);
    } catch (err) {
      setError((err as Error).message || 'Could not continue. Please check your details.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-14 sm:px-6">
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 sm:p-8 shadow-sm">
        <div className="mb-6 flex rounded-lg bg-[#F1F5F9] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`flex-1 rounded-md py-2 text-sm font-medium transition-colors whitespace-nowrap ${
              mode === 'login' ? 'bg-white text-[#101B3D] shadow-sm' : 'text-[#64748B] hover:text-[#172033]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`flex-1 rounded-md py-2 text-sm font-medium transition-colors whitespace-nowrap ${
              mode === 'register' ? 'bg-white text-[#101B3D] shadow-sm' : 'text-[#64748B] hover:text-[#172033]'
            }`}
          >
            Create Account
          </button>
        </div>

        <h1 className="font-display text-2xl font-bold text-[#101B3D]">
          {mode === 'register' ? 'Create your Proflio account' : 'Welcome back to Proflio'}
        </h1>
        <p className="mt-1.5 text-sm text-[#64748B]">
          {mode === 'register'
            ? 'Enter your name and email address to get started right away.'
            : 'Enter the email address you registered with to access your workspace.'}
        </p>

        {error ? (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/5 px-3.5 py-2.5 text-sm text-[#DC2626]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
          {mode === 'register' ? (
            <div>
              <label htmlFor="auth-name" className="block text-sm font-medium text-[#172033]">
                Full Name
              </label>
              <input
                id="auth-name"
                type="text"
                autoComplete="name"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Manya Shah"
                className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-sm text-[#172033] placeholder:text-[#94A3B8] focus:border-[#14B8A6] focus:outline-none"
              />
            </div>
          ) : null}

          <div>
            <label htmlFor="auth-email" className="block text-sm font-medium text-[#172033]">
              Email Address
            </label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-sm text-[#172033] placeholder:text-[#94A3B8] focus:border-[#14B8A6] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#14B8A6] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0D9488] transition-colors disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {mode === 'register' ? 'Create Account' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}

interface OnboardingViewProps {
  profile: Profile;
  onCompleted: (profile: Profile) => void;
}

export function OnboardingView({ profile, onCompleted }: OnboardingViewProps) {
  const [category, setCategory] = useState<UserCategory | null>(profile.user_category);
  const [ageBand, setAgeBand] = useState<AgeBand | null>(profile.age_band);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const categories: Array<{ value: UserCategory; note: string }> = [
    { value: 'Student', note: 'School, university, or coursework projects' },
    { value: 'Developer', note: 'Software engineering, code, and demos' },
    { value: 'Professional', note: 'Work history, leadership, and impact' },
    { value: 'Other', note: 'Independent, creative, or multidisciplinary' },
  ];

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!category || !ageBand) {
      setError('Please answer both questions to continue.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await api.saveOnboarding(category, ageBand);
      onCompleted(res.profile);
    } catch (err) {
      setError((err as Error).message || 'Could not save your preferences.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-12 sm:px-6">
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 sm:p-8 shadow-sm">
        <h1 className="font-display text-2xl font-bold text-[#101B3D]">
          Two quick questions
        </h1>
        <p className="mt-1.5 text-sm text-[#64748B]">
          This tailors your portfolio and resume sections. We never ask for your full date of birth.
        </p>

        {error ? (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/5 px-3.5 py-2.5 text-sm text-[#DC2626]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-6 space-y-6">
          <fieldset>
            <legend className="text-sm font-semibold text-[#172033]">
              1. Which best describes you?
            </legend>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {categories.map((item) => {
                const selected = category === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setCategory(item.value)}
                    aria-pressed={selected}
                    className={`rounded-lg border p-3.5 text-left transition-colors ${
                      selected
                        ? 'border-[#14B8A6] bg-[#CCFBF1]/35 text-[#101B3D]'
                        : 'border-[#E2E8F0] bg-white text-[#172033] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <p className="text-sm font-semibold">{item.value}</p>
                    <p className="mt-0.5 text-xs text-[#64748B]">{item.note}</p>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-sm font-semibold text-[#172033]">
              2. Which age group applies to you?
            </legend>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {(['Under 18', '18+'] as AgeBand[]).map((band) => {
                const selected = ageBand === band;
                return (
                  <button
                    key={band}
                    type="button"
                    onClick={() => setAgeBand(band)}
                    aria-pressed={selected}
                    className={`rounded-lg border p-3.5 text-left transition-colors ${
                      selected
                        ? 'border-[#14B8A6] bg-[#CCFBF1]/35 text-[#101B3D]'
                        : 'border-[#E2E8F0] bg-white text-[#172033] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <p className="text-sm font-semibold">{band}</p>
                    <p className="mt-0.5 text-xs text-[#64748B]">
                      {band === 'Under 18'
                        ? 'Extra privacy reminders apply'
                        : 'Standard privacy defaults apply'}
                    </p>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <button
            type="submit"
            disabled={loading || !category || !ageBand}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#14B8A6] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0D9488] transition-colors disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Continue to Dashboard
          </button>
        </form>
      </div>
    </div>
  );
}
