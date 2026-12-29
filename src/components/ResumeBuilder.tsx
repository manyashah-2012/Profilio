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
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { isSafeUrl } from '../lib/fileUtils.ts';
import { generateResumePdf } from '../lib/pdfEngine.ts';
import type {
  EducationItem,
  ExperienceItem,
  OptionalSectionItem,
  Profile,
  ResumePayload,
  ResumeSectionKey,
  ResumeTemplate,
  SavedDocument,
  WorkspaceSnapshot,
} from '../types/proflio.ts';
import { AiEnhanceModal } from './AiEnhanceModal.tsx';
import { ConfirmDialog } from './ConfirmDialog.tsx';

const RESUME_TEMPLATES: ResumeTemplate[] = [
  'Modern Professional',
  'Minimal Classic',
  'Student Resume',
  'Developer Resume',
  'Creative Resume',
];

const OPTIONAL_HEADINGS: OptionalSectionItem['heading'][] = [
  'Leadership',
  'Volunteering',
  'Extracurricular Activities',
  'Languages',
  'Workshops',
  'Training',
  'Publications',
  'Presentations',
];

const SECTION_LABELS: Record<ResumeSectionKey, string> = {
  summary: 'Summary',
  education: 'Education',
  experience: 'Experience (Optional)',
  projects: 'Selected Projects',
  skills: 'Skills',
  achievements: 'Achievements',
  certificates: 'Certificates',
  optional: 'Optional Sections',
};

function defaultTemplateForCategory(category: Profile['user_category']): ResumeTemplate {
  if (category === 'Student') return 'Student Resume';
  if (category === 'Developer') return 'Developer Resume';
  return 'Modern Professional';
}

function defaultPayload(profile: Profile): ResumePayload {
  return {
    display_name: profile.display_name,
    headline: '',
    summary: '',
    include_email: false,
    contact_phone: '',
    contact_location: '',
    contact_website: '',
    contact_linkedin: '',
    contact_github: '',
    education: [],
    experience: [],
    skills: [],
    // Explicit selection only — never auto-include all saved entries
    selected_project_ids: [],
    selected_achievement_ids: [],
    selected_certificate_ids: [],
    optional_sections: [],
    section_order:
      profile.user_category === 'Student'
        ? ['summary', 'education', 'projects', 'skills', 'achievements', 'certificates', 'experience', 'optional']
        : ['summary', 'experience', 'projects', 'skills', 'education', 'achievements', 'certificates', 'optional'],
  };
}

interface ResumeBuilderProps {
  profile: Profile;
  workspace: WorkspaceSnapshot;
  onRefresh: () => Promise<void>;
  onBack: () => void;
}

