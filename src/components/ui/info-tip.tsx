import { useState, type ReactNode } from 'react';
import { Info } from 'lucide-react';

/** Tap-to-reveal explanation. Keeps screens short; detail is one tap away. */
export function InfoTip({ children, label = 'More info' }: { children: ReactNode; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="inline">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={`inline-flex items-center justify-center w-6 h-6 -my-1 align-middle rounded-full touch-manipulation cursor-pointer transition-[background-color,color] duration-150 ${
          open
            ? 'text-[var(--ink-primary)] bg-[var(--surface-subtle)]'
            : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
        }`}
      >
        <Info className="w-3.5 h-3.5" />
      </button>
      {open && (
        <span className="block mt-2 p-3 rounded-xl bg-[var(--surface-subtle)] text-[13px] leading-relaxed font-normal text-[var(--ink-secondary)] max-w-[65ch]">
          {children}
        </span>
      )}
    </span>
  );
}
