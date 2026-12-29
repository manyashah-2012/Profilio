/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AppFooter } from './components/AppFooter.tsx';
import { AppHeader } from './components/AppHeader.tsx';
import { AuthView, LandingView, OnboardingView } from './components/AuthViews.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { LegalPageView } from './components/LegalPages.tsx';
import { MyProjectsView } from './components/MyProjectsView.tsx';
import { PortfolioBuilder } from './components/PortfolioBuilder.tsx';
import { ProfileView } from './components/ProfileAndAdminViews.tsx';
import { ResumeBuilder } from './components/ResumeBuilder.tsx';
import { ApiError, api, setAuthToken } from './lib/api.ts';
import type { AppView, LegalPageKey, Profile, WorkspaceSnapshot } from './types/proflio.ts';

const EMPTY_WORKSPACE: WorkspaceSnapshot = {
  projects: [],
  achievements: [],
  certificates: [],
  documents: [],
};

const LEGAL_KEYS = new Set<string>(['about', 'contact']);

export default function App() {
  const [booting, setBooting] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceSnapshot>(EMPTY_WORKSPACE);
  const [view, setView] = useState<AppView>('landing');
  const [previousView, setPreviousView] = useState<AppView>('landing');
  const [authMode, setAuthMode] = useState<'login' | 'register'>('register');

  const refreshWorkspace = useCallback(async () => {
    try {
      const snap = await api.getWorkspace();
      setWorkspace(snap);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setProfile(null);
        setAuthToken(null);
        setView('landing');
      }
    }
  }, []);

  useEffect(() => {
    async function restoreSession() {
      try {
        const res = await api.me();
        setProfile(res.profile);
        if (!res.profile.user_category || !res.profile.age_band) {
          setView('onboarding');
        } else {
          await refreshWorkspace();
          setView('dashboard');
        }
      } catch {
        setProfile(null);
        setView('landing');
      } finally {
        setBooting(false);
      }
    }
    void restoreSession();
  }, [refreshWorkspace]);

  function navigate(target: AppView) {
    if (LEGAL_KEYS.has(target)) {
      if (!LEGAL_KEYS.has(view)) {
        setPreviousView(view);
      }
      setView(target);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (target === 'landing' || target === 'auth') {
      setView(target);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (!profile) {
      setAuthMode('login');
      setView('auth');
      return;
    }
    if (!profile.user_category || !profile.age_band) {
      setView('onboarding');
      return;
    }

    setView(target);
    if (
      target === 'dashboard' ||
      target === 'my-projects' ||
      target === 'portfolio-builder' ||
      target === 'resume-builder'
    ) {
      void refreshWorkspace();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleAuthenticated(authedProfile: Profile, token: string) {
    setAuthToken(token);
    setProfile(authedProfile);
    if (!authedProfile.user_category || !authedProfile.age_band) {
      setView('onboarding');
    } else {
      await refreshWorkspace();
      setView('dashboard');
    }
  }

  async function handleOnboardingComplete(updatedProfile: Profile) {
    setProfile(updatedProfile);
    await refreshWorkspace();
    setView('dashboard');
  }

  async function handleSignOut() {
    try {
      await api.logout();
    } catch {
      // Clear local state regardless
    }
    setAuthToken(null);
    setProfile(null);
    setWorkspace(EMPTY_WORKSPACE);
    setView('landing');
  }

  function handleAccountDeleted() {
    setAuthToken(null);
    setProfile(null);
    setWorkspace(EMPTY_WORKSPACE);
    setView('landing');
  }

  if (booting) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] text-[#64748B]">
        <Loader2 className="h-5 w-5 animate-spin text-[#14B8A6]" aria-label="Loading Proflio" />
      </div>
    );
  }

  const isLegalView = LEGAL_KEYS.has(view);

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-[#172033]">
      <AppHeader
        profile={profile}
        currentView={view}
        onNavigate={navigate}
        onSignOut={() => void handleSignOut()}
      />

      <main className="flex-1">
        {isLegalView ? (
          <LegalPageView
            page={view as LegalPageKey}
            onBack={() =>
              setView(
                previousView && !LEGAL_KEYS.has(previousView)
                  ? previousView
                  : profile?.user_category
                    ? 'dashboard'
                    : 'landing'
              )
            }
          />
        ) : view === 'landing' ? (
          <LandingView
            onGetStarted={(mode) => {
              setAuthMode(mode);
              setView('auth');
            }}
            onNavigate={navigate}
          />
        ) : view === 'auth' ? (
          <AuthView
            initialMode={authMode}
            onAuthenticated={(p, t) => void handleAuthenticated(p, t)}
          />
        ) : view === 'onboarding' && profile ? (
          <OnboardingView
            profile={profile}
            onCompleted={(p) => void handleOnboardingComplete(p)}
          />
        ) : view === 'dashboard' && profile ? (
          <DashboardView profile={profile} workspace={workspace} onNavigate={navigate} />
        ) : view === 'my-projects' && profile ? (
          <MyProjectsView workspace={workspace} onRefresh={refreshWorkspace} />
        ) : view === 'portfolio-builder' && profile ? (
          <PortfolioBuilder
            profile={profile}
            workspace={workspace}
            onRefresh={refreshWorkspace}
            onBack={() => navigate('dashboard')}
          />
        ) : view === 'resume-builder' && profile ? (
          <ResumeBuilder
            profile={profile}
            workspace={workspace}
            onRefresh={refreshWorkspace}
            onBack={() => navigate('dashboard')}
          />
        ) : view === 'profile' && profile ? (
          <ProfileView
            profile={profile}
            onUpdated={setProfile}
            onSignOut={() => void handleSignOut()}
            onAccountDeleted={handleAccountDeleted}
          />
        ) : (
          <LandingView
            onGetStarted={(mode) => {
              setAuthMode(mode);
              setView('auth');
            }}
            onNavigate={navigate}
          />
        )}
      </main>

      <AppFooter onNavigate={navigate} />
    </div>
  );
}