export function ResumeBuilder({ profile, workspace, onRefresh, onBack }: ResumeBuilderProps) {
  const savedResumes = useMemo(
    () => workspace.documents.filter((d) => d.doc_type === 'resume'),
    [workspace.documents]
  );

  const [docId, setDocId] = useState<string | undefined>(undefined);
  const [title, setTitle] = useState(`${profile.display_name} Resume`);
  const [template, setTemplate] = useState<ResumeTemplate>(() =>
    defaultTemplateForCategory(profile.user_category)
  );
  const [payload, setPayload] = useState<ResumePayload>(() => defaultPayload(profile));
  const [skillInput, setSkillInput] = useState('');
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

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    const latest = savedResumes[0];
    if (latest) {
      loadDraft(latest);
    }
  }, [savedResumes]);

  function loadDraft(doc: SavedDocument) {
    setDocId(doc.id);
    setTitle(doc.title);
    setTemplate(doc.template as ResumeTemplate);
    setPayload({
      ...defaultPayload(profile),
      ...(doc.payload as ResumePayload),
    });
    setSaveStatus('saved');
    setSaveError(null);
  }

  function startNewDraft() {
    setDocId(undefined);
    setTitle(`Resume Draft ${savedResumes.length + 1}`);
    setTemplate(defaultTemplateForCategory(profile.user_category));
    setPayload(defaultPayload(profile));
    setSaveStatus('idle');
    setSaveError(null);
  }

  function updatePayload<K extends keyof ResumePayload>(key: K, value: ResumePayload[K]) {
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

  function addSkill() {
    const clean = skillInput.trim();
    if (!clean) return;
    if (!payload.skills.includes(clean)) {
      updatePayload('skills', [...payload.skills, clean]);
    }
    setSkillInput('');
  }

  function addEducation() {
    const item: EducationItem = {
      id: `edu_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      institution: '',
      course_class: '',
      qualification: '',
      year_duration: '',
    };
    updatePayload('education', [...payload.education, item]);
  }

  function updateEducation(id: string, patch: Partial<EducationItem>) {
    updatePayload(
      'education',
      payload.education.map((e) => (e.id === id ? { ...e, ...patch } : e))
    );
  }

  function addExperience() {
    const item: ExperienceItem = {
      id: `exp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      role: '',
      organization: '',
      duration: '',
      description: '',
    };
    updatePayload('experience', [...payload.experience, item]);
  }

  function updateExperience(id: string, patch: Partial<ExperienceItem>) {
    updatePayload(
      'experience',
      payload.experience.map((e) => (e.id === id ? { ...e, ...patch } : e))
    );
  }

  function addOptionalSection() {
    const item: OptionalSectionItem = {
      id: `opt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      heading: 'Leadership',
      content: '',
    };
    updatePayload('optional_sections', [...payload.optional_sections, item]);
  }

  function updateOptionalSection(id: string, patch: Partial<OptionalSectionItem>) {
    updatePayload(
      'optional_sections',
      payload.optional_sections.map((s) => (s.id === id ? { ...s, ...patch } : s))
    );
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
        doc_type: 'resume',
        title: title.trim() || `${profile.display_name} Resume`,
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
      setSaveError((err as Error).message || 'Could not save resume.');
    }
  }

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
      await generateResumePdf({
        template,
        payload,
        accountEmail: profile.email,
        projects: workspace.projects,
        achievements: workspace.achievements,
        certificates: workspace.certificates,
        title,
      });
    } catch {
      setSaveError('PDF export encountered an issue. Please try again.');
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

  const isDarkBanner = template === 'Creative Resume';
  const isSoftBanner = template === 'Developer Resume';
  const isSerif = template === 'Minimal Classic';

  return (
    <div className="min-h-[calc(100vh-140px)] bg-[#F1F5F9]">
      {/* Toolbar */}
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
              aria-label="Resume title"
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
            {savedResumes.length > 0 ? (
              <select
                aria-label="Switch saved resume"
                value={docId || ''}
                onChange={(e) => {
                  const found = savedResumes.find((d) => d.id === e.target.value);
                  if (found) loadDraft(found);
                }}
                className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-2 text-xs text-[#172033]"
              >
                <option value="" disabled>
                  Saved drafts ({savedResumes.length})
                </option>
                {savedResumes.map((d) => (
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
          {/* Templates */}
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5">
            <h2 className="font-display text-sm font-semibold text-[#101B3D]">Template</h2>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {RESUME_TEMPLATES.map((tpl) => {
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
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
            <h2 className="font-display text-sm font-semibold text-[#101B3D]">Contact Details</h2>
            <p className="text-xs text-[#64748B]">
              Age, gender, full date of birth, address, and personal photo are excluded by default.
            </p>
            <input
              type="text"
              aria-label="Full Name"
              value={payload.display_name}
              onChange={(e) => updatePayload('display_name', e.target.value)}
              placeholder="Full Name"
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#14B8A6] focus:outline-none"
            />
            <input
              type="text"
              aria-label="Headline"
              value={payload.headline}
              onChange={(e) => updatePayload('headline', e.target.value)}
              placeholder="Headline (optional)"
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#14B8A6] focus:outline-none"
            />
            <label className="flex items-start gap-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#172033] cursor-pointer">
              <input
                type="checkbox"
                checked={payload.include_email}
                onChange={(e) => updatePayload('include_email', e.target.checked)}
                className="mt-0.5 accent-[#14B8A6]"
              />
              <span>Include my email ({profile.email}) on this resume</span>
            </label>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                aria-label="Phone"
                value={payload.contact_phone}
                onChange={(e) => updatePayload('contact_phone', e.target.value)}
                placeholder="Phone (optional)"
                className="rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs"
              />
              <input
                type="text"
                aria-label="Location"
                value={payload.contact_location}
                onChange={(e) => updatePayload('contact_location', e.target.value)}
                placeholder="City / Region (optional)"
                className="rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs"
              />
              <input
                type="url"
                aria-label="Website"
                value={payload.contact_website}
                onChange={(e) => updatePayload('contact_website', e.target.value)}
                placeholder="Website https://..."
                className="rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs"
              />
              <input
                type="url"
                aria-label="GitHub"
                value={payload.contact_github}
                onChange={(e) => updatePayload('contact_github', e.target.value)}
                placeholder="GitHub https://..."
                className="rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs"
              />
            </div>
            <input
              type="url"
              aria-label="LinkedIn"
              value={payload.contact_linkedin}
              onChange={(e) => updatePayload('contact_linkedin', e.target.value)}
              placeholder="LinkedIn https://... (optional)"
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs"
            />
          </section>

          {/* Summary */}
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5">
            <div className="flex items-center justify-between">
              <label htmlFor="res-summary" className="font-display text-sm font-semibold text-[#101B3D]">
                Summary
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
              id="res-summary"
              rows={3}
              value={payload.summary}
              onChange={(e) => updatePayload('summary', e.target.value)}
              placeholder="2–3 concise sentences highlighting your real background and focus."
              className="mt-2.5 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm leading-relaxed focus:border-[#14B8A6] focus:outline-none"
            />
          </section>

          {/* Education */}
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-[#101B3D]">Education</h2>
              <button
                type="button"
                onClick={addEducation}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0D9488] hover:text-[#101B3D]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Education
              </button>
            </div>
            {payload.education.map((edu) => (
              <div key={edu.id} className="space-y-2 rounded-lg border border-[#E2E8F0] p-3">
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    placeholder="Institution"
                    value={edu.institution}
                    onChange={(e) => updateEducation(edu.id, { institution: e.target.value })}
                    className="flex-1 rounded border border-[#E2E8F0] px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      updatePayload(
                        'education',
                        payload.education.filter((x) => x.id !== edu.id)
                      )
                    }
                    aria-label="Remove education entry"
                    className="text-[#94A3B8] hover:text-[#DC2626]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    type="text"
                    placeholder="Qualification"
                    value={edu.qualification}
                    onChange={(e) => updateEducation(edu.id, { qualification: e.target.value })}
                    className="rounded border border-[#E2E8F0] px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Course / Class"
                    value={edu.course_class}
                    onChange={(e) => updateEducation(edu.id, { course_class: e.target.value })}
                    className="rounded border border-[#E2E8F0] px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Year / Duration"
                    value={edu.year_duration}
                    onChange={(e) => updateEducation(edu.id, { year_duration: e.target.value })}
                    className="rounded border border-[#E2E8F0] px-2.5 py-1.5 text-xs tabular-nums"
                  />
                </div>
              </div>
            ))}
          </section>

          {/* Experience (Optional) */}
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-sm font-semibold text-[#101B3D]">
                  Experience (Optional)
                </h2>
                {profile.user_category === 'Student' ? (
                  <p className="text-[11px] text-[#64748B]">Leave blank if not applicable yet.</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={addExperience}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0D9488] hover:text-[#101B3D]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Role
              </button>
            </div>
            {payload.experience.map((exp) => (
              <div key={exp.id} className="space-y-2 rounded-lg border border-[#E2E8F0] p-3">
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    placeholder="Role / Title"
                    value={exp.role}
                    onChange={(e) => updateExperience(exp.id, { role: e.target.value })}
                    className="flex-1 rounded border border-[#E2E8F0] px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      updatePayload(
                        'experience',
                        payload.experience.filter((x) => x.id !== exp.id)
                      )
                    }
                    aria-label="Remove experience entry"
                    className="text-[#94A3B8] hover:text-[#DC2626]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    placeholder="Organization"
                    value={exp.organization}
                    onChange={(e) => updateExperience(exp.id, { organization: e.target.value })}
                    className="rounded border border-[#E2E8F0] px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Duration"
                    value={exp.duration}
                    onChange={(e) => updateExperience(exp.id, { duration: e.target.value })}
                    className="rounded border border-[#E2E8F0] px-2.5 py-1.5 text-xs tabular-nums"
                  />
                </div>
                <textarea
                  rows={2}
                  placeholder="Brief summary of responsibilities and outcomes."
                  value={exp.description}
                  onChange={(e) => updateExperience(exp.id, { description: e.target.value })}
                  className="w-full rounded border border-[#E2E8F0] px-2.5 py-1.5 text-xs"
                />
              </div>
            ))}
          </section>

          {/* Skills (Strictly user-entered) */}
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#101B3D]">Skills</h2>
              <p className="text-xs text-[#64748B]">Enter only skills you genuinely have. Nothing is auto-invented.</p>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                aria-label="Add a skill"
                value={skillInput}
                onChange={(e) => setSkillInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addSkill();
                  }
                }}
                placeholder="Type a skill and press Add"
                className="flex-1 rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs focus:border-[#14B8A6] focus:outline-none"
              />
              <button
                type="button"
                onClick={addSkill}
                className="rounded-lg bg-[#101B3D] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#172554]"
              >
                Add
              </button>
            </div>
            {payload.skills.length > 0 ? (
              <div className="flex flex-wrap gap-2 text-xs text-[#172033]">
                {payload.skills.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1 border-b border-[#CBD5E1] pb-0.5"
                  >
                    {skill}
                    <button
                      type="button"
                      onClick={() =>
                        updatePayload(
                          'skills',
                          payload.skills.filter((s) => s !== skill)
                        )
                      }
                      aria-label={`Remove ${skill}`}
                      className="text-[#94A3B8] hover:text-[#DC2626]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}
          </section>

          {/* Selective Saved Entries */}
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
            <h2 className="font-display text-sm font-semibold text-[#101B3D]">
              Select Saved Entries
            </h2>
            <div>
              <p className="text-xs font-medium text-[#172033]">
                Projects ({payload.selected_project_ids.length} selected)
              </p>
              <div className="mt-1.5 space-y-1.5 max-h-36 overflow-y-auto pr-1">
                {activeProjects.length === 0 ? (
                  <p className="text-xs text-[#94A3B8]">No projects saved in My Projects yet.</p>
                ) : (
                  activeProjects.map((p) => (
                    <label
                      key={p.id}
                      className="flex items-center gap-2 rounded border border-[#E2E8F0] px-3 py-1.5 text-xs cursor-pointer hover:bg-[#F8FAFC]"
                    >
                      <input
                        type="checkbox"
                        checked={payload.selected_project_ids.includes(p.id)}
                        onChange={() => toggleSelection('selected_project_ids', p.id)}
                        className="accent-[#14B8A6]"
                      />
                      <span className="truncate font-medium text-[#172033]">{p.title}</span>
                    </label>
                  ))
                )}
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-[#172033]">
                Achievements ({payload.selected_achievement_ids.length} selected)
              </p>
              <div className="mt-1.5 space-y-1.5 max-h-32 overflow-y-auto pr-1">
                {activeAchievements.length === 0 ? (
                  <p className="text-xs text-[#94A3B8]">No achievements saved yet.</p>
                ) : (
                  activeAchievements.map((a) => (
                    <label
                      key={a.id}
                      className="flex items-center gap-2 rounded border border-[#E2E8F0] px-3 py-1.5 text-xs cursor-pointer hover:bg-[#F8FAFC]"
                    >
                      <input
                        type="checkbox"
                        checked={payload.selected_achievement_ids.includes(a.id)}
                        onChange={() => toggleSelection('selected_achievement_ids', a.id)}
                        className="accent-[#14B8A6]"
                      />
                      <span className="truncate font-medium text-[#172033]">{a.title}</span>
                    </label>
                  ))
                )}
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-[#172033]">
                Certificates ({payload.selected_certificate_ids.length} selected)
              </p>
              <div className="mt-1.5 space-y-1.5 max-h-32 overflow-y-auto pr-1">
                {activeCertificates.length === 0 ? (
                  <p className="text-xs text-[#94A3B8]">No certificates uploaded yet.</p>
                ) : (
                  activeCertificates.map((c) => (
                    <label
                      key={c.id}
                      className="flex items-center gap-2 rounded border border-[#E2E8F0] px-3 py-1.5 text-xs cursor-pointer hover:bg-[#F8FAFC]"
                    >
                      <input
                        type="checkbox"
                        checked={payload.selected_certificate_ids.includes(c.id)}
                        onChange={() => toggleSelection('selected_certificate_ids', c.id)}
                        className="accent-[#14B8A6]"
                      />
                      <span className="truncate font-medium text-[#172033]">{c.title}</span>
                    </label>
                  ))
                )}
              </div>
            </div>
          </section>

          {/* Optional Sections */}
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-[#101B3D]">
                Optional Sections
              </h2>
              <button
                type="button"
                onClick={addOptionalSection}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0D9488] hover:text-[#101B3D]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Section
              </button>
            </div>
            {payload.optional_sections.map((opt) => (
              <div key={opt.id} className="space-y-2 rounded-lg border border-[#E2E8F0] p-3">
                <div className="flex items-center justify-between gap-2">
                  <select
                    aria-label="Optional section heading"
                    value={opt.heading}
                    onChange={(e) =>
                      updateOptionalSection(opt.id, {
                        heading: e.target.value as OptionalSectionItem['heading'],
                      })
                    }
                    className="rounded border border-[#E2E8F0] px-2.5 py-1.5 text-xs"
                  >
                    {OPTIONAL_HEADINGS.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      updatePayload(
                        'optional_sections',
                        payload.optional_sections.filter((x) => x.id !== opt.id)
                      )
                    }
                    aria-label="Remove optional section"
                    className="text-[#94A3B8] hover:text-[#DC2626]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={opt.content}
                  onChange={(e) => updateOptionalSection(opt.id, { content: e.target.value })}
                  placeholder="Enter concise details..."
                  className="w-full rounded border border-[#E2E8F0] px-2.5 py-1.5 text-xs"
                />
              </div>
            ))}
          </section>

          {/* Section Order */}
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-5">
            <h2 className="font-display text-sm font-semibold text-[#101B3D]">Section Order</h2>
            <div className="mt-3 space-y-1.5">
              {payload.section_order.map((sec, idx) => (
                <div
                  key={sec}
                  className="flex items-center justify-between rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium text-[#172033]"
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
                <div
                  className={
                    isDarkBanner
                      ? 'bg-[#101B3D] px-9 py-6 text-white'
                      : isSoftBanner
                        ? 'bg-[#F8FAFC] border-b border-[#E2E8F0] px-9 py-6 text-[#101B3D]'
                        : 'border-b border-[#E2E8F0] px-9 pt-8 pb-5 text-[#101B3D]'
                  }
                >
                  <h2 className="text-xl font-bold tracking-tight">
                    {payload.display_name || 'Your Name'}
                  </h2>
                  {payload.headline ? (
                    <p
                      className={`mt-0.5 text-xs ${
                        isDarkBanner ? 'text-[#CCFBF1]' : 'text-[#64748B]'
                      }`}
                    >
                      {payload.headline}
                    </p>
                  ) : null}
                  <div
                    className={`mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] ${
                      isDarkBanner ? 'text-slate-200' : 'text-[#64748B]'
                    }`}
                  >
                    {payload.include_email ? <span>{profile.email}</span> : null}
                    {payload.contact_phone ? <span>{payload.contact_phone}</span> : null}
                    {payload.contact_location ? <span>{payload.contact_location}</span> : null}
                    {payload.contact_website ? <span>{payload.contact_website.replace(/^https?:\/\//, '')}</span> : null}
                    {payload.contact_github ? <span>GitHub</span> : null}
                    {payload.contact_linkedin ? <span>LinkedIn</span> : null}
                  </div>
                </div>

                <div className="space-y-4 px-9 py-6 text-[#172033]">
                  {payload.section_order.map((sec) => {
                    if (sec === 'summary' && payload.summary.trim()) {
                      return (
                        <section key={sec}>
                          <h3 className="text-[11px] font-bold tracking-wider uppercase text-[#101B3D]">
                            Summary
                          </h3>
                          <div className="mt-0.5 h-[1.5px] w-10 bg-[#14B8A6]" />
                          <p className="mt-2 text-xs leading-relaxed text-[#172033]/90 whitespace-pre-wrap">
                            {payload.summary}
                          </p>
                        </section>
                      );
                    }
                    if (sec === 'education' && payload.education.length > 0) {
                      return (
                        <section key={sec}>
                          <h3 className="text-[11px] font-bold tracking-wider uppercase text-[#101B3D]">
                            Education
                          </h3>
                          <div className="mt-0.5 h-[1.5px] w-10 bg-[#14B8A6]" />
                          <div className="mt-2 space-y-2">
                            {payload.education.map((edu) => (
                              <div key={edu.id}>
                                <div className="flex items-baseline justify-between gap-2">
                                  <span className="text-xs font-semibold text-[#101B3D]">
                                    {edu.institution || 'Institution'}
                                  </span>
                                  <span className="text-[11px] text-[#64748B] tabular-nums">
                                    {edu.year_duration}
                                  </span>
                                </div>
                                <p className="text-[11px] text-[#172033]/85">
                                  {[edu.qualification, edu.course_class].filter(Boolean).join(' — ')}
                                </p>
                              </div>
                            ))}
                          </div>
                        </section>
                      );
                    }
                    if (sec === 'experience' && payload.experience.length > 0) {
                      return (
                        <section key={sec}>
                          <h3 className="text-[11px] font-bold tracking-wider uppercase text-[#101B3D]">
                            Experience
                          </h3>
                          <div className="mt-0.5 h-[1.5px] w-10 bg-[#14B8A6]" />
                          <div className="mt-2 space-y-2.5">
                            {payload.experience.map((exp) => (
                              <div key={exp.id}>
                                <div className="flex items-baseline justify-between gap-2">
                                  <span className="text-xs font-semibold text-[#101B3D]">
                                    {[exp.role, exp.organization].filter(Boolean).join(' · ')}
                                  </span>
                                  <span className="text-[11px] text-[#64748B] tabular-nums">
                                    {exp.duration}
                                  </span>
                                </div>
                                {exp.description ? (
                                  <p className="mt-0.5 text-[11px] leading-relaxed text-[#172033]/85 whitespace-pre-wrap">
                                    {exp.description}
                                  </p>
                                ) : null}
                              </div>
                            ))}
                          </div>
                        </section>
                      );
                    }
                    if (sec === 'projects' && selectedProjects.length > 0) {
                      return (
                        <section key={sec}>
                          <h3 className="text-[11px] font-bold tracking-wider uppercase text-[#101B3D]">
                            Selected Projects
                          </h3>
                          <div className="mt-0.5 h-[1.5px] w-10 bg-[#14B8A6]" />
                          <div className="mt-2 space-y-2.5">
                            {selectedProjects.map((p) => (
                              <div key={p.id}>
                                <div className="flex items-baseline justify-between gap-2">
                                  <span className="text-xs font-semibold text-[#101B3D]">{p.title}</span>
                                  <span className="text-[11px] text-[#64748B] tabular-nums">{p.year}</span>
                                </div>
                                {(p.role_contribution || p.technologies) ? (
                                  <p className="text-[10.5px] italic text-[#64748B]">
                                    {[p.role_contribution, p.technologies].filter(Boolean).join(' · ')}
                                  </p>
                                ) : null}
                                {p.description ? (
                                  <p className="mt-0.5 text-[11px] leading-relaxed text-[#172033]/85">
                                    {p.description}
                                  </p>
                                ) : null}
                                {p.links.length > 0 ? (
                                  <div className="mt-0.5 flex flex-wrap gap-2.5">
                                    {p.links.map((l) =>
                                      isSafeUrl(l.url) ? (
                                        <a
                                          key={l.id}
                                          href={l.url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-0.5 text-[10.5px] font-medium text-[#0D9488] underline"
                                        >
                                          {l.label || l.type}
                                          <ExternalLink className="h-2.5 w-2.5" />
                                        </a>
                                      ) : null
                                    )}
                                  </div>
                                ) : null}
                              </div>
                            ))}
                          </div>
                        </section>
                      );
                    }
                    if (sec === 'skills' && payload.skills.length > 0) {
                      return (
                        <section key={sec}>
                          <h3 className="text-[11px] font-bold tracking-wider uppercase text-[#101B3D]">
                            Skills
                          </h3>
                          <div className="mt-0.5 h-[1.5px] w-10 bg-[#14B8A6]" />
                          <p className="mt-2 text-xs text-[#172033]/90">
                            {payload.skills.join(', ')}
                          </p>
                        </section>
                      );
                    }
                    if (sec === 'achievements' && selectedAchievements.length > 0) {
                      return (
                        <section key={sec}>
                          <h3 className="text-[11px] font-bold tracking-wider uppercase text-[#101B3D]">
                            Achievements
                          </h3>
                          <div className="mt-0.5 h-[1.5px] w-10 bg-[#14B8A6]" />
                          <div className="mt-2 space-y-1.5">
                            {selectedAchievements.map((a) => (
                              <div key={a.id} className="text-[11px]">
                                <div className="flex items-baseline justify-between gap-2">
                                  <span className="font-semibold text-[#101B3D]">{a.title}</span>
                                  <span className="text-[#64748B] tabular-nums">{a.date_year}</span>
                                </div>
                                {(a.event_organization || a.description) ? (
                                  <p className="text-[#172033]/85">
                                    {[a.event_organization, a.description].filter(Boolean).join(' — ')}
                                  </p>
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
                          <h3 className="text-[11px] font-bold tracking-wider uppercase text-[#101B3D]">
                            Certificates
                          </h3>
                          <div className="mt-0.5 h-[1.5px] w-10 bg-[#14B8A6]" />
                          <div className="mt-2 space-y-1">
                            {selectedCertificates.map((c) => (
                              <div key={c.id} className="flex items-baseline justify-between gap-2 text-[11px]">
                                <span>{c.title} — {c.issuer}</span>
                                <span className="text-[#64748B] tabular-nums">{c.date_year}</span>
                              </div>
                            ))}
                          </div>
                        </section>
                      );
                    }
                    if (sec === 'optional' && payload.optional_sections.length > 0) {
                      return (
                        <div key={sec} className="space-y-4">
                          {payload.optional_sections
                            .filter((o) => o.content.trim())
                            .map((opt) => (
                              <section key={opt.id}>
                                <h3 className="text-[11px] font-bold tracking-wider uppercase text-[#101B3D]">
                                  {opt.heading}
                                </h3>
                                <div className="mt-0.5 h-[1.5px] w-10 bg-[#14B8A6]" />
                                <p className="mt-2 text-[11px] leading-relaxed text-[#172033]/85 whitespace-pre-wrap">
                                  {opt.content}
                                </p>
                              </section>
                            ))}
                        </div>
                      );
                    }
                    return null;
                  })}
                </div>
              </div>
            </div>

            <p className="flex items-center justify-center gap-1.5 text-[11px] text-[#64748B]">
              <Check className="h-3.5 w-3.5 text-[#16A34A]" />
              Exports as crisp A4 vector PDF with selectable text and clickable links.
            </p>
          </div>
        </div>
      </div>

      <AiEnhanceModal
        open={aiOpen}
        fieldLabel="Resume Summary"
        fieldType="summary"
        originalText={payload.summary}
        onApply={(val) => updatePayload('summary', val)}
        onClose={() => setAiOpen(false)}
      />

      <ConfirmDialog
        open={confirmDeleteOpen}
        title={`Delete "${title}"?`}
        description="This removes this resume draft only. Your saved records in My Projects remain untouched."
        confirmLabel="Delete Draft"
        busy={deleting}
        onConfirm={handleDeleteDraft}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
}
