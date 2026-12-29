import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Archive,
  ArchiveRestore,
  Award,
  CheckCircle2,
  ExternalLink,
  Eye,
  FileText,
  Link2,
  Loader2,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api, type MediaPayload } from '../lib/api.ts';
import {
  CERT_ACCEPT_TYPES,
  PROJECT_MEDIA_ACCEPT_TYPES,
  formatBytes,
  isSafeUrl,
  readFileAsBase64,
} from '../lib/fileUtils.ts';
import type {
  Achievement,
  Certificate,
  Project,
  ProjectLinkType,
  WorkspaceSnapshot,
} from '../types/proflio.ts';
import { AiEnhanceModal } from './AiEnhanceModal.tsx';
import { ConfirmDialog } from './ConfirmDialog.tsx';

type TabKey = 'projects' | 'achievements' | 'certificates' | 'links';

const LINK_TYPES: ProjectLinkType[] = [
  'GitHub',
  'Render',
  'Live website',
  'Project demonstration',
  'YouTube video',
  'Other',
];

interface MyProjectsViewProps {
  workspace: WorkspaceSnapshot;
  onRefresh: () => Promise<void>;
}

export function MyProjectsView({ workspace, onRefresh }: MyProjectsViewProps) {
  const [activeTab, setActiveTab] = useState<TabKey>('projects');
  const [showArchived, setShowArchived] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Project form state
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [projTitle, setProjTitle] = useState('');
  const [projDesc, setProjDesc] = useState('');
  const [projRole, setProjRole] = useState('');
  const [projTech, setProjTech] = useState('');
  const [projCategory, setProjCategory] = useState('');
  const [projYear, setProjYear] = useState('');
  const [projLinks, setProjLinks] = useState<Array<{ label: string; type: ProjectLinkType; url: string }>>([]);
  const [projMedia, setProjMedia] = useState<MediaPayload | null>(null);
  const [projRemoveMedia, setProjRemoveMedia] = useState(false);
  const [projSaving, setProjSaving] = useState(false);

  // Achievement form state
  const [achModalOpen, setAchModalOpen] = useState(false);
  const [editingAch, setEditingAch] = useState<Achievement | null>(null);
  const [achTitle, setAchTitle] = useState('');
  const [achDesc, setAchDesc] = useState('');
  const [achOrg, setAchOrg] = useState('');
  const [achDate, setAchDate] = useState('');
  const [achEvidence, setAchEvidence] = useState('');
  const [achSaving, setAchSaving] = useState(false);

  // Certificate form state
  const [certModalOpen, setCertModalOpen] = useState(false);
  const [editingCert, setEditingCert] = useState<Certificate | null>(null);
  const [certTitle, setCertTitle] = useState('');
  const [certIssuer, setCertIssuer] = useState('');
  const [certDate, setCertDate] = useState('');
  const [certFile, setCertFile] = useState<MediaPayload | null>(null);
  const [certSaving, setCertSaving] = useState(false);

  // Viewing modal
  const [previewItem, setPreviewItem] = useState<{
    title: string;
    subtitle?: string;
    body?: string;
    imageUrl?: string | null;
    pdfUrl?: string | null;
    meta?: string;
    links?: Array<{ label: string; url: string }>;
  } | null>(null);

  // Confirm delete dialog
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'project' | 'achievement' | 'certificate';
    id: string;
    title: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  // AI Enhance modal
  const [aiModal, setAiModal] = useState<{
    open: boolean;
    label: string;
    type: 'project' | 'achievement';
    text: string;
    apply: (val: string) => void;
  }>({ open: false, label: '', type: 'project', text: '', apply: () => {} });

  function notify(type: 'success' | 'error', text: string) {
    setFeedback({ type, text });
    if (type === 'success') {
      window.setTimeout(() => {
        setFeedback((curr) => (curr?.text === text ? null : curr));
      }, 4000);
    }
  }

  function openNewProject() {
    setEditingProject(null);
    setProjTitle('');
    setProjDesc('');
    setProjRole('');
    setProjTech('');
    setProjCategory('');
    setProjYear('');
    setProjLinks([]);
    setProjMedia(null);
    setProjRemoveMedia(false);
    setProjectModalOpen(true);
  }

  function openEditProject(p: Project) {
    setEditingProject(p);
    setProjTitle(p.title);
    setProjDesc(p.description);
    setProjRole(p.role_contribution);
    setProjTech(p.technologies);
    setProjCategory(p.category);
    setProjYear(p.year);
    setProjLinks(p.links.map((l) => ({ label: l.label, type: l.type, url: l.url })));
    setProjMedia(null);
    setProjRemoveMedia(false);
    setProjectModalOpen(true);
  }

  async function handleProjectMediaChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const encoded = await readFileAsBase64(file, PROJECT_MEDIA_ACCEPT_TYPES);
      setProjMedia(encoded);
      setProjRemoveMedia(false);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      e.target.value = '';
    }
  }

  async function handleSaveProject(e: FormEvent) {
    e.preventDefault();
    if (!projTitle.trim()) {
      notify('error', 'Project title is required.');
      return;
    }
    const cleanLinks = projLinks.filter((l) => l.url.trim().length > 0);
    for (const link of cleanLinks) {
      if (!isSafeUrl(link.url.trim())) {
        notify('error', 'All links must start with https:// or http://');
        return;
      }
    }
    setProjSaving(true);
    try {
      const payload = {
        title: projTitle.trim(),
        description: projDesc.trim(),
        role_contribution: projRole.trim(),
        technologies: projTech.trim(),
        category: projCategory.trim(),
        year: projYear.trim(),
        links: cleanLinks.map((l) => ({
          label: l.label.trim() || l.type,
          type: l.type,
          url: l.url.trim(),
        })),
        media: projMedia,
        remove_media: projRemoveMedia,
      };
      if (editingProject) {
        await api.updateProject(editingProject.id, payload);
        notify('success', 'Project updated.');
      } else {
        await api.createProject(payload);
        notify('success', 'Project saved.');
      }
      setProjectModalOpen(false);
      await onRefresh();
    } catch (err) {
      notify('error', (err as Error).message || 'Could not save project.');
    } finally {
      setProjSaving(false);
    }
  }

  function openNewAchievement() {
    setEditingAch(null);
    setAchTitle('');
    setAchDesc('');
    setAchOrg('');
    setAchDate('');
    setAchEvidence('');
    setAchModalOpen(true);
  }

  function openEditAchievement(a: Achievement) {
    setEditingAch(a);
    setAchTitle(a.title);
    setAchDesc(a.description);
    setAchOrg(a.event_organization);
    setAchDate(a.date_year);
    setAchEvidence(a.evidence_url);
    setAchModalOpen(true);
  }

  async function handleSaveAchievement(e: FormEvent) {
    e.preventDefault();
    if (!achTitle.trim()) {
      notify('error', 'Achievement title is required.');
      return;
    }
    if (achEvidence.trim() && !isSafeUrl(achEvidence.trim())) {
      notify('error', 'Evidence link must start with https:// or http://');
      return;
    }
    setAchSaving(true);
    try {
      const payload = {
        title: achTitle.trim(),
        description: achDesc.trim(),
        event_organization: achOrg.trim(),
        date_year: achDate.trim(),
        evidence_url: achEvidence.trim(),
      };
      if (editingAch) {
        await api.updateAchievement(editingAch.id, payload);
        notify('success', 'Achievement updated.');
      } else {
        await api.createAchievement(payload);
        notify('success', 'Achievement saved.');
      }
      setAchModalOpen(false);
      await onRefresh();
    } catch (err) {
      notify('error', (err as Error).message || 'Could not save achievement.');
    } finally {
      setAchSaving(false);
    }
  }

  function openNewCertificate() {
    setEditingCert(null);
    setCertTitle('');
    setCertIssuer('');
    setCertDate('');
    setCertFile(null);
    setCertModalOpen(true);
  }

  function openEditCertificate(c: Certificate) {
    setEditingCert(c);
    setCertTitle(c.title);
    setCertIssuer(c.issuer);
    setCertDate(c.date_year);
    setCertFile(null);
    setCertModalOpen(true);
  }

  async function handleCertFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const encoded = await readFileAsBase64(file, CERT_ACCEPT_TYPES);
      setCertFile(encoded);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      e.target.value = '';
    }
  }

  async function handleSaveCertificate(e: FormEvent) {
    e.preventDefault();
    if (!certTitle.trim() || !certIssuer.trim()) {
      notify('error', 'Certificate title and issuer are required.');
      return;
    }
    if (!editingCert && !certFile) {
      notify('error', 'Please upload a PNG, JPEG, WebP image, or PDF certificate.');
      return;
    }
    setCertSaving(true);
    try {
      if (editingCert) {
        await api.updateCertificate(editingCert.id, {
          title: certTitle.trim(),
          issuer: certIssuer.trim(),
          date_year: certDate.trim(),
          file: certFile,
        });
        notify('success', 'Certificate updated.');
      } else if (certFile) {
        await api.createCertificate({
          title: certTitle.trim(),
          issuer: certIssuer.trim(),
          date_year: certDate.trim(),
          file: certFile,
        });
        notify('success', 'Certificate stored privately.');
      }
      setCertModalOpen(false);
      await onRefresh();
    } catch (err) {
      notify('error', (err as Error).message || 'Could not save certificate.');
    } finally {
      setCertSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.kind === 'project') await api.deleteProject(deleteTarget.id);
      if (deleteTarget.kind === 'achievement') await api.deleteAchievement(deleteTarget.id);
      if (deleteTarget.kind === 'certificate') await api.deleteCertificate(deleteTarget.id);
      setDeleteTarget(null);
      notify('success', 'Entry permanently deleted.');
      await onRefresh();
    } catch (err) {
      notify('error', (err as Error).message || 'Could not delete entry.');
    } finally {
      setDeleting(false);
    }
  }

  async function handleArchiveToggle(
    kind: 'project' | 'achievement' | 'certificate',
    id: string,
    archived: boolean
  ) {
    try {
      if (kind === 'project') await api.archiveProject(id, archived);
      if (kind === 'achievement') await api.archiveAchievement(id, archived);
      if (kind === 'certificate') await api.archiveCertificate(id, archived);
      notify('success', archived ? 'Moved to archive.' : 'Restored from archive.');
      await onRefresh();
    } catch (err) {
      notify('error', (err as Error).message || 'Could not update archive status.');
    }
  }

  const projects = workspace.projects.filter((p) => p.archived === showArchived);
  const achievements = workspace.achievements.filter((a) => a.archived === showArchived);
  const certificates = workspace.certificates.filter((c) => c.archived === showArchived);
  const allLinks = workspace.projects.flatMap((p) =>
    p.links.map((l) => ({ ...l, projectTitle: p.title, archived: p.archived }))
  );
  const filteredLinks = allLinks.filter((l) => l.archived === showArchived);

  return (
    <div className="min-h-[calc(100vh-140px)] bg-[#F1F5F9]">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-[#101B3D]">
              My Projects
            </h1>
            <p className="mt-1 text-sm text-[#64748B]">
              Manage projects, achievements, private certificates, and links in one place. You explicitly choose which items appear in each portfolio or resume.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {activeTab === 'projects' || activeTab === 'links' ? (
              <button
                type="button"
                onClick={openNewProject}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#14B8A6] px-4 py-2 text-sm font-medium text-white hover:bg-[#0D9488] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4" />
                Add Project
              </button>
            ) : null}
            {activeTab === 'achievements' ? (
              <button
                type="button"
                onClick={openNewAchievement}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#14B8A6] px-4 py-2 text-sm font-medium text-white hover:bg-[#0D9488] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4" />
                Add Achievement
              </button>
            ) : null}
            {activeTab === 'certificates' ? (
              <button
                type="button"
                onClick={openNewCertificate}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#14B8A6] px-4 py-2 text-sm font-medium text-white hover:bg-[#0D9488] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4" />
                Upload Certificate
              </button>
            ) : null}
          </div>
        </div>

        {feedback ? (
          <div
            role={feedback.type === 'error' ? 'alert' : 'status'}
            className={`mt-5 flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${
              feedback.type === 'success'
                ? 'border-[#16A34A]/30 bg-[#16A34A]/5 text-[#16A34A]'
                : 'border-[#DC2626]/30 bg-[#DC2626]/5 text-[#DC2626]'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedback.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 hover:bg-black/5"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex flex-wrap rounded-lg bg-white p-1 border border-[#E2E8F0]">
            {(
              [
                { key: 'projects', label: 'Projects', count: projects.length },
                { key: 'achievements', label: 'Achievements', count: achievements.length },
                { key: 'certificates', label: 'Certificates', count: certificates.length },
                { key: 'links', label: 'Links', count: filteredLinks.length },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  activeTab === tab.key
                    ? 'bg-[#101B3D] text-white'
                    : 'text-[#64748B] hover:text-[#172033]'
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowArchived((prev) => !prev)}
            className="inline-flex items-center gap-1.5 self-start rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-medium text-[#64748B] hover:text-[#101B3D] transition-colors whitespace-nowrap shrink-0"
          >
            {showArchived ? <ArchiveRestore className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
            {showArchived ? 'Viewing Archived' : 'Show Archived'}
          </button>
        </div>

        {/* PROJECTS TAB */}
        {activeTab === 'projects' ? (
          <div className="mt-6">
            {projects.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-white p-12 text-center">
                <FileText className="mx-auto h-7 w-7 text-[#94A3B8]" />
                <h2 className="mt-3 font-display text-base font-semibold text-[#172033]">
                  {showArchived ? 'No archived projects' : 'No projects yet'}
                </h2>
                <p className="mt-1 text-sm text-[#64748B]">
                  {showArchived
                    ? 'Projects you archive will appear here.'
                    : 'Add written-only, link-only, or combined projects to reuse across portfolios and resumes.'}
                </p>
                {!showArchived ? (
                  <button
                    type="button"
                    onClick={openNewProject}
                    className="mt-5 rounded-lg bg-[#101B3D] px-4 py-2 text-sm font-medium text-white hover:bg-[#172554] transition-colors"
                  >
                    Add Your First Project
                  </button>
                ) : null}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {projects.map((p) => (
                  <article
                    key={p.id}
                    className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-5"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="font-display text-lg font-semibold text-[#172033]">
                          {p.title}
                        </h3>
                        {p.year ? (
                          <span className="text-xs text-[#94A3B8] tabular-nums shrink-0">{p.year}</span>
                        ) : null}
                      </div>
                      {(p.category || p.role_contribution) ? (
                        <p className="mt-1 text-xs text-[#64748B]">
                          {[p.category, p.role_contribution].filter(Boolean).join(' · ')}
                        </p>
                      ) : null}
                      {p.description ? (
                        <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-[#172033]/85">
                          {p.description}
                        </p>
                      ) : (
                        <p className="mt-3 text-xs italic text-[#94A3B8]">Link-only entry</p>
                      )}
                      {p.technologies ? (
                        <p className="mt-2.5 text-xs text-[#64748B]">{p.technologies}</p>
                      ) : null}
                      {p.links.length > 0 ? (
                        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                          {p.links.map((link) =>
                            isSafeUrl(link.url) ? (
                              <a
                                key={link.id}
                                href={link.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-medium text-[#0D9488] hover:text-[#101B3D]"
                              >
                                <ExternalLink className="h-3 w-3" />
                                {link.label || link.type}
                              </a>
                            ) : null
                          )}
                        </div>
                      ) : null}
                    </div>
                    <div className="mt-5 flex items-center justify-end gap-2 border-t border-[#E2E8F0] pt-3.5">
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewItem({
                            title: p.title,
                            subtitle: [p.category, p.role_contribution, p.year].filter(Boolean).join(' · '),
                            body: p.description,
                            meta: p.technologies ? `Technologies: ${p.technologies}` : undefined,
                            imageUrl: p.media_signed_url,
                            links: p.links.map((l) => ({ label: l.label || l.type, url: l.url })),
                          })
                        }
                        className="rounded-md p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#101B3D]"
                        aria-label={`View ${p.title}`}
                        title="View details"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditProject(p)}
                        className="rounded-md p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#101B3D]"
                        aria-label={`Edit ${p.title}`}
                        title="Edit"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleArchiveToggle('project', p.id, !p.archived)}
                        className="rounded-md p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#101B3D]"
                        aria-label={p.archived ? `Unarchive ${p.title}` : `Archive ${p.title}`}
                        title={p.archived ? 'Restore' : 'Archive'}
                      >
                        {p.archived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ kind: 'project', id: p.id, title: p.title })}
                        className="rounded-md p-1.5 text-[#64748B] hover:bg-[#DC2626]/10 hover:text-[#DC2626]"
                        aria-label={`Delete ${p.title}`}
                        title="Delete"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {/* ACHIEVEMENTS TAB */}
        {activeTab === 'achievements' ? (
          <div className="mt-6">
            {achievements.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-white p-12 text-center">
                <Award className="mx-auto h-7 w-7 text-[#94A3B8]" />
                <h2 className="mt-3 font-display text-base font-semibold text-[#172033]">
                  {showArchived ? 'No archived achievements' : 'No achievements yet'}
                </h2>
                <p className="mt-1 text-sm text-[#64748B]">
                  Record competitions, awards, honors, or milestones with optional evidence links.
                </p>
                {!showArchived ? (
                  <button
                    type="button"
                    onClick={openNewAchievement}
                    className="mt-5 rounded-lg bg-[#101B3D] px-4 py-2 text-sm font-medium text-white hover:bg-[#172554]"
                  >
                    Add Achievement
                  </button>
                ) : null}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {achievements.map((a) => (
                  <article
                    key={a.id}
                    className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-5"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="font-display text-lg font-semibold text-[#172033]">
                          {a.title}
                        </h3>
                        {a.date_year ? (
                          <span className="text-xs text-[#94A3B8] tabular-nums shrink-0">{a.date_year}</span>
                        ) : null}
                      </div>
                      {a.event_organization ? (
                        <p className="mt-1 text-xs text-[#64748B]">{a.event_organization}</p>
                      ) : null}
                      {a.description ? (
                        <p className="mt-3 text-sm leading-relaxed text-[#172033]/85">
                          {a.description}
                        </p>
                      ) : null}
                      {a.evidence_url && isSafeUrl(a.evidence_url) ? (
                        <a
                          href={a.evidence_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-[#0D9488] hover:text-[#101B3D]"
                        >
                          <ExternalLink className="h-3 w-3" />
                          View Evidence
                        </a>
                      ) : null}
                    </div>
                    <div className="mt-5 flex items-center justify-end gap-2 border-t border-[#E2E8F0] pt-3.5">
                      <button
                        type="button"
                        onClick={() => openEditAchievement(a)}
                        className="rounded-md p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#101B3D]"
                        aria-label={`Edit ${a.title}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleArchiveToggle('achievement', a.id, !a.archived)}
                        className="rounded-md p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#101B3D]"
                        aria-label={a.archived ? `Unarchive ${a.title}` : `Archive ${a.title}`}
                      >
                        {a.archived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ kind: 'achievement', id: a.id, title: a.title })}
                        className="rounded-md p-1.5 text-[#64748B] hover:bg-[#DC2626]/10 hover:text-[#DC2626]"
                        aria-label={`Delete ${a.title}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {/* CERTIFICATES TAB */}
        {activeTab === 'certificates' ? (
          <div className="mt-6">
            {certificates.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-white p-12 text-center">
                <Upload className="mx-auto h-7 w-7 text-[#94A3B8]" />
                <h2 className="mt-3 font-display text-base font-semibold text-[#172033]">
                  {showArchived ? 'No archived certificates' : 'No certificates uploaded'}
                </h2>
                <p className="mt-1 text-sm text-[#64748B]">
                  Certificate files (PNG, JPEG, WebP, or PDF up to 5 MB) are stored privately and accessed only via expiring signed links.
                </p>
                {!showArchived ? (
                  <button
                    type="button"
                    onClick={openNewCertificate}
                    className="mt-5 rounded-lg bg-[#101B3D] px-4 py-2 text-sm font-medium text-white hover:bg-[#172554]"
                  >
                    Upload Certificate
                  </button>
                ) : null}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {certificates.map((c) => (
                  <article
                    key={c.id}
                    className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-5"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="font-display text-lg font-semibold text-[#172033]">
                          {c.title}
                        </h3>
                        {c.date_year ? (
                          <span className="text-xs text-[#94A3B8] tabular-nums shrink-0">{c.date_year}</span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs text-[#64748B]">
                        Issued by {c.issuer} · Private storage · {formatBytes(c.file_size)}
                      </p>
                      <p className="mt-2 truncate font-mono text-xs text-[#94A3B8]">
                        {c.original_filename}
                      </p>
                    </div>
                    <div className="mt-5 flex items-center justify-between border-t border-[#E2E8F0] pt-3.5">
                      {c.signed_url ? (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewItem({
                              title: c.title,
                              subtitle: `Issued by ${c.issuer}${c.date_year ? ` · ${c.date_year}` : ''}`,
                              imageUrl: c.mime_type.startsWith('image/') ? c.signed_url : null,
                              pdfUrl: c.mime_type === 'application/pdf' ? c.signed_url : null,
                            })
                          }
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0D9488] hover:text-[#101B3D]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View File
                        </button>
                      ) : <span />}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditCertificate(c)}
                          className="rounded-md p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#101B3D]"
                          aria-label={`Edit ${c.title}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleArchiveToggle('certificate', c.id, !c.archived)}
                          className="rounded-md p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#101B3D]"
                          aria-label={c.archived ? `Unarchive ${c.title}` : `Archive ${c.title}`}
                        >
                          {c.archived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ kind: 'certificate', id: c.id, title: c.title })}
                          className="rounded-md p-1.5 text-[#64748B] hover:bg-[#DC2626]/10 hover:text-[#DC2626]"
                          aria-label={`Delete ${c.title}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {/* LINKS TAB */}
        {activeTab === 'links' ? (
          <div className="mt-6">
            {filteredLinks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-white p-12 text-center">
                <Link2 className="mx-auto h-7 w-7 text-[#94A3B8]" />
                <h2 className="mt-3 font-display text-base font-semibold text-[#172033]">
                  No project links yet
                </h2>
                <p className="mt-1 text-sm text-[#64748B]">
                  Add GitHub, Render, Live website, demonstration, or YouTube links inside any project.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-xs font-medium text-[#64748B]">
                      <th className="px-5 py-3">Label</th>
                      <th className="px-5 py-3">Type</th>
                      <th className="px-5 py-3">Project</th>
                      <th className="px-5 py-3 text-right">URL</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {filteredLinks.map((link) => (
                      <tr key={link.id} className="hover:bg-[#F8FAFC]">
                        <td className="px-5 py-3 font-medium text-[#172033]">{link.label || link.type}</td>
                        <td className="px-5 py-3 text-[#64748B]">{link.type}</td>
                        <td className="px-5 py-3 text-[#64748B]">{link.projectTitle}</td>
                        <td className="px-5 py-3 text-right">
                          {isSafeUrl(link.url) ? (
                            <a
                              href={link.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#0D9488] hover:text-[#101B3D]"
                            >
                              Open
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : (
                            <span className="text-xs text-[#94A3B8]">Invalid URL</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : null}
      </div>

      {/* PROJECT MODAL */}
      {projectModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#101B3D]/50 px-4 py-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="project-modal-title"
        >
          <form
            onSubmit={handleSaveProject}
            className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
              <h2 id="project-modal-title" className="font-display text-lg font-semibold text-[#101B3D]">
                {editingProject ? 'Edit Project' : 'Add Project'}
              </h2>
              <button
                type="button"
                onClick={() => setProjectModalOpen(false)}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-y-auto px-6 py-5 space-y-4">
              <div>
                <label htmlFor="proj-title" className="block text-sm font-medium text-[#172033]">
                  Project Title <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="proj-title"
                  type="text"
                  required
                  value={projTitle}
                  onChange={(e) => setProjTitle(e.target.value)}
                  placeholder="e.g. Campus Transit Tracker"
                  className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] px-3.5 py-2 text-sm focus:border-[#14B8A6] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="proj-category" className="block text-sm font-medium text-[#172033]">
                    Category
                  </label>
                  <input
                    id="proj-category"
                    type="text"
                    value={projCategory}
                    onChange={(e) => setProjCategory(e.target.value)}
                    placeholder="Web App, Research..."
                    className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] px-3.5 py-2 text-sm focus:border-[#14B8A6] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="proj-role" className="block text-sm font-medium text-[#172033]">
                    Role / Contribution
                  </label>
                  <input
                    id="proj-role"
                    type="text"
                    value={projRole}
                    onChange={(e) => setProjRole(e.target.value)}
                    placeholder="Solo Builder, Lead..."
                    className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] px-3.5 py-2 text-sm focus:border-[#14B8A6] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="proj-year" className="block text-sm font-medium text-[#172033]">
                    Year
                  </label>
                  <input
                    id="proj-year"
                    type="text"
                    value={projYear}
                    onChange={(e) => setProjYear(e.target.value)}
                    placeholder="2026"
                    className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] px-3.5 py-2 text-sm tabular-nums focus:border-[#14B8A6] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="proj-desc" className="block text-sm font-medium text-[#172033]">
                    Description (optional for link-only entries)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setAiModal({
                        open: true,
                        label: 'Project Description',
                        type: 'project',
                        text: projDesc,
                        apply: (val) => setProjDesc(val),
                      })
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#0D9488] hover:text-[#101B3D]"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Polish with AI
                  </button>
                </div>
                <textarea
                  id="proj-desc"
                  rows={4}
                  value={projDesc}
                  onChange={(e) => setProjDesc(e.target.value)}
                  placeholder="Describe what you built, the problem it solved, and your contribution."
                  className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] px-3.5 py-2 text-sm leading-relaxed focus:border-[#14B8A6] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="proj-tech" className="block text-sm font-medium text-[#172033]">
                  Technologies / Tools (optional)
                </label>
                <input
                  id="proj-tech"
                  type="text"
                  value={projTech}
                  onChange={(e) => setProjTech(e.target.value)}
                  placeholder="e.g. TypeScript, React, Python"
                  className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] px-3.5 py-2 text-sm focus:border-[#14B8A6] focus:outline-none"
                />
              </div>

              {/* Links */}
              <div className="border-t border-[#E2E8F0] pt-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-[#172033]">Project Links (optional)</span>
                  <button
                    type="button"
                    onClick={() =>
                      setProjLinks((prev) => [...prev, { label: '', type: 'GitHub', url: '' }])
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#0D9488] hover:text-[#101B3D]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Link
                  </button>
                </div>
                <div className="mt-2.5 space-y-2.5">
                  {projLinks.map((link, idx) => (
                    <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                      <select
                        aria-label="Link type"
                        value={link.type}
                        onChange={(e) =>
                          setProjLinks((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, type: e.target.value as ProjectLinkType } : item
                            )
                          )
                        }
                        className="rounded-lg border border-[#E2E8F0] px-2.5 py-2 text-xs sm:col-span-3"
                      >
                        {LINK_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        aria-label="Link label"
                        value={link.label}
                        onChange={(e) =>
                          setProjLinks((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item))
                          )
                        }
                        placeholder="Label (optional)"
                        className="rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs sm:col-span-3"
                      />
                      <input
                        type="url"
                        aria-label="Link URL"
                        value={link.url}
                        onChange={(e) =>
                          setProjLinks((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, url: e.target.value } : item))
                          )
                        }
                        placeholder="https://..."
                        className="rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs sm:col-span-5"
                      />
                      <button
                        type="button"
                        onClick={() => setProjLinks((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label="Remove link"
                        className="inline-flex items-center justify-center rounded-lg border border-[#E2E8F0] text-[#64748B] hover:text-[#DC2626] sm:col-span-1"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Optional Project Media */}
              <div className="border-t border-[#E2E8F0] pt-4">
                <label className="block text-sm font-medium text-[#172033]">
                  Project Image (optional · PNG, JPEG, WebP up to 5 MB)
                </label>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-xs font-medium text-[#172033] hover:bg-[#F1F5F9]">
                    <Upload className="h-3.5 w-3.5" />
                    {projMedia ? projMedia.original_filename : 'Choose Image'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleProjectMediaChange}
                      className="sr-only"
                    />
                  </label>
                  {editingProject?.media_original_name && !projRemoveMedia && !projMedia ? (
                    <div className="flex items-center gap-2 text-xs text-[#64748B]">
                      <span>Current: {editingProject.media_original_name}</span>
                      <button
                        type="button"
                        onClick={() => setProjRemoveMedia(true)}
                        className="text-[#DC2626] hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-[#E2E8F0] bg-[#F8FAFC] px-6 py-4">
              <button
                type="button"
                onClick={() => setProjectModalOpen(false)}
                className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-medium text-[#172033] hover:bg-[#F1F5F9]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={projSaving}
                className="inline-flex items-center gap-2 rounded-lg bg-[#101B3D] px-4 py-2 text-sm font-medium text-white hover:bg-[#172554] disabled:opacity-60"
              >
                {projSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {editingProject ? 'Save Changes' : 'Save Project'}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* ACHIEVEMENT MODAL */}
      {achModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#101B3D]/50 px-4 py-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ach-modal-title"
        >
          <form
            onSubmit={handleSaveAchievement}
            className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
              <h2 id="ach-modal-title" className="font-display text-lg font-semibold text-[#101B3D]">
                {editingAch ? 'Edit Achievement' : 'Add Achievement'}
              </h2>
              <button
                type="button"
                onClick={() => setAchModalOpen(false)}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="overflow-y-auto px-6 py-5 space-y-4">
              <div>
                <label htmlFor="ach-title" className="block text-sm font-medium text-[#172033]">
                  Title <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="ach-title"
                  type="text"
                  required
                  value={achTitle}
                  onChange={(e) => setAchTitle(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] px-3.5 py-2 text-sm focus:border-[#14B8A6] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="ach-org" className="block text-sm font-medium text-[#172033]">
                    Event / Organization
                  </label>
                  <input
                    id="ach-org"
                    type="text"
                    value={achOrg}
                    onChange={(e) => setAchOrg(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] px-3.5 py-2 text-sm focus:border-[#14B8A6] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="ach-date" className="block text-sm font-medium text-[#172033]">
                    Date / Year
                  </label>
                  <input
                    id="ach-date"
                    type="text"
                    value={achDate}
                    onChange={(e) => setAchDate(e.target.value)}
                    placeholder="2026"
                    className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] px-3.5 py-2 text-sm tabular-nums focus:border-[#14B8A6] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="ach-desc" className="block text-sm font-medium text-[#172033]">
                    Description
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setAiModal({
                        open: true,
                        label: 'Achievement Description',
                        type: 'achievement',
                        text: achDesc,
                        apply: (val) => setAchDesc(val),
                      })
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#0D9488] hover:text-[#101B3D]"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Polish with AI
                  </button>
                </div>
                <textarea
                  id="ach-desc"
                  rows={3}
                  value={achDesc}
                  onChange={(e) => setAchDesc(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] px-3.5 py-2 text-sm focus:border-[#14B8A6] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="ach-url" className="block text-sm font-medium text-[#172033]">
                  Evidence Link (optional)
                </label>
                <input
                  id="ach-url"
                  type="url"
                  value={achEvidence}
                  onChange={(e) => setAchEvidence(e.target.value)}
                  placeholder="https://..."
                  className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] px-3.5 py-2 text-sm focus:border-[#14B8A6] focus:outline-none"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 border-t border-[#E2E8F0] bg-[#F8FAFC] px-6 py-4">
              <button
                type="button"
                onClick={() => setAchModalOpen(false)}
                className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-medium text-[#172033]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={achSaving}
                className="inline-flex items-center gap-2 rounded-lg bg-[#101B3D] px-4 py-2 text-sm font-medium text-white hover:bg-[#172554] disabled:opacity-60"
              >
                {achSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Save Achievement
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* CERTIFICATE MODAL */}
      {certModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#101B3D]/50 px-4 py-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cert-modal-title"
        >
          <form
            onSubmit={handleSaveCertificate}
            className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
              <h2 id="cert-modal-title" className="font-display text-lg font-semibold text-[#101B3D]">
                {editingCert ? 'Edit Certificate' : 'Upload Certificate'}
              </h2>
              <button
                type="button"
                onClick={() => setCertModalOpen(false)}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="overflow-y-auto px-6 py-5 space-y-4">
              <div>
                <label htmlFor="cert-title" className="block text-sm font-medium text-[#172033]">
                  Certificate Title <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  id="cert-title"
                  type="text"
                  required
                  value={certTitle}
                  onChange={(e) => setCertTitle(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] px-3.5 py-2 text-sm focus:border-[#14B8A6] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="cert-issuer" className="block text-sm font-medium text-[#172033]">
                    Issuer <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="cert-issuer"
                    type="text"
                    required
                    value={certIssuer}
                    onChange={(e) => setCertIssuer(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] px-3.5 py-2 text-sm focus:border-[#14B8A6] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="cert-date" className="block text-sm font-medium text-[#172033]">
                    Date / Year
                  </label>
                  <input
                    id="cert-date"
                    type="text"
                    value={certDate}
                    onChange={(e) => setCertDate(e.target.value)}
                    placeholder="2026"
                    className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] px-3.5 py-2 text-sm tabular-nums focus:border-[#14B8A6] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-[#172033]">
                  Certificate File {editingCert ? '(leave blank to keep current)' : '*'}{' '}
                </label>
                <label className="mt-1.5 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-6 text-sm text-[#64748B] hover:border-[#14B8A6] hover:text-[#101B3D]">
                  <Upload className="h-4 w-4" />
                  <span>
                    {certFile
                      ? certFile.original_filename
                      : 'Choose PNG, JPEG, WebP, or PDF (max 5 MB)'}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,application/pdf"
                    onChange={handleCertFileChange}
                    className="sr-only"
                  />
                </label>
                <p className="mt-1.5 text-xs text-[#94A3B8]">
                  Files are stored privately and served only through expiring signed links.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 border-t border-[#E2E8F0] bg-[#F8FAFC] px-6 py-4">
              <button
                type="button"
                onClick={() => setCertModalOpen(false)}
                className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-medium text-[#172033]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={certSaving}
                className="inline-flex items-center gap-2 rounded-lg bg-[#101B3D] px-4 py-2 text-sm font-medium text-white hover:bg-[#172554] disabled:opacity-60"
              >
                {certSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Save Certificate
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* PREVIEW MODAL */}
      {previewItem ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#101B3D]/60 px-4 py-6"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xl">
            <div className="flex items-start justify-between border-b border-[#E2E8F0] px-6 py-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#101B3D]">{previewItem.title}</h2>
                {previewItem.subtitle ? (
                  <p className="mt-0.5 text-xs text-[#64748B]">{previewItem.subtitle}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                aria-label="Close preview"
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="overflow-y-auto px-6 py-5 space-y-4">
              {previewItem.body ? (
                <p className="text-sm leading-relaxed text-[#172033] whitespace-pre-wrap">
                  {previewItem.body}
                </p>
              ) : null}
              {previewItem.meta ? (
                <p className="text-xs text-[#64748B]">{previewItem.meta}</p>
              ) : null}
              {previewItem.imageUrl ? (
                <img
                  src={previewItem.imageUrl}
                  alt={previewItem.title}
                  className="max-h-[420px] w-full rounded-lg border border-[#E2E8F0] object-contain bg-[#F8FAFC]"
                />
              ) : null}
              {previewItem.pdfUrl ? (
                <div className="space-y-3">
                  <iframe
                    src={previewItem.pdfUrl}
                    title={previewItem.title}
                    className="h-[420px] w-full rounded-lg border border-[#E2E8F0]"
                  />
                  <a
                    href={previewItem.pdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0D9488] hover:text-[#101B3D]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open PDF in new tab
                  </a>
                </div>
              ) : null}
              {previewItem.links && previewItem.links.length > 0 ? (
                <div className="flex flex-wrap gap-3 border-t border-[#E2E8F0] pt-3">
                  {previewItem.links.map((l, idx) =>
                    isSafeUrl(l.url) ? (
                      <a
                        key={idx}
                        href={l.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0D9488] hover:text-[#101B3D]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        {l.label}
                      </a>
                    ) : null
                  )}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.title || 'entry'}?`}
        description="This permanently removes this record and any associated private file. Documents that reference it will omit it from future PDF exports."
        confirmLabel="Delete Permanently"
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <AiEnhanceModal
        open={aiModal.open}
        fieldLabel={aiModal.label}
        fieldType={aiModal.type}
        originalText={aiModal.text}
        onApply={aiModal.apply}
        onClose={() => setAiModal((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
