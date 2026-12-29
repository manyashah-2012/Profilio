import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Download,
  ExternalLink,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { isSafeUrl } from '../lib/fileUtils.ts';
import { generatePortfolioPdf } from '../lib/pdfEngine.ts';
import type {
  PortfolioPayload,
  PortfolioSectionKey,
  PortfolioTemplate,
  Profile,
  SavedDocument,
  WorkspaceSnapshot,
} from '../types/proflio.ts';
import { AiEnhanceModal } from './AiEnhanceModal.tsx';
import { ConfirmDialog } from './ConfirmDialog.tsx';

const PORTFOLIO_TEMPLATES: PortfolioTemplate[] = [
  'Modern Minimal',
  'Professional Classic',
  'Creative Portfolio',
  'Student Portfolio',
  'Developer Portfolio',
  'Project Showcase',
];

const SECTION_LABELS: Record<PortfolioSectionKey, string> = {
  about: 'About Yourself',
  projects: 'Selected Projects',
  achievements: 'Achievements',
  certificates: 'Certificates',
};

function defaultTemplateForCategory(category: Profile['user_category']): PortfolioTemplate {
  if (category === 'Student') return 'Student Portfolio';
  if (category === 'Developer') return 'Developer Portfolio';
  if (category === 'Professional') return 'Professional Classic';
  return 'Modern Minimal';
}

function defaultPayload(profile: Profile): PortfolioPayload {
  return {
    display_name: profile.display_name,
    tagline:
      profile.user_category === 'Student'
        ? 'Student Portfolio'
        : profile.user_category === 'Developer'
          ? 'Software Developer'
          : '',
    about_text: '',
    include_email: false,
    contact_phone: '',
    contact_location: '',
    contact_website: '',
    contact_linkedin: '',
    contact_github: '',
    // Never auto-include all saved entries; user explicitly chooses
    selected_project_ids: [],
    selected_achievement_ids: [],
    selected_certificate_ids: [],
    section_order: ['about', 'projects', 'achievements', 'certificates'],
    include_certificate_images: false,
  };
}

interface PortfolioBuilderProps {
  profile: Profile;
  workspace: WorkspaceSnapshot;
  onRefresh: () => Promise<void>;
  onBack: () => void;
}

