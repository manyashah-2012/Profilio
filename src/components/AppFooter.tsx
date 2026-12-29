import type { AppView } from '../types/proflio.ts';

interface AppFooterProps {
  onNavigate: (view: AppView) => void;
}

export function AppFooter({ onNavigate }: AppFooterProps) {
  const links: Array<{ label: string; view: AppView }> = [
    { label: 'About Us', view: 'about' },
    { label: 'Contact & Support', view: 'contact' },
  ];

  return (
    <footer className="border-t border-[#E2E8F0] bg-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#64748B]">
          <span className="font-display font-semibold text-[#101B3D]">Proflio</span>
          <span aria-hidden="true">·</span>
          <span>Created by Manya Shah</span>
        </div>
        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#64748B]"
        >
          {links.map((item) => (
            <button
              key={item.view}
              type="button"
              onClick={() => onNavigate(item.view)}
              className="hover:text-[#101B3D] transition-colors whitespace-nowrap shrink-0"
            >
              {item.label}
            </button>
          ))}
        </nav>
      </div>
    </footer>
  );
}
