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

/** Light, Dark or Automatic, remembered on this device. Sits at the foot of the menu. */
export function ThemeMenu({ className }: { className?: string }) {
  const [choice, setChoice] = useState<ThemeChoice>(readTheme);
  const current = CHOICES.find((c) => c.value === choice) ?? CHOICES[2];

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        className={cn(
          'inline-flex h-8 items-center gap-1.5 border border-sidebar-ink-2 px-2.5 text-small text-sidebar-ink',
          'focus-visible:outline-gold',
          className,
        )}
      >
        <current.icon aria-hidden className="size-4" strokeWidth={1.5} />
        Theme: {current.label}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          side="top"
          align="start"
          sideOffset={6}
          className="z-(--z-menu) min-w-44 border border-ink bg-surface py-1 text-ink"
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
                  'flex h-(--control-h) cursor-pointer items-center gap-2.5 px-3 outline-none select-none',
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
