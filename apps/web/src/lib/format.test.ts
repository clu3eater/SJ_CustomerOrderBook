import { describe, expect, it } from 'vitest';
import { dateTime, shortDate, timeOf } from './format';

describe('dates the way the shop reads them', () => {
  it('shows the weekday, day and month, and the year only when it is not this year', () => {
    expect(shortDate('2026-12-11', '2026-12-12')).toBe('Fri 11 Dec');
    expect(shortDate('2027-01-04', '2026-12-12')).toBe('Mon 4 Jan 2027');
  });
  it('shows a moment in shop time, which can be the next day in India', () => {
    expect(dateTime('2026-12-11T12:12:00Z', '2026-12-12')).toBe('Fri 11 Dec, 17:42');
    expect(dateTime('2026-12-11T19:00:00Z', '2026-12-12')).toBe('Sat 12 Dec, 00:30');
    expect(timeOf('2026-12-14T04:35:00Z')).toBe('10:05');
  });
});
