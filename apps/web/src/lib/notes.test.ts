import { describe, expect, it } from 'vitest';
import { comingWords, lastNoteOf, noteDay } from './notes';
import type { HistoryLine } from './orders';

const today = '2026-12-15';

describe('notes after calling the customer (STA-7)', () => {
  it('says the day they will come, and when it has gone by', () => {
    expect(comingWords('2026-12-15', today)).toEqual({ words: 'Coming today', passed: false });
    expect(comingWords('2026-12-16', today)).toEqual({ words: 'Coming tomorrow', passed: false });
    expect(comingWords('2026-12-17', today)).toEqual({ words: 'Coming Thu 17 Dec', passed: false });
    expect(comingWords('2026-12-14', today)).toEqual({ words: 'Was coming Mon 14 Dec', passed: true });
    expect(comingWords('2027-01-04', today).words).toBe('Coming Mon 4 Jan 2027');
  });

  it('says when the note was written, in the shop’s day', () => {
    expect(noteDay('2026-12-15T04:30:00Z', today)).toBe('Today');
    // 23:30 on the 14th in India is still the 14th.
    expect(noteDay('2026-12-14T18:00:00Z', today)).toBe('Yesterday');
    expect(noteDay('2026-12-14T19:00:00Z', today)).toBe('Today');
    expect(noteDay('2026-12-11T05:00:00Z', today)).toBe('Fri 11 Dec');
  });

  it('finds the newest note in the history', () => {
    const at = '2026-12-15T05:00:00Z';
    const line = (id: string, kind: HistoryLine['kind'], details: Record<string, unknown>, by = 'Asha'): HistoryLine => ({ id, kind, from: null, to: null, details, at, by });
    expect(lastNoteOf([line('3', 'payment', { amount: 100 })])).toBeNull();
    expect(
      lastNoteOf([line('5', 'step', { action: 'advance' }), line('4', 'note', { text: 'Will come Thursday', comingOn: '2026-12-17' }, 'Kiran'), line('2', 'note', { text: 'No answer', comingOn: null })]),
    ).toEqual({ text: 'Will come Thursday', comingOn: '2026-12-17', at, by: 'Kiran' });
  });
});
