import { ArrowLeft, Mail } from 'lucide-react';
import type { LegalPageKey } from '../types/proflio.ts';

interface LegalPageProps {
  page: LegalPageKey;
  onBack: () => void;
}

export function LegalPageView({ page, onBack }: LegalPageProps) {
  if (page === 'about') {
    return (
      <div className="min-h-[calc(100vh-140px)] bg-[#F8FAFC]">
        <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#64748B] hover:text-[#101B3D] transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>

          <h1 className="mt-6 font-display text-3xl font-bold tracking-tight text-[#101B3D]">
            About Us
          </h1>
          <p className="mt-1.5 text-sm text-[#0D9488]">Created by Manya Shah</p>

          <div className="mt-8 space-y-7 rounded-xl border border-[#E2E8F0] bg-white p-6 sm:p-8">
            <section className="space-y-2">
              <h2 className="font-display text-lg font-semibold text-[#172033]">
                Why Proflio Exists
              </h2>
              <p className="text-sm leading-relaxed text-[#64748B]">
                Students, developers, and professionals spend hours rewriting the same projects, awards, and certificates every time a new application, internship, or showcase comes up. Proflio was created by Manya Shah to solve that once and for all: organize everything cleanly in one place, choose only what matters for each opportunity, and export crisp, publication-quality portfolio and resume PDFs in seconds.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg font-semibold text-[#172033]">
                Built for Clarity & Restraint
              </h2>
              <p className="text-sm leading-relaxed text-[#64748B]">
                Every template—six portfolio layouts and five resume designs—is formatted for clean A4 sizing, selectable text, clickable links, and readable typography without clutter or unnecessary decoration.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg font-semibold text-[#172033]">
                You Stay in Complete Control
              </h2>
              <p className="text-sm leading-relaxed text-[#64748B]">
                Proflio never invents skills, qualifications, or achievements, and never adds your email or personal details to an exported PDF unless you explicitly choose to include them. Optional text polishing always shows your original words side-by-side and only applies changes after your approval.
              </p>
            </section>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-140px)] bg-[#F8FAFC]">
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#64748B] hover:text-[#101B3D] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>

        <h1 className="mt-6 font-display text-3xl font-bold tracking-tight text-[#101B3D]">
          Contact & Support
        </h1>
        <p className="mt-1.5 text-sm text-[#0D9488]">We are here to help</p>

        <div className="mt-8 space-y-6 rounded-xl border border-[#E2E8F0] bg-white p-6 sm:p-8">
          <section className="space-y-2">
            <h2 className="font-display text-lg font-semibold text-[#172033]">
              Email Support
            </h2>
            <p className="text-sm leading-relaxed text-[#64748B]">
              Have a question, found a formatting issue, or want to share feedback on Proflio? Write to us directly and include a short description of how we can help.
            </p>
            <a
              href="mailto:profilio.resume@gmail.com"
              className="mt-3 inline-flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-sm font-medium text-[#101B3D] hover:border-[#14B8A6] hover:text-[#0D9488] transition-colors"
            >
              <Mail className="h-4 w-4 text-[#14B8A6]" />
              profilio.resume@gmail.com
            </a>
          </section>

          <section className="space-y-2 border-t border-[#E2E8F0] pt-6">
            <h2 className="font-display text-lg font-semibold text-[#172033]">
              Account Deletion
            </h2>
            <p className="text-sm leading-relaxed text-[#64748B]">
              Signed-in users can permanently delete their account and all saved projects, certificates, and drafts anytime from Profile & Settings.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
