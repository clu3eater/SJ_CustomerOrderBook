import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

/** Flat buttons with soft corners (docs/DESIGN_SYSTEM.md §9); they dip a little when pressed. The main button always names the action. */
export const buttonVariants = cva(
  [
    'inline-flex shrink-0 items-center justify-center gap-2 rounded-control border font-semibold whitespace-nowrap select-none',
    'transition-[color,background-color,border-color,scale] active:scale-[0.98] [&_svg]:size-[18px] [&_svg]:shrink-0',
    'disabled:pointer-events-none disabled:opacity-45',
    'aria-busy:cursor-progress aria-busy:opacity-100',
  ],
  {
    variants: {
      variant: {
        primary: 'border-brand bg-brand text-on-brand hover:border-brand-hover hover:bg-brand-hover',
        secondary: 'border-rule bg-surface text-ink hover:border-field',
        quiet: 'border-transparent bg-transparent text-ink hover:bg-surface-2',
        danger: 'border-danger/40 bg-surface text-danger hover:border-danger hover:bg-danger-tint',
      },
      size: {
        md: 'h-(--control-h) px-4 text-body',
        big: 'h-(--control-big-h) px-6 text-input font-semibold',
      },
    },
    compoundVariants: [{ variant: 'quiet', size: 'md', className: 'px-2' }],
    defaultVariants: { variant: 'secondary', size: 'md' },
  },
);

export interface ButtonProps extends ComponentProps<'button'>, VariantProps<typeof buttonVariants> {
  /** Render the child (e.g. a link) with the button's look. */
  asChild?: boolean;
  /** While saving: the button can't be pressed again and says so. */
  busy?: boolean;
  busyLabel?: string;
}

export function Button({
  className,
  variant,
  size,
  asChild = false,
  busy = false,
  busyLabel = 'Saving…',
  disabled,
  type = 'button',
  children,
  ...props
}: ButtonProps) {
  const classes = cn(buttonVariants({ variant, size }), className);
  if (asChild) {
    return (
      <Slot.Root className={classes} {...props}>
        {children}
      </Slot.Root>
    );
  }
  return (
    <button
      type={type}
      className={classes}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...props}
    >
      {busy ? busyLabel : children}
    </button>
  );
}
