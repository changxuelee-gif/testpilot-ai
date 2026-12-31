import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-control text-[13px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:pointer-events-none disabled:opacity-45 [&_svg]:h-4 [&_svg]:w-4',
  {
    variants: {
      variant: {
        primary: 'bg-brand text-white hover:bg-blue-400 active:bg-blue-600',
        secondary: 'border border-line bg-hover text-ink hover:border-slate-500/70 hover:bg-[#1c2b47]',
        outline: 'border border-line bg-transparent text-ink hover:border-brand/60 hover:bg-brand/10',
        ghost: 'text-muted hover:bg-hover hover:text-ink',
        danger: 'bg-danger text-white hover:bg-red-500 active:bg-red-600',
        'danger-outline': 'border border-danger/40 bg-danger/10 text-red-300 hover:bg-danger/20',
        ai: 'border border-brand-violet/70 bg-brand-violet/10 text-violet-200 hover:bg-brand-violet/20 hover:border-violet-400',
        link: 'h-auto px-0 text-blue-300 underline-offset-4 hover:text-cyan-300 hover:underline',
      },
      size: {
        sm: 'h-8 px-2.5 text-[12.5px] [&_svg]:h-3.5 [&_svg]:w-3.5',
        md: 'h-9 px-3.5',
        lg: 'h-11 px-5 text-sm [&_svg]:h-[18px] [&_svg]:w-[18px]',
        icon: 'h-9 w-9 p-0',
        'icon-sm': 'h-7 w-7 p-0 [&_svg]:h-3.5 [&_svg]:w-3.5',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, type = 'button', ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        ref={ref}
        className={cn(buttonVariants({ variant, size }), className)}
        {...(asChild ? {} : { type })}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';

export { buttonVariants };
