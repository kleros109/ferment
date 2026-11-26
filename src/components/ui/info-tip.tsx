import { useState, type ReactNode } from 'react';
import { Info } from 'lucide-react';

/** Tap-to-reveal explanation. Keeps screens short; the detail is one tap away. */
export function InfoTip({ children, label = 'More info' }: { children: ReactNode; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="inline">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={`inline-flex items-center justify-center w-6 h-6 -my-1 align-middle rounded-full touch-manipulation cursor-pointer transition-colors ${
          open ? 'text-amber-700 dark:text-amber-300 bg-amber-500/15' : 'text-stone-400 hover:text-stone-600 dark:hover:text-stone-200'
        }`}
      >
        <Info className="w-3.5 h-3.5" />
      </button>
      {open && (
        <span className="block mt-1.5 p-2.5 rounded-lg bg-stone-100 dark:bg-stone-800/80 text-[12px] leading-relaxed font-normal text-stone-700 dark:text-stone-300 normal-case tracking-normal">
          {children}
        </span>
      )}
    </span>
  );
}
