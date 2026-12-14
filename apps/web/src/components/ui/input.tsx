import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface InputProps extends Omit<ComponentProps<'input'>, 'prefix'> {
  /** Shown before the text, outside it: "₹". */
  prefix?: ReactNode;
  /** Shown after the text, outside it: "g". */
  suffix?: ReactNode;
  /** Numbers line up on the right. */
  align?: 'start' | 'end';
}

/** A 44 px field with 16 px text. The error state comes from aria-invalid (see Field). */
export function Input({ className, prefix, suffix, align = 'start', ...props }: InputProps) {
  return (
    <div
      className={cn(
        'flex h-(--field-h) items-center rounded-control border border-field bg-surface text-input text-ink',
        'focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus',
        'has-[input[aria-invalid=true]]:border-danger has-[input[aria-invalid=true]]:ring-1 has-[input[aria-invalid=true]]:ring-danger has-[input[aria-invalid=true]]:ring-inset',
        'has-[input:disabled]:opacity-45',
        className,
      )}
    >
      {prefix && <span className="pl-3 font-semibold text-ink-2 select-none">{prefix}</span>}
      <input
        className={cn(
          'h-full min-w-0 flex-1 bg-transparent px-3 outline-none placeholder:text-ink-2',
          align === 'end' && 'text-right tabular-nums',
        )}
        {...props}
      />
      {suffix && <span className="pr-3 font-semibold text-ink-2 select-none">{suffix}</span>}
    </div>
  );
}
