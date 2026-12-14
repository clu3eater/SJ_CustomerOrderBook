import { Check } from 'lucide-react';
import { Checkbox as CheckboxPrimitive } from 'radix-ui';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface CheckboxProps extends ComponentProps<typeof CheckboxPrimitive.Root> {
  label: ReactNode;
}

/** A square box with its label on the same line; the whole line is the target (44 px). */
export function Checkbox({ label, className, ...props }: CheckboxProps) {
  return (
    <label className={cn('inline-flex min-h-(--field-h) items-center gap-2.5 text-body text-ink', className)}>
      <CheckboxPrimitive.Root
        className={cn(
          'grid size-5 shrink-0 place-content-center rounded-[6px] border-[1.5px] border-field bg-surface text-on-brand',
          'data-[state=checked]:border-brand data-[state=checked]:bg-brand disabled:opacity-45',
        )}
        {...props}
      >
        <CheckboxPrimitive.Indicator>
          <Check aria-hidden className="size-3.5" strokeWidth={2.5} />
        </CheckboxPrimitive.Indicator>
      </CheckboxPrimitive.Root>
      {label}
    </label>
  );
}
