import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-[15px] font-semibold transition-[background-color,border-color,color,transform,opacity] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-strong)] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-40 touch-manipulation select-none cursor-pointer',
  {
    variants: {
      variant: {
        default:
          'bg-amber-600 text-white hover:opacity-90 active:scale-[0.98] dark:bg-amber-500 dark:text-stone-950',
        secondary:
          'bg-[var(--surface-subtle)] text-[var(--ink-primary)] hover:bg-stone-200 dark:hover:bg-stone-800 active:scale-[0.98]',
        outline:
          'border border-[var(--border-hairline)] bg-[var(--surface-card)] hover:bg-[var(--surface-subtle)] text-[var(--ink-primary)] active:scale-[0.98]',
        ghost:
          'hover:bg-[var(--surface-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] active:scale-[0.98]',
        link: 'text-[var(--ink-primary)] underline-offset-4 hover:underline p-0 h-auto',
        destructive:
          'bg-amber-600 text-white hover:opacity-90 active:scale-[0.98] dark:bg-amber-500 dark:text-stone-950',
        amber:
          'bg-[var(--surface-subtle)] text-[var(--ink-primary)] border border-[var(--border-hairline)] hover:border-[var(--ink-muted)] active:scale-[0.98]',
        emerald:
          'bg-amber-600 text-white hover:opacity-90 active:scale-[0.98] dark:bg-amber-500 dark:text-stone-950',
      },
      size: {
        default: 'h-10 px-4',
        sm: 'h-9 rounded-lg px-3 text-[13px]',
        lg: 'h-12 rounded-xl px-5 text-[15px]',
        icon: 'h-10 w-10 p-0 shrink-0',
        'icon-sm': 'h-8 w-8 rounded-lg p-0 shrink-0',
        'icon-lg': 'h-11 w-11 rounded-xl p-0 shrink-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

export { buttonVariants };
