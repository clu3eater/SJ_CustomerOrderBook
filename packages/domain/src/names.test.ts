import { describe, expect, it } from 'vitest';
import { CATEGORIES } from './metals';
import { findName, itemNames, tidyName } from './names';

describe('names typed on the order form (ORD-2, KAR-1, D38)', () => {
  it('tidies a new name: spaces trimmed and run together, the first letter a capital', () => {
    expect(tidyName('  nose   pin ')).toBe('Nose pin');
    expect(tidyName('Toe ring')).toBe('Toe ring');
    expect(tidyName('')).toBe('');
  });

  it('finds the name on the list that a typed one matches, ignoring case and spaces', () => {
    const list = ['Ring', 'Nose pin', 'Ramesh Soni'];
    expect(findName('ring', list)).toBe('Ring');
    expect(findName('  NOSE  pin', list)).toBe('Nose pin');
    expect(findName('ramesh soni', list)).toBe('Ramesh Soni');
    expect(findName('Rames', list)).toBeUndefined(); // only a whole name matches
    expect(findName('  ', list)).toBeUndefined();
  });

  it('lists the usual items first, then every other name used on an order, A to Z, each once', () => {
    expect(itemNames([])).toEqual([...CATEGORIES]);
    expect(itemNames(['Toe ring', 'Ring', 'nose pin', 'Nose pin', 'Kamarbandh', 'ring'])).toEqual([...CATEGORIES, 'Kamarbandh', 'nose pin', 'Toe ring']);
  });
});
