import { useEffect, useRef, useState } from 'react';
import { ChevronDown, LogOut, User } from 'lucide-react';
import type { AppView, Profile } from '../types/proflio.ts';

interface AppHeaderProps {
  profile: Profile | null;
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  onSignOut: () => void;
}

export function AppHeader({ profile, currentView, onNavigate, onSignOut }: AppHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    if (menuOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  const isOnboarded = Boolean(profile?.user_category && profile?.age_band);

  return (
    <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
        <button
          type="button"
          onClick={() => onNavigate(isOnboarded ? 'dashboard' : 'landing')}
          className="font-display text-xl font-bold tracking-tight text-[#101B3D] whitespace-nowrap shrink-0 cursor-pointer"
        >
          Proflio
        </button>

        {isOnboarded ? (
          <nav
            className="hidden md:flex items-center gap-6 text-sm font-medium text-[#64748B]"
            aria-label="Main navigation"
          >
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className={`hover:text-[#101B3D] transition-colors whitespace-nowrap shrink-0 ${
                currentView === 'dashboard'
                  ? 'text-[#101B3D] underline underline-offset-8 decoration-[#14B8A6] decoration-2'
                  : ''
              }`}
            >
              Dashboard
            </button>
            <button
              type="button"
              onClick={() => onNavigate('my-projects')}
              className={`hover:text-[#101B3D] transition-colors whitespace-nowrap shrink-0 ${
                currentView === 'my-projects'
                  ? 'text-[#101B3D] underline underline-offset-8 decoration-[#14B8A6] decoration-2'
                  : ''
              }`}
            >
              My Projects
            </button>
            <button
              type="button"
              onClick={() => onNavigate('portfolio-builder')}
              className={`hover:text-[#101B3D] transition-colors whitespace-nowrap shrink-0 ${
                currentView === 'portfolio-builder'
                  ? 'text-[#101B3D] underline underline-offset-8 decoration-[#14B8A6] decoration-2'
                  : ''
              }`}
            >
              Portfolio
            </button>
            <button
              type="button"
              onClick={() => onNavigate('resume-builder')}
              className={`hover:text-[#101B3D] transition-colors whitespace-nowrap shrink-0 ${
                currentView === 'resume-builder'
                  ? 'text-[#101B3D] underline underline-offset-8 decoration-[#14B8A6] decoration-2'
                  : ''
              }`}
            >
              Resume
            </button>
          </nav>
        ) : (
          <nav
            className="hidden md:flex items-center gap-6 text-sm font-medium text-[#64748B]"
            aria-label="Public navigation"
          >
            <button
              type="button"
              onClick={() => onNavigate('about')}
              className="hover:text-[#101B3D] transition-colors whitespace-nowrap shrink-0"
            >
              About Us
            </button>
            <button
              type="button"
              onClick={() => onNavigate('contact')}
              className="hover:text-[#101B3D] transition-colors whitespace-nowrap shrink-0"
            >
              Contact & Support
            </button>
          </nav>
        )}

        <div className="flex items-center gap-3 shrink-0">
          {profile ? (
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                className="inline-flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-medium text-[#172033] hover:bg-[#F8FAFC] transition-colors whitespace-nowrap shrink-0"
              >
                <span className="max-w-[140px] truncate">{profile.display_name}</span>
                <ChevronDown className="h-4 w-4 text-[#64748B]" />
              </button>

              {menuOpen ? (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-56 rounded-xl border border-[#E2E8F0] bg-white py-1.5 shadow-lg"
                >
                  <div className="border-b border-[#E2E8F0] px-4 py-2.5">
                    <p className="truncate text-sm font-medium text-[#172033]">{profile.display_name}</p>
                    <p className="truncate text-xs text-[#64748B]">{profile.email}</p>
                  </div>
                  {isOnboarded ? (
                    <div className="border-b border-[#E2E8F0] py-1 md:hidden">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onNavigate('dashboard');
                        }}
                        className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-sm text-[#172033] hover:bg-[#F1F5F9]"
                      >
                        Dashboard
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onNavigate('my-projects');
                        }}
                        className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-sm text-[#172033] hover:bg-[#F1F5F9]"
                      >
                        My Projects
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onNavigate('portfolio-builder');
                        }}
                        className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-sm text-[#172033] hover:bg-[#F1F5F9]"
                      >
                        Create Portfolio
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onNavigate('resume-builder');
                        }}
                        className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-sm text-[#172033] hover:bg-[#F1F5F9]"
                      >
                        Create Resume
                      </button>
                    </div>
                  ) : null}
                  {isOnboarded ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onNavigate('profile');
                      }}
                      className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-sm text-[#172033] hover:bg-[#F1F5F9]"
                    >
                      <User className="h-4 w-4 text-[#64748B]" />
                      Profile & Settings
                    </button>
                  ) : null}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onSignOut();
                    }}
                    className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-sm text-[#DC2626] hover:bg-[#F1F5F9]"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign Out
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('auth')}
              className="rounded-lg bg-[#101B3D] px-4 py-2 text-sm font-medium text-white hover:bg-[#172554] transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
