import { Monitor, Moon, Sun } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { useState } from 'react';
import { applyTheme, readTheme, type ThemeChoice } from '@/lib/theme';
import { cn } from '@/lib/cn';

const CHOICES = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'auto', label: 'Automatic', icon: Monitor },
] as const;

/** Light, Dark or Automatic, remembered on this device. On the maroon binding: at the foot of the menu, or an icon in the top bar (compact). */
export function ThemeMenu({ className, compact = false }: { className?: string; compact?: boolean }) {
  const [choice, setChoice] = useState<ThemeChoice>(readTheme);
  const current = CHOICES.find((c) => c.value === choice) ?? CHOICES[2];

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        className={cn(
          'inline-flex items-center gap-2 rounded-control text-binding-ink-2 hover:bg-binding-hi hover:text-on-binding',
          compact ? 'size-(--control-h) justify-center' : 'h-9 px-3 text-small',
          className,
        )}
      >
        <current.icon aria-hidden className="size-4" strokeWidth={1.75} />
        <span className={cn(compact && 'sr-only')}>Theme: {current.label}</span>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          side="bottom"
          align="end"
          sideOffset={6}
          className="z-(--z-menu) min-w-44 rounded-card bg-surface p-1 text-ink shadow-menu"
        >
          <DropdownMenu.RadioGroup
            value={choice}
            onValueChange={(v) => {
              const next = v as ThemeChoice;
              setChoice(next);
              applyTheme(next);
            }}
          >
            {CHOICES.map(({ value, label, icon: Icon }) => (
              <DropdownMenu.RadioItem
                key={value}
                value={value}
                className={cn(
                  'flex h-(--control-h) cursor-pointer items-center gap-2.5 rounded-control px-3 outline-none select-none',
                  'data-highlighted:bg-surface-2 data-[state=checked]:font-semibold',
                )}
              >
                <Icon aria-hidden className="size-[18px]" strokeWidth={1.5} />
                {label}
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
