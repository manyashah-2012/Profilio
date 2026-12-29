import { useEffect, useState } from 'react';
import { AlertCircle, Check, Loader2, X } from 'lucide-react';
import { api } from '../lib/api.ts';

interface AiEnhanceModalProps {
  open: boolean;
  fieldLabel: string;
  fieldType: 'about' | 'summary' | 'project' | 'achievement' | 'grammar';
  originalText: string;
  onApply: (enhancedText: string) => void;
  onClose: () => void;
}

export function AiEnhanceModal({
  open,
  fieldLabel,
  fieldType,
  originalText,
  onApply,
  onClose,
}: AiEnhanceModalProps) {
  const [mode, setMode] = useState<'polish' | 'grammar'>(fieldType === 'grammar' ? 'grammar' : 'polish');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setError(null);
      setSuggestion(null);
      setLoading(false);
      return;
    }
    setMode(fieldType === 'grammar' ? 'grammar' : 'polish');
    setSuggestion(null);
    setError(null);
  }, [open, fieldType, originalText]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  async function runEnhancement(selectedMode: 'polish' | 'grammar') {
    if (originalText.trim().length < 5) {
      setError('Write at least a short sentence before requesting a suggestion.');
      return;
    }
    setLoading(true);
    setError(null);
    setSuggestion(null);
    try {
      const res = await api.enhanceText(
        originalText,
        selectedMode === 'grammar' ? 'grammar' : fieldType
      );
      setSuggestion(res.enhancedText);
    } catch (err) {
      setError((err as Error).message || 'Could not generate a suggestion right now.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#101B3D]/50 px-4 py-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-enhance-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] px-6 py-4">
          <div>
            <h2 id="ai-enhance-title" className="font-display text-lg font-semibold text-[#172033]">
              Polish Text — {fieldLabel}
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Improves clarity, flow, and grammar only. Never invents skills, dates, or achievements.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#172033] transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-lg bg-[#F1F5F9] p-1">
              <button
                type="button"
                onClick={() => setMode('polish')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'polish'
                    ? 'bg-white text-[#101B3D] shadow-sm'
                    : 'text-[#64748B] hover:text-[#172033]'
                }`}
              >
                Clarity & Flow
              </button>
              <button
                type="button"
                onClick={() => setMode('grammar')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'grammar'
                    ? 'bg-white text-[#101B3D] shadow-sm'
                    : 'text-[#64748B] hover:text-[#172033]'
                }`}
              >
                Grammar & Spelling Only
              </button>
            </div>

            <button
              type="button"
              onClick={() => runEnhancement(mode)}
              disabled={loading || originalText.trim().length < 5}
              className="inline-flex items-center gap-2 rounded-lg bg-[#14B8A6] px-4 py-2 text-sm font-medium text-white hover:bg-[#0D9488] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {loading ? 'Reviewing...' : suggestion ? 'Try Again' : 'Generate Suggestion'}
            </button>
          </div>

          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-[#DC2626]/30 bg-[#DC2626]/5 px-4 py-3 text-sm text-[#DC2626]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-medium text-[#64748B]">Original Text</p>
              <div className="min-h-[140px] rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-sm leading-relaxed text-[#172033] whitespace-pre-wrap">
                {originalText.trim() || 'No text entered yet.'}
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-medium text-[#64748B]">Suggested Revision</p>
              <div className="min-h-[140px] rounded-lg border border-[#E2E8F0] bg-white p-3.5 text-sm leading-relaxed text-[#172033] whitespace-pre-wrap">
                {loading ? (
                  <span className="text-[#94A3B8]">Drafting a clearer version from your exact words...</span>
                ) : suggestion ? (
                  suggestion
                ) : (
                  <span className="text-[#94A3B8]">
                    Select a mode and click Generate Suggestion. Nothing changes until you approve it.
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] bg-[#F8FAFC] px-6 py-4">
          <p className="text-xs text-[#64748B]">
            Only this text snippet is sent for editing.
          </p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-medium text-[#172033] hover:bg-[#F1F5F9] transition-colors whitespace-nowrap shrink-0"
            >
              Keep Original
            </button>
            <button
              type="button"
              disabled={!suggestion || loading}
              onClick={() => {
                if (suggestion) {
                  onApply(suggestion);
                  onClose();
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#101B3D] px-4 py-2 text-sm font-medium text-white hover:bg-[#172554] transition-colors whitespace-nowrap shrink-0 disabled:opacity-45"
            >
              <Check className="h-4 w-4" />
              Apply Changes
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
