import { cn } from '../../lib/utils';

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string | number> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * Connected radio-group segmented control for switching modes, units, or presets.
 * Replaces clusters of separate bordered buttons with a single recessed track.
 */
export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  ariaLabel,
  size = 'md',
  className,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn(
        'grid rounded-xl bg-[var(--surface-subtle)] p-1 gap-1',
        className
      )}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              'rounded-lg text-[13px] font-semibold tabular-nums whitespace-nowrap px-2.5 text-center touch-manipulation select-none cursor-pointer transition-[background-color,color,box-shadow] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]',
              size === 'sm' ? 'h-8' : 'h-10',
              selected
                ? 'bg-[var(--surface-card)] text-[var(--ink-primary)] shadow-[0_1px_2px_rgb(0_0_0/0.08)]'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
