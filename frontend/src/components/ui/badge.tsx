import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { cn } from '@/shared/lib/cn';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors whitespace-nowrap',
  {
    variants: {
      variant: {
        default:
          'border-transparent bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]',
        secondary:
          'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]',
        outline: 'border-[var(--border-hairline)] text-[var(--text-primary)]',
        escrow:
          'border-[var(--status-escrow)]/30 bg-[var(--status-escrow)]/12 text-[var(--status-escrow)]',
        verified:
          'border-[var(--status-verified)]/30 bg-[var(--status-verified)]/12 text-[var(--status-verified)]',
        warning:
          'border-[var(--status-risk-medium)]/30 bg-[var(--status-risk-medium)]/12 text-[var(--status-risk-medium)]',
        destructive:
          'border-[var(--status-risk-high)]/30 bg-[var(--status-risk-high)]/12 text-[var(--status-risk-high)]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
