import { ArrowRight, BookOpen, FileText, FolderKanban } from 'lucide-react';
import type { AppView, Profile, WorkspaceSnapshot } from '../types/proflio.ts';

interface DashboardViewProps {
  profile: Profile;
  workspace: WorkspaceSnapshot;
  onNavigate: (view: AppView) => void;
}

export function DashboardView({ profile, workspace, onNavigate }: DashboardViewProps) {
  const firstName = profile.display_name.trim().split(/\s+/)[0] || profile.display_name;
  const activeProjects = workspace.projects.filter((p) => !p.archived).length;
  const activeAchievements = workspace.achievements.filter((a) => !a.archived).length;
  const activeCertificates = workspace.certificates.filter((c) => !c.archived).length;
  const portfolioCount = workspace.documents.filter((d) => d.doc_type === 'portfolio').length;
  const resumeCount = workspace.documents.filter((d) => d.doc_type === 'resume').length;

  const cards: Array<{
    title: string;
    description: string;
    meta: string;
    cta: string;
    view: AppView;
    icon: typeof BookOpen;
    accent: boolean;
  }> = [
    {
      title: 'Create Portfolio',
      description:
        'Select saved projects, achievements, and certificates to design an editorial A4 portfolio PDF.',
      meta: `${portfolioCount} saved ${portfolioCount === 1 ? 'draft' : 'drafts'} · 6 templates`,
      cta: 'Open Portfolio Builder',
      view: 'portfolio-builder',
      icon: BookOpen,
      accent: true,
    },
    {
      title: 'Create Resume',
      description:
        'Build a concise, scannable A4 resume with your education, user-entered skills, and selected work.',
      meta: `${resumeCount} saved ${resumeCount === 1 ? 'draft' : 'drafts'} · 5 templates`,
      cta: 'Open Resume Builder',
      view: 'resume-builder',
      icon: FileText,
      accent: false,
    },
    {
      title: 'My Projects',
      description:
        'Organize projects, achievements, certificates, and links once so you can reuse them anywhere.',
      meta: `${activeProjects} projects · ${activeAchievements} achievements · ${activeCertificates} certificates`,
      cta: 'Manage My Projects',
      view: 'my-projects',
      icon: FolderKanban,
      accent: false,
    },
  ];

  return (
    <div className="min-h-[calc(100vh-140px)] bg-[#F1F5F9]">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:py-16">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-[#101B3D]">
              Welcome back, {firstName}.
            </h1>
            <p className="mt-1.5 text-sm text-[#64748B]">
              Choose where you would like to start today.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#64748B]">
            <span>{profile.user_category}</span>
            <span aria-hidden="true">·</span>
            <span>{profile.age_band}</span>
          </div>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.view}
                type="button"
                onClick={() => onNavigate(card.view)}
                className="group flex h-full flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-7 text-left transition-all duration-150 hover:border-[#14B8A6] hover:shadow-md cursor-pointer"
              >
                <div>
                  <div
                    className={`inline-flex h-11 w-11 items-center justify-center rounded-lg ${
                      card.accent
                        ? 'bg-[#CCFBF1] text-[#0D9488]'
                        : 'bg-[#F1F5F9] text-[#101B3D]'
                    }`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h2 className="mt-5 font-display text-xl font-semibold text-[#172033]">
                    {card.title}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
                    {card.description}
                  </p>
                </div>

                <div className="mt-8 border-t border-[#E2E8F0] pt-4">
                  <p className="text-xs text-[#94A3B8] tabular-nums">{card.meta}</p>
                  <span className="mt-2.5 inline-flex items-center gap-1.5 text-sm font-medium text-[#0D9488] group-hover:text-[#101B3D] transition-colors">
                    {card.cta}
                    <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
