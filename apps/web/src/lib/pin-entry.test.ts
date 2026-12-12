import { describe, expect, it } from 'vitest';
import { keyFromKeyboard, nextPin } from './pin-entry';

describe('the PIN pad', () => {
  it('adds digits up to 4 and no more', () => {
    let pin = '';
    for (const k of ['1', '2', '3', '4', '5'] as const) pin = nextPin(pin, k);
    expect(pin).toBe('1234');
  });

  it('deletes the last digit and clears', () => {
    expect(nextPin('123', 'delete')).toBe('12');
    expect(nextPin('', 'delete')).toBe('');
    expect(nextPin('123', 'clear')).toBe('');
  });

  it('takes digits and Backspace from a keyboard, and nothing else', () => {
    expect(keyFromKeyboard('7')).toBe('7');
    expect(keyFromKeyboard('Backspace')).toBe('delete');
    expect(keyFromKeyboard('Delete')).toBe('delete');
    expect(keyFromKeyboard('a')).toBeUndefined();
    expect(keyFromKeyboard('Enter')).toBeUndefined();
  });
});
