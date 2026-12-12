import { describe, expect, it } from 'vitest';
import {
  formatINR,
  negatePaise,
  paise,
  paiseFromDecimal,
  paiseToDecimal,
  parseRupees,
  roundToRupee,
  subtractPaise,
  sumPaise,
} from './money';
import { divRound } from './rounding';

describe('divRound (half away from zero)', () => {
  it.each([
    [5n, 2n, 3n],
    [-5n, 2n, -3n],
    [4n, 3n, 1n],
    [5n, 3n, 2n],
    [-4n, 3n, -1n],
    [7n, -2n, -4n],
    [0n, 9n, 0n],
  ])('%s / %s = %s', (n, d, expected) => {
    expect(divRound(n, d)).toBe(expected);
  });

  it('refuses division by zero', () => {
    expect(() => divRound(1n, 0n)).toThrow(RangeError);
  });
});

describe('paise', () => {
  it('only accepts whole numbers', () => {
    expect(() => paise(10.5)).toThrow(RangeError);
    expect(() => paise(Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
  });
});

describe('parseRupees', () => {
  it.each([
    ['500', 50_000],
    ['500.5', 50_050],
    ['500.05', 50_005],
    ['1,13,300.50', 11_330_050],
    ['₹ 25,000', 2_500_000],
    ['0', 0],
  ])('reads "%s" as %i paise', (text, expected) => {
    expect(parseRupees(text)).toBe(expected);
  });

  it.each(['', 'abc', '-500', '10.123', '1.2.3', '99999999999999999999'])('rejects "%s"', (text) => {
    expect(parseRupees(text)).toBeNull();
  });
});

describe('formatINR', () => {
  it.each([
    [11_330_000, '₹1,13,300'],
    [11_330_050, '₹1,13,300.50'],
    [5, '₹0.05'],
    [0, '₹0'],
    [-2_000_000, '−₹20,000'],
    [1_000_000_000_00, '₹1,00,00,00,000'],
  ])('%i paise → %s', (value, expected) => {
    expect(formatINR(paise(value))).toBe(expected);
  });
});

describe('database decimals', () => {
  it('round-trips exactly', () => {
    for (const value of [0, 5, 50, 11_330_050, -2_000_000, Number.MAX_SAFE_INTEGER]) {
      expect(paiseFromDecimal(paiseToDecimal(paise(value)))).toBe(value);
    }
  });

  it('reads what the driver returns', () => {
    expect(paiseFromDecimal('1133.50')).toBe(113_350);
    expect(paiseFromDecimal('1133.5')).toBe(113_350);
    expect(paiseFromDecimal('-200.00')).toBe(-20_000);
    expect(() => paiseFromDecimal('1.234')).toThrow(RangeError);
  });

  it('writes two decimals', () => {
    expect(paiseToDecimal(paise(113_350))).toBe('1133.50');
    expect(paiseToDecimal(paise(-5))).toBe('-0.05');
  });
});

describe('arithmetic', () => {
  it('adds and subtracts exactly', () => {
    expect(sumPaise([paise(10), paise(20), paise(-5)])).toBe(25);
    expect(subtractPaise(paise(100), paise(250))).toBe(-150);
    expect(negatePaise(paise(0))).toBe(0);
    expect(Object.is(negatePaise(paise(0)), -0)).toBe(false);
  });

  it('rounds to the rupee, half away from zero', () => {
    expect(roundToRupee(paise(11_330_049))).toBe(11_330_000);
    expect(roundToRupee(paise(11_330_050))).toBe(11_330_100);
    expect(roundToRupee(paise(-150))).toBe(-200);
  });
});
