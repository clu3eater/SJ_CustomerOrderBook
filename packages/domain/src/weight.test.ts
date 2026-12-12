import { describe, expect, it } from 'vitest';
import { formatGrams, gramsFromDecimal, gramsToDecimal, mg, netWeight, parseGrams, sumMg } from './weight';

describe('parseGrams', () => {
  it.each([
    ['10.456', 10_456],
    ['10.45', 10_450],
    ['0.5', 500],
    ['120', 120_000],
    [' 32.540 ', 32_540],
  ])('reads "%s" as %i mg', (text, expected) => {
    expect(parseGrams(text)).toBe(expected);
  });

  it.each(['', '-1', '10.4567', 'ten', '1,000'])('rejects "%s"', (text) => {
    expect(parseGrams(text)).toBeNull();
  });
});

describe('showing weights', () => {
  it('always shows 3 decimals and never rounds', () => {
    expect(formatGrams(mg(10_456))).toBe('10.456 g');
    expect(formatGrams(mg(500))).toBe('0.500 g');
    expect(formatGrams(mg(-150))).toBe('−0.150 g');
  });

  it('round-trips database decimals exactly', () => {
    for (const value of [0, 1, 10_456, 120_000_000, -150]) {
      expect(gramsFromDecimal(gramsToDecimal(mg(value)))).toBe(value);
    }
    expect(gramsFromDecimal('10.4')).toBe(10_400);
    expect(() => gramsFromDecimal('10.4567')).toThrow(RangeError);
  });
});

describe('netWeight', () => {
  it('is gross minus stone', () => {
    expect(netWeight(mg(32_540), mg(820))).toBe(31_720);
    expect(netWeight(mg(15_000), mg(0))).toBe(15_000);
  });

  it('refuses a stone heavier than the piece', () => {
    expect(() => netWeight(mg(100), mg(200))).toThrow(RangeError);
  });

  it('sums exactly', () => {
    expect(sumMg([mg(10_456), mg(1), mg(543)])).toBe(11_000);
  });
});
