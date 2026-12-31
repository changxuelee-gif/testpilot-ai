import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11.5px] font-medium leading-5 whitespace-nowrap',
  {
    variants: {
      variant: {
        neutral: 'border-line bg-hover/70 text-slate-300',
        blue: 'border-blue-500/30 bg-blue-500/12 text-blue-200',
        cyan: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-200',
        green: 'border-emerald-500/30 bg-emerald-500/12 text-emerald-200',
        amber: 'border-amber-500/30 bg-amber-500/12 text-amber-200',
        red: 'border-red-500/30 bg-red-500/12 text-red-200',
        violet: 'border-violet-500/35 bg-violet-500/12 text-violet-200',
        outline: 'border-line bg-transparent text-muted',
      },
    },
    defaultVariants: { variant: 'neutral' },
  },
);

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { badgeVariants };
