import { useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Loader2, LogOut, Trash2 } from 'lucide-react';
import { api } from '../lib/api.ts';
import type { AgeBand, Profile, UserCategory } from '../types/proflio.ts';
import { ConfirmDialog } from './ConfirmDialog.tsx';

interface ProfileViewProps {
  profile: Profile;
  onUpdated: (profile: Profile) => void;
  onSignOut: () => void;
  onAccountDeleted: () => void;
}

export function ProfileView({
  profile,
  onUpdated,
  onSignOut,
  onAccountDeleted,
}: ProfileViewProps) {
  const [displayName, setDisplayName] = useState(profile.display_name);
  const [category, setCategory] = useState<UserCategory>(profile.user_category || 'Student');
  const [ageBand, setAgeBand] = useState<AgeBand>(profile.age_band || '18+');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!displayName.trim()) {
      setFeedback({ type: 'error', text: 'Display name cannot be empty.' });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const res = await api.updateProfile({
        display_name: displayName.trim(),
        user_category: category,
        age_band: ageBand,
      });
      onUpdated(res.profile);
      setFeedback({ type: 'success', text: 'Profile saved.' });
    } catch (err) {
      setFeedback({ type: 'error', text: (err as Error).message || 'Could not update profile.' });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteAccount() {
    setDeleting(true);
    try {
      await api.deleteAccount();
      setConfirmDeleteOpen(false);
      onAccountDeleted();
    } catch (err) {
      setFeedback({ type: 'error', text: (err as Error).message || 'Could not delete account.' });
      setConfirmDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="min-h-[calc(100vh-140px)] bg-[#F1F5F9]">
      <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6 space-y-6">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#101B3D]">
            Profile & Account
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Manage your display name, category, privacy band, or account deletion.
          </p>
        </div>

        <form
          onSubmit={handleSave}
          className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-5"
        >
          {feedback ? (
            <div
              role={feedback.type === 'error' ? 'alert' : 'status'}
              className={`flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-sm ${
                feedback.type === 'success'
                  ? 'border-[#16A34A]/30 bg-[#16A34A]/5 text-[#16A34A]'
                  : 'border-[#DC2626]/30 bg-[#DC2626]/5 text-[#DC2626]'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          ) : null}

          <div>
            <label htmlFor="prof-name" className="block text-sm font-medium text-[#172033]">
              Display Name
            </label>
            <input
              id="prof-name"
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] px-3.5 py-2.5 text-sm focus:border-[#14B8A6] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#172033]">Email Address</label>
            <p className="mt-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#64748B]">
              {profile.email}
            </p>
            <p className="mt-1 text-xs text-[#94A3B8]">
              Excluded from exported PDFs by default unless you explicitly opt in inside each builder.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prof-cat" className="block text-sm font-medium text-[#172033]">
                User Category
              </label>
              <select
                id="prof-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as UserCategory)}
                className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-sm focus:border-[#14B8A6] focus:outline-none"
              >
                <option value="Student">Student</option>
                <option value="Developer">Developer</option>
                <option value="Professional">Professional</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label htmlFor="prof-age" className="block text-sm font-medium text-[#172033]">
                Age Category
              </label>
              <select
                id="prof-age"
                value={ageBand}
                onChange={(e) => setAgeBand(e.target.value as AgeBand)}
                className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-sm focus:border-[#14B8A6] focus:outline-none"
              >
                <option value="Under 18">Under 18</option>
                <option value="18+">18+</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4">
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] px-4 py-2 text-sm font-medium text-[#172033] hover:bg-[#F8FAFC]"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-[#101B3D] px-5 py-2 text-sm font-medium text-white hover:bg-[#172554] disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Save Changes
            </button>
          </div>
        </form>

        <section className="rounded-xl border border-[#DC2626]/30 bg-white p-6">
          <h2 className="font-display text-lg font-semibold text-[#172033]">Account Deletion</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[#64748B]">
            Permanently deletes your profile, saved projects, achievements, uploaded private certificates, and portfolio/resume drafts. This action cannot be undone.
          </p>
          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-[#DC2626]/40 bg-[#DC2626]/5 px-4 py-2 text-sm font-medium text-[#DC2626] hover:bg-[#DC2626] hover:text-white transition-colors"
          >
            <Trash2 className="h-4 w-4" />
            Delete My Account
          </button>
        </section>

        <ConfirmDialog
          open={confirmDeleteOpen}
          title="Permanently delete your account?"
          description="All of your saved projects, achievements, private certificate files, and portfolio/resume drafts will be erased immediately."
          confirmLabel="Delete Account"
          busy={deleting}
          onConfirm={handleDeleteAccount}
          onCancel={() => setConfirmDeleteOpen(false)}
        />
      </div>
    </div>
  );
}
