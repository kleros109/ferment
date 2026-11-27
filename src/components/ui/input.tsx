import * as React from 'react';
import { cn } from '../../lib/utils';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        ref={ref}
        className={cn(
          'flex h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] px-3 py-2 text-[15px] text-[var(--ink-primary)] transition-[border-color,background-color] duration-150 file:border-0 file:bg-transparent file:text-[15px] file:font-medium placeholder:text-[var(--ink-muted)] focus-visible:outline-none focus-visible:border-[var(--border-strong)] disabled:cursor-not-allowed disabled:opacity-50',
          className
        )}
        {...props}
      />
    );
  }
);
Input.displayName = 'Input';
