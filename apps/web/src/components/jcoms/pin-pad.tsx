import { initials, PIN_LENGTH } from '@jcoms/domain';
import { CircleX, Lock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { keyFromKeyboard, nextPin, type PinKey } from '@/lib/pin-entry';

/*
 * Signing in and switching staff (docs/DESIGN_SYSTEM.md §9: PinPad, StaffTiles).
 * The PIN pad is the only centred thing in the app.
 */

export interface TileStaff {
  id: number;
  name: string;
  /** Too many wrong PINs: shown on the tile, and it can't be picked until then. */
  lockedUntil?: string | null;
}

/** Big name tiles to tap. The chosen one has a maroon edge. */
export function StaffTiles({ staff, chosen, onChoose }: { staff: TileStaff[]; chosen: number | null; onChoose: (id: number) => void }) {
  return (
    <div role="group" aria-label="Who's using this device?" className="grid grid-cols-2 gap-3 tablet:grid-cols-3">
      {staff.map((s) => (
        <button
          key={s.id}
          type="button"
          aria-pressed={s.id === chosen}
          onClick={() => onChoose(s.id)}
          className={cn(
            'flex min-h-[88px] flex-col items-start gap-2 rounded-card border border-rule bg-surface p-4 text-left font-semibold text-ink hover:border-field',
            'aria-pressed:border-brand aria-pressed:ring-1 aria-pressed:ring-brand aria-pressed:ring-inset',
          )}
        >
          <span aria-hidden className="grid size-10 place-content-center rounded-full bg-brand text-heading text-on-brand">
            {initials(s.name)}
          </span>
          <span className="break-words">{s.name}</span>
          {s.lockedUntil && (
            <span className="flex items-center gap-1 text-small font-normal text-ink-2">
              <Lock aria-hidden className="size-3.5" strokeWidth={1.5} />
              Locked until {timeOf(s.lockedUntil)}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

/** "10:35", the shop's time. */
export function timeOf(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' }).format(new Date(iso));
}

export interface PinPadProps {
  /** "Asha, enter your PIN". */
  title: string;
  /** Called with all 4 digits. The pad clears itself if it rejects them. */
  onComplete: (pin: string) => Promise<boolean>;
  onCancel: () => void;
  error?: string | null;
  busy?: boolean;
}

/**
 * 4 dots, then 1–9, Delete, 0, Cancel. It sends the PIN as soon as the 4th digit is in.
 * A keyboard works too: digits, Backspace, and Esc to cancel.
 */
export function PinPad({ title, onComplete, onCancel, error, busy }: PinPadProps) {
  const [pin, setPin] = useState('');
  // The digits so far, read by every key press: fast typing can press twice before the screen redraws.
  const entered = useRef('');
  const sending = useRef(false);

  const update = (next: string) => {
    entered.current = next;
    setPin(next);
  };

  const press = (key: PinKey) => {
    if (busy || sending.current) return;
    const before = entered.current;
    const next = nextPin(before, key);
    update(next);
    if (next.length === PIN_LENGTH && before.length < PIN_LENGTH) {
      sending.current = true;
      void onComplete(next).then((accepted) => {
        sending.current = false;
        if (!accepted) update('');
      });
    }
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.target instanceof HTMLInputElement) return;
      if (event.key === 'Escape') return; // dialogs close on Esc themselves; the full screen ignores it
      const key = keyFromKeyboard(event.key);
      if (!key) return;
      event.preventDefault();
      press(key);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const keyClass = 'h-16 rounded-card border border-rule bg-surface text-[24px] font-medium text-ink hover:bg-surface-2 disabled:opacity-45';

  return (
    <div className="grid justify-items-center gap-4 pt-2">
      <p className="text-heading text-ink">{title}</p>
      <div role="img" aria-label={`${pin.length} of ${PIN_LENGTH} digits entered`} className="flex gap-4">
        {Array.from({ length: PIN_LENGTH }, (_, i) => (
          <span key={i} aria-hidden className={cn('size-4 rounded-[50%] border-[1.5px] border-ink', i < pin.length && 'bg-ink')} />
        ))}
      </div>
      <p role="alert" className="flex min-h-6 items-center gap-1 text-small text-danger">
        {error && (
          <>
            <CircleX aria-hidden className="size-4 shrink-0" strokeWidth={1.5} />
            {error}
          </>
        )}
      </p>
      <div className="grid grid-cols-[repeat(3,72px)] gap-2.5">
        {(['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const).map((d) => (
          <button key={d} type="button" className={keyClass} disabled={busy} onClick={() => press(d)}>
            {d}
          </button>
        ))}
        <button type="button" className={cn(keyClass, 'text-body')} disabled={busy} onClick={() => press('delete')}>
          Delete
        </button>
        <button type="button" className={keyClass} disabled={busy} onClick={() => press('0')}>
          0
        </button>
        <button type="button" className={cn(keyClass, 'text-body')} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}