export function PortfolioBuilder({ profile, workspace, onRefresh, onBack }: PortfolioBuilderProps) {
  const savedPortfolios = useMemo(
    () => workspace.documents.filter((d) => d.doc_type === 'portfolio'),
    [workspace.documents]
  );

  const [docId, setDocId] = useState<string | undefined>(undefined);
  const [title, setTitle] = useState(`${profile.display_name} Portfolio`);
  const [template, setTemplate] = useState<PortfolioTemplate>(() =>
    defaultTemplateForCategory(profile.user_category)
  );
  const [payload, setPayload] = useState<PortfolioPayload>(() => defaultPayload(profile));
  const [saveStatus, setSaveStatus] = useState<'idle' | 'dirty' | 'saving' | 'saved' | 'error'>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [aiOpen, setAiOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const initializedRef = useRef(false);

  const activeProjects = useMemo(
    () => workspace.projects.filter((p) => !p.archived),
    [workspace.projects]
  );
  const activeAchievements = useMemo(
    () => workspace.achievements.filter((a) => !a.archived),
    [workspace.achievements]
  );
  const activeCertificates = useMemo(
    () => workspace.certificates.filter((c) => !c.archived),
    [workspace.certificates]
  );

  // Load most recent draft once if available
  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    const latest = savedPortfolios[0];
    if (latest) {
      loadDraft(latest);
    }
  }, [savedPortfolios]);

  function loadDraft(doc: SavedDocument) {
    setDocId(doc.id);
    setTitle(doc.title);
    setTemplate(doc.template as PortfolioTemplate);
    setPayload({
      ...defaultPayload(profile),
      ...(doc.payload as PortfolioPayload),
    });
    setSaveStatus('saved');
    setSaveError(null);
  }

  function startNewDraft() {
    setDocId(undefined);
    setTitle(`Portfolio Draft ${savedPortfolios.length + 1}`);
    setTemplate(defaultTemplateForCategory(profile.user_category));
    setPayload(defaultPayload(profile));
    setSaveStatus('idle');
    setSaveError(null);
  }

  function updatePayload<K extends keyof PortfolioPayload>(key: K, value: PortfolioPayload[K]) {
    setPayload((prev) => ({ ...prev, [key]: value }));
    setSaveStatus('dirty');
  }

  function toggleSelection(
    key: 'selected_project_ids' | 'selected_achievement_ids' | 'selected_certificate_ids',
    id: string
  ) {
    setPayload((prev) => {
      const current = prev[key];
      const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
      return { ...prev, [key]: next };
    });
    setSaveStatus('dirty');
  }

  function moveSection(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= payload.section_order.length) return;
    const next = [...payload.section_order];
    [next[index], next[target]] = [next[target], next[index]];
    updatePayload('section_order', next);
  }

  async function saveDraft(manual = false) {
    setSaveStatus('saving');
    setSaveError(null);
    try {
      const res = await api.saveDocument({
        id: docId,
        doc_type: 'portfolio',
        title: title.trim() || `${profile.display_name} Portfolio`,
        template,
        payload,
      });
      setDocId(res.document.id);
      setSaveStatus('saved');
      if (manual) {
        await onRefresh();
      }
    } catch (err) {
      setSaveStatus('error');
      setSaveError((err as Error).message || 'Could not save draft.');
    }
  }

  // Debounced autosave
  useEffect(() => {
    if (saveStatus !== 'dirty') return;
    const timer = window.setTimeout(() => {
      void saveDraft(false);
    }, 1200);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saveStatus, title, template, payload]);

  async function handleExportPdf() {
    setExporting(true);
    setSaveError(null);
    try {
      await generatePortfolioPdf({
        template,
        payload,
        accountEmail: profile.email,
        projects: workspace.projects,
        achievements: workspace.achievements,
        certificates: workspace.certificates,
        title,
      });
    } catch {
      setSaveError('PDF generation encountered an issue. Please try again.');
    } finally {
      setExporting(false);
    }
  }

  async function handleDeleteDraft() {
    if (!docId) return;
    setDeleting(true);
    try {
      await api.deleteDocument(docId);
      setConfirmDeleteOpen(false);
      await onRefresh();
      startNewDraft();
    } catch (err) {
      setSaveError((err as Error).message || 'Could not delete draft.');
      setConfirmDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  }

  const selectedProjects = payload.selected_project_ids
    .map((id) => workspace.projects.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));
  const selectedAchievements = payload.selected_achievement_ids
    .map((id) => workspace.achievements.find((a) => a.id === id))
    .filter((a): a is NonNullable<typeof a> => Boolean(a));
  const selectedCertificates = payload.selected_certificate_ids
    .map((id) => workspace.certificates.find((c) => c.id === id))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));

  const isDarkBanner = template === 'Creative Portfolio' || template === 'Developer Portfolio';
  const isSoftBanner = template === 'Student Portfolio';
  const isSerif = template === 'Professional Classic';

  return (
    <div className="min-h-[calc(100vh-140px)] bg-[#F1F5F9]">
      {/* Builder Toolbar */}
      <div className="border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#101B3D]"
              aria-label="Back to Dashboard"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <input
              type="text"
              aria-label="Portfolio document title"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setSaveStatus('dirty');
              }}
              className="w-48 sm:w-64 rounded-md border border-transparent bg-transparent px-2 py-1 font-display text-base font-semibold text-[#101B3D] hover:border-[#E2E8F0] focus:border-[#14B8A6] focus:bg-white focus:outline-none truncate"
            />
            <span className="hidden sm:inline text-xs text-[#64748B] whitespace-nowrap">
              {saveStatus === 'saving'
                ? 'Saving...'
                : saveStatus === 'saved'
                  ? 'Saved'
                  : saveStatus === 'dirty'
                    ? 'Unsaved changes'
                    : saveStatus === 'error'
                      ? 'Save failed'
                      : 'Draft'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {savedPortfolios.length > 0 ? (
              <select
                aria-label="Switch saved portfolio"
                value={docId || ''}
                onChange={(e) => {
                  const found = savedPortfolios.find((d) => d.id === e.target.value);
                  if (found) loadDraft(found);
                }}
                className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 text-xs text-[#172033]"
              >
                <option value="" disabled>
                  Saved drafts ({savedPortfolios.length})
                </option>
                {savedPortfolios.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </select>
            ) : null}
            <button
              type="button"
              onClick={startNewDraft}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#172033] hover:bg-[#F8FAFC] whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              New
            </button>
            <button
              type="button"
              onClick={() => void saveDraft(true)}
              disabled={saveStatus === 'saving'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#172033] hover:bg-[#F8FAFC] whitespace-nowrap shrink-0"
            >
              <Save className="h-3.5 w-3.5" />
              Save
            </button>
            {docId ? (
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                aria-label="Delete draft"
                className="rounded-lg border border-[#E2E8F0] bg-white p-2 text-[#64748B] hover:border-[#DC2626]/40 hover:text-[#DC2626]"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => void handleExportPdf()}
              disabled={exporting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#14B8A6] px-4 py-2 text-xs font-medium text-white hover:bg-[#0D9488] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
              Export A4 PDF
            </button>
          </div>
        </div>
      </div>

      {saveError ? (
        <div className="mx-auto max-w-7xl px-4 pt-4 sm:px-6">
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/5 px-4 py-2.5 text-sm text-[#DC2626]"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{saveError}</span>
          </div>
        </div>
      ) : null}

      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12">
        {/* LEFT EDITOR */}
        <div className="space-y-5 lg:col-span-5">
          {/* Template Picker */}
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5">
            <h2 className="font-display text-sm font-semibold text-[#101B3D]">Template</h2>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {PORTFOLIO_TEMPLATES.map((tpl) => {
                const active = template === tpl;
                return (
                  <button
                    key={tpl}
                    type="button"
                    onClick={() => {
                      setTemplate(tpl);
                      setSaveStatus('dirty');
                    }}
                    className={`rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${
                      active
                        ? 'border-[#14B8A6] bg-[#CCFBF1]/40 text-[#101B3D]'
                        : 'border-[#E2E8F0] text-[#64748B] hover:text-[#172033]'
                    }`}
                  >
                    {tpl}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Identity & Privacy */}
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3.5">
            <h2 className="font-display text-sm font-semibold text-[#101B3D]">Identity & Contact</h2>
            <div>
              <label htmlFor="pf-name" className="block text-xs font-medium text-[#64748B]">
                Display Name
              </label>
              <input
                id="pf-name"
                type="text"
                value={payload.display_name}
                onChange={(e) => updatePayload('display_name', e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#14B8A6] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="pf-tagline" className="block text-xs font-medium text-[#64748B]">
                Subtitle / Role
              </label>
              <input
                id="pf-tagline"
                type="text"
                value={payload.tagline}
                onChange={(e) => updatePayload('tagline', e.target.value)}
                placeholder="e.g. Computer Science Student · Builder"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#14B8A6] focus:outline-none"
              />
            </div>
            <label className="flex items-start gap-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#172033] cursor-pointer">
              <input
                type="checkbox"
                checked={payload.include_email}
                onChange={(e) => updatePayload('include_email', e.target.checked)}
                className="mt-0.5 accent-[#14B8A6]"
              />
              <span>
                Include my account email ({profile.email}) on the exported PDF
                <span className="block text-[#64748B]">Excluded by default for privacy.</span>
              </span>
            </label>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                aria-label="Optional location"
                value={payload.contact_location}
                onChange={(e) => updatePayload('contact_location', e.target.value)}
                placeholder="City / Country (optional)"
                className="rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs focus:border-[#14B8A6] focus:outline-none"
              />
              <input
                type="text"
                aria-label="Optional phone"
                value={payload.contact_phone}
                onChange={(e) => updatePayload('contact_phone', e.target.value)}
                placeholder="Phone (optional)"
                className="rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs focus:border-[#14B8A6] focus:outline-none"
              />
              <input
                type="url"
                aria-label="Optional website URL"
                value={payload.contact_website}
                onChange={(e) => updatePayload('contact_website', e.target.value)}
                placeholder="Website https://..."
                className="rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs focus:border-[#14B8A6] focus:outline-none"
              />
              <input
                type="url"
                aria-label="Optional GitHub URL"
                value={payload.contact_github}
                onChange={(e) => updatePayload('contact_github', e.target.value)}
                placeholder="GitHub https://..."
                className="rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs focus:border-[#14B8A6] focus:outline-none"
              />
            </div>
            <input
              type="url"
              aria-label="Optional LinkedIn URL"
              value={payload.contact_linkedin}
              onChange={(e) => updatePayload('contact_linkedin', e.target.value)}
              placeholder="LinkedIn https://... (optional)"
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs focus:border-[#14B8A6] focus:outline-none"
            />
          </section>

          {/* About Yourself */}
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5">
            <div className="flex items-center justify-between">
              <label htmlFor="pf-about" className="font-display text-sm font-semibold text-[#101B3D]">
                About Yourself (3–4 lines)
              </label>
              <button
                type="button"
                onClick={() => setAiOpen(true)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0D9488] hover:text-[#101B3D]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Polish with AI
              </button>
            </div>
            <textarea
              id="pf-about"
              rows={4}
              value={payload.about_text}
              onChange={(e) => updatePayload('about_text', e.target.value)}
              placeholder="Introduce your focus, work, and interests honestly in a few short lines."
              className="mt-2.5 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm leading-relaxed focus:border-[#14B8A6] focus:outline-none"
            />
          </section>

          {/* Explicit Entry Picker */}
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#101B3D]">
                Select Saved Entries
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Only checked entries appear in this portfolio.
              </p>
            </div>

            <div>
              <p className="text-xs font-medium text-[#172033]">Projects ({payload.selected_project_ids.length} selected)</p>
              {activeProjects.length === 0 ? (
                <p className="mt-1 text-xs text-[#94A3B8]">Add projects inside My Projects first.</p>
              ) : (
                <div className="mt-1.5 space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {activeProjects.map((p) => {
                    const checked = payload.selected_project_ids.includes(p.id);
                    return (
                      <label
                        key={p.id}
                        className="flex items-center gap-2.5 rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs hover:bg-[#F8FAFC] cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSelection('selected_project_ids', p.id)}
                          className="accent-[#14B8A6]"
                        />
                        <span className="flex-1 truncate font-medium text-[#172033]">{p.title}</span>
                        {p.year ? <span className="text-[#94A3B8] tabular-nums">{p.year}</span> : null}
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <p className="text-xs font-medium text-[#172033]">
                Achievements ({payload.selected_achievement_ids.length} selected)
              </p>
              {activeAchievements.length === 0 ? (
                <p className="mt-1 text-xs text-[#94A3B8]">No saved achievements yet.</p>
              ) : (
                <div className="mt-1.5 space-y-1.5 max-h-36 overflow-y-auto pr-1">
                  {activeAchievements.map((a) => (
                    <label
                      key={a.id}
                      className="flex items-center gap-2.5 rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs hover:bg-[#F8FAFC] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={payload.selected_achievement_ids.includes(a.id)}
                        onChange={() => toggleSelection('selected_achievement_ids', a.id)}
                        className="accent-[#14B8A6]"
                      />
                      <span className="flex-1 truncate font-medium text-[#172033]">{a.title}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <div>
              <p className="text-xs font-medium text-[#172033]">
                Certificates ({payload.selected_certificate_ids.length} selected)
              </p>
              {activeCertificates.length === 0 ? (
                <p className="mt-1 text-xs text-[#94A3B8]">No uploaded certificates yet.</p>
              ) : (
                <div className="mt-1.5 space-y-1.5 max-h-36 overflow-y-auto pr-1">
                  {activeCertificates.map((c) => (
                    <label
                      key={c.id}
                      className="flex items-center gap-2.5 rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs hover:bg-[#F8FAFC] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={payload.selected_certificate_ids.includes(c.id)}
                        onChange={() => toggleSelection('selected_certificate_ids', c.id)}
                        className="accent-[#14B8A6]"
                      />
                      <span className="flex-1 truncate font-medium text-[#172033]">{c.title}</span>
                      <span className="text-[#94A3B8] truncate max-w-[90px]">{c.issuer}</span>
                    </label>
                  ))}
                </div>
              )}
              {payload.selected_certificate_ids.length > 0 ? (
                <label className="mt-2 flex items-center gap-2 text-xs text-[#64748B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={payload.include_certificate_images}
                    onChange={(e) => updatePayload('include_certificate_images', e.target.checked)}
                    className="accent-[#14B8A6]"
                  />
                  Embed uploaded certificate images inside exported PDF
                </label>
              ) : null}
            </div>
          </section>

          {/* Section Reordering */}
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5">
            <h2 className="font-display text-sm font-semibold text-[#101B3D]">Section Order</h2>
            <div className="mt-3 space-y-1.5">
              {payload.section_order.map((sec, idx) => (
                <div
                  key={sec}
                  className="flex items-center justify-between rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs font-medium text-[#172033]"
                >
                  <span>{SECTION_LABELS[sec]}</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveSection(idx, -1)}
                      aria-label={`Move ${SECTION_LABELS[sec]} up`}
                      className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === payload.section_order.length - 1}
                      onClick={() => moveSection(idx, 1)}
                      aria-label={`Move ${SECTION_LABELS[sec]} down`}
                      className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* RIGHT LIVE A4 PREVIEW */}
        <div className="lg:col-span-7">
          <div className="sticky top-20 space-y-3">
            <div className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs text-[#64748B]">
              <span>Live A4 Preview · {template}</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.1).toFixed(2))))}
                  aria-label="Zoom out"
                  className="rounded p-1 hover:bg-[#F1F5F9]"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="w-11 text-center font-mono tabular-nums">{Math.round(zoom * 100)}%</span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(1.25, Number((z + 0.1).toFixed(2))))}
                  aria-label="Zoom in"
                  className="rounded p-1 hover:bg-[#F1F5F9]"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="overflow-auto rounded-xl border border-[#CBD5E1] bg-[#E2E8F0]/60 p-4 sm:p-6">
              <div
                style={{ transform: `scale(${zoom})`, transformOrigin: 'top center' }}
                className={`mx-auto min-h-[760px] w-full max-w-[595px] bg-white shadow-md ${
                  isSerif ? 'font-serif' : ''
                }`}
              >
                {/* Header */}
                <div
                  className={
                    isDarkBanner
                      ? 'bg-[#101B3D] px-9 py-8 text-white'
                      : isSoftBanner
                        ? 'bg-[#F1F5F9] px-9 py-8 text-[#101B3D]'
                        : 'border-b border-[#E2E8F0] px-9 pt-9 pb-6 text-[#101B3D]'
                  }
                >
                  <h2 className="text-2xl font-bold tracking-tight">
                    {payload.display_name || 'Your Name'}
                  </h2>
                  {payload.tagline ? (
                    <p
                      className={`mt-1 text-sm ${
                        isDarkBanner ? 'text-[#CCFBF1]' : 'text-[#64748B]'
                      }`}
                    >
                      {payload.tagline}
                    </p>
                  ) : null}
                  <div
                    className={`mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px] ${
                      isDarkBanner ? 'text-slate-200' : 'text-[#64748B]'
                    }`}
                  >
                    {payload.include_email ? <span>{profile.email}</span> : null}
                    {payload.contact_location ? <span>{payload.contact_location}</span> : null}
                    {payload.contact_phone ? <span>{payload.contact_phone}</span> : null}
                    {payload.contact_website ? <span>{payload.contact_website.replace(/^https?:\/\//, '')}</span> : null}
                    {payload.contact_github ? <span>GitHub</span> : null}
                    {payload.contact_linkedin ? <span>LinkedIn</span> : null}
                  </div>
                </div>

                {/* Body */}
                <div className="space-y-6 px-9 py-7 text-[#172033]">
                  {payload.section_order.map((sec) => {
                    if (sec === 'about' && payload.about_text.trim()) {
                      return (
                        <section key={sec}>
                          <h3 className="text-xs font-bold tracking-wider uppercase text-[#101B3D]">
                            About
                          </h3>
                          <div className="mt-1 h-[2px] w-10 bg-[#14B8A6]" />
                          <p className="mt-3 text-xs leading-relaxed text-[#172033]/90 whitespace-pre-wrap">
                            {payload.about_text}
                          </p>
                        </section>
                      );
                    }
                    if (sec === 'projects' && selectedProjects.length > 0) {
                      return (
                        <section key={sec}>
                          <h3 className="text-xs font-bold tracking-wider uppercase text-[#101B3D]">
                            Selected Projects
                          </h3>
                          <div className="mt-1 h-[2px] w-10 bg-[#14B8A6]" />
                          <div className="mt-3 space-y-4">
                            {selectedProjects.map((p) => (
                              <div key={p.id} className="space-y-1">
                                <div className="flex items-baseline justify-between gap-2">
                                  <h4 className="text-sm font-semibold text-[#101B3D]">{p.title}</h4>
                                  {p.year ? (
                                    <span className="text-[11px] text-[#64748B] tabular-nums">{p.year}</span>
                                  ) : null}
                                </div>
                                {(p.category || p.role_contribution) ? (
                                  <p className="text-[11px] italic text-[#64748B]">
                                    {[p.category, p.role_contribution].filter(Boolean).join(' · ')}
                                  </p>
                                ) : null}
                                {p.description ? (
                                  <p className="text-xs leading-relaxed text-[#172033]/85 whitespace-pre-wrap">
                                    {p.description}
                                  </p>
                                ) : null}
                                {p.technologies ? (
                                  <p className="text-[11px] text-[#64748B]">{p.technologies}</p>
                                ) : null}
                                {p.links.length > 0 ? (
                                  <div className="flex flex-wrap gap-3 pt-0.5">
                                    {p.links.map((l) =>
                                      isSafeUrl(l.url) ? (
                                        <a
                                          key={l.id}
                                          href={l.url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#0D9488] underline"
                                        >
                                          {l.label || l.type}
                                          <ExternalLink className="h-2.5 w-2.5" />
                                        </a>
                                      ) : null
                                    )}
                                  </div>
                                ) : null}
                                {p.media_signed_url ? (
                                  <img
                                    src={p.media_signed_url}
                                    alt={p.title}
                                    className="mt-2 max-h-40 rounded border border-[#E2E8F0] object-contain"
                                  />
                                ) : null}
                              </div>
                            ))}
                          </div>
                        </section>
                      );
                    }
                    if (sec === 'achievements' && selectedAchievements.length > 0) {
                      return (
                        <section key={sec}>
                          <h3 className="text-xs font-bold tracking-wider uppercase text-[#101B3D]">
                            Achievements
                          </h3>
                          <div className="mt-1 h-[2px] w-10 bg-[#14B8A6]" />
                          <div className="mt-3 space-y-2.5">
                            {selectedAchievements.map((a) => (
                              <div key={a.id}>
                                <div className="flex items-baseline justify-between gap-2">
                                  <h4 className="text-xs font-semibold text-[#101B3D]">{a.title}</h4>
                                  {a.date_year ? (
                                    <span className="text-[11px] text-[#64748B] tabular-nums">{a.date_year}</span>
                                  ) : null}
                                </div>
                                {a.event_organization ? (
                                  <p className="text-[11px] text-[#64748B]">{a.event_organization}</p>
                                ) : null}
                                {a.description ? (
                                  <p className="mt-0.5 text-xs text-[#172033]/85">{a.description}</p>
                                ) : null}
                              </div>
                            ))}
                          </div>
                        </section>
                      );
                    }
                    if (sec === 'certificates' && selectedCertificates.length > 0) {
                      return (
                        <section key={sec}>
                          <h3 className="text-xs font-bold tracking-wider uppercase text-[#101B3D]">
                            Certificates
                          </h3>
                          <div className="mt-1 h-[2px] w-10 bg-[#14B8A6]" />
                          <div className="mt-3 space-y-2.5">
                            {selectedCertificates.map((c) => (
                              <div key={c.id}>
                                <div className="flex items-baseline justify-between gap-2">
                                  <h4 className="text-xs font-semibold text-[#101B3D]">{c.title}</h4>
                                  {c.date_year ? (
                                    <span className="text-[11px] text-[#64748B] tabular-nums">{c.date_year}</span>
                                  ) : null}
                                </div>
                                <p className="text-[11px] text-[#64748B]">Issued by {c.issuer}</p>
                                {payload.include_certificate_images &&
                                c.signed_url &&
                                c.mime_type.startsWith('image/') ? (
                                  <img
                                    src={c.signed_url}
                                    alt={c.title}
                                    className="mt-1.5 max-h-36 rounded border border-[#E2E8F0] object-contain"
                                  />
                                ) : null}
                              </div>
                            ))}
                          </div>
                        </section>
                      );
                    }
                    return null;
                  })}

                  {!payload.about_text.trim() &&
                  selectedProjects.length === 0 &&
                  selectedAchievements.length === 0 &&
                  selectedCertificates.length === 0 ? (
                    <div className="py-20 text-center text-xs text-[#94A3B8]">
                      Write an About section or select saved items on the left to preview your A4 portfolio.
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
            <p className="flex items-center justify-center gap-1.5 text-[11px] text-[#64748B]">
              <Check className="h-3.5 w-3.5 text-[#16A34A]" />
              Exported PDFs use real selectable text, clickable links, and automatic A4 page breaks.
            </p>
          </div>
        </div>
      </div>

      <AiEnhanceModal
        open={aiOpen}
        fieldLabel="About Yourself"
        fieldType="about"
        originalText={payload.about_text}
        onApply={(val) => updatePayload('about_text', val)}
        onClose={() => setAiOpen(false)}
      />

      <ConfirmDialog
        open={confirmDeleteOpen}
        title={`Delete "${title}"?`}
        description="This deletes this portfolio draft only. Your saved projects, achievements, and certificates remain intact in My Projects."
        confirmLabel="Delete Draft"
        busy={deleting}
        onConfirm={handleDeleteDraft}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
}
