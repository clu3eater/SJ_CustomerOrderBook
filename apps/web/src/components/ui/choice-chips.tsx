import { RadioGroup } from 'radix-ui';
import { cn } from '@/lib/cn';

export interface Choice<T extends string> {
  value: T;
  label: string;
}

export interface ChoiceChipsProps<T extends string> {
  choices: readonly Choice<T>[];
  value: T | undefined;
  onValueChange: (value: T) => void;
  /** The group's name for screen readers, or the id of its visible label. */
  'aria-label'?: string;
  'aria-labelledby'?: string;
  className?: string;
}

/** One choice from a few (how it was paid, Money in / Money back). Arrow keys move between them. */
export function ChoiceChips<T extends string>({ choices, value, onValueChange, className, ...aria }: ChoiceChipsProps<T>) {
  return (
    <RadioGroup.Root
      {...aria}
      value={value ?? ''}
      onValueChange={(v) => onValueChange(v as T)}
      orientation="horizontal"
      className={cn('flex flex-wrap gap-2', className)}
    >
      {choices.map((choice) => (
        <RadioGroup.Item
          key={choice.value}
          value={choice.value}
          className={cn(
            'h-(--control-h) rounded-full border border-field bg-surface px-4 text-body font-medium text-ink transition-colors hover:bg-surface-2',
            'data-[state=checked]:border-brand data-[state=checked]:bg-brand data-[state=checked]:text-on-brand',
          )}
        >
          {choice.label}
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}
