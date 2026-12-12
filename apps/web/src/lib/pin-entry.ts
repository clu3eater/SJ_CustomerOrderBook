import { PIN_LENGTH } from '@jcoms/domain';

/** A key on the PIN pad, or its keyboard twin: a digit, Backspace ("delete") or Esc ("clear"). */
export type PinKey = `${0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9}` | 'delete' | 'clear';

/** The digits after a key press. Never more than 4. */
export function nextPin(pin: string, key: PinKey): string {
  if (key === 'clear') return '';
  if (key === 'delete') return pin.slice(0, -1);
  return pin.length >= PIN_LENGTH ? pin : pin + key;
}

/** Keyboard keys the pad listens to, as pad keys. Number-pad digits come through as digits too. */
export function keyFromKeyboard(key: string): PinKey | undefined {
  if (/^[0-9]$/.test(key)) return key as PinKey;
  if (key === 'Backspace' || key === 'Delete') return 'delete';
  return undefined;
}
