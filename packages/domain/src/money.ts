import { divRound, toSafeNumber } from './rounding';

declare const paiseBrand: unique symbol;

/**
 * An amount of money in paise (₹1 = 100 paise). Always a whole number.
 * The brand stops paise being mixed up with milligrams or plain numbers.
 * The database stores the same value as NUMERIC with 2 decimal places.
 */
export type Paise = number & { readonly [paiseBrand]: 'paise' };

export function paise(value: number): Paise {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`Paise must be a whole number, got ${value}`);
  }
  return value as Paise;
}

export const ZERO_PAISE = paise(0);

export function sumPaise(amounts: Iterable<Paise>): Paise {
  let total = 0n;
  for (const amount of amounts) total += BigInt(amount);
  return paise(toSafeNumber(total, 'Total'));
}

export function subtractPaise(a: Paise, b: Paise): Paise {
  return paise(toSafeNumber(BigInt(a) - BigInt(b), 'Amount'));
}

export function negatePaise(a: Paise): Paise {
  return paise(a === 0 ? 0 : -a);
}

/** Round to the nearest whole rupee (used for estimate totals and old gold values). */
export function roundToRupee(a: Paise): Paise {
  return paise(toSafeNumber(divRound(BigInt(a), 100n) * 100n, 'Amount'));
}

const TYPED_AMOUNT = /^(\d+)(?:\.(\d{1,2}))?$/;

/**
 * Read an amount typed by staff, such as "1,13,300.50", "₹ 500" or "500.5".
 * Returns null if it isn't a valid non-negative amount with at most 2 decimals.
 * Refunds and reversals are separate entries, so a typed amount is never negative.
 */
export function parseRupees(input: string): Paise | null {
  const match = TYPED_AMOUNT.exec(input.replace(/[\s,₹]/g, ''));
  if (!match) return null;
  const [, whole = '', fraction = ''] = match;
  const value = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  return value <= BigInt(Number.MAX_SAFE_INTEGER) ? paise(Number(value)) : null;
}

const DB_AMOUNT = /^(-)?(\d+)(?:\.(\d{1,2}))?$/;

/** Read a NUMERIC(…, 2) value as the database driver returns it, e.g. "1133.50". */
export function paiseFromDecimal(text: string): Paise {
  const match = DB_AMOUNT.exec(text.trim());
  if (!match) throw new RangeError(`Not a money value: "${text}"`);
  const [, sign, whole = '', fraction = ''] = match;
  const value = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  return paise(toSafeNumber(sign ? -value : value, 'Amount'));
}

/** Write paise as a NUMERIC(…, 2) value for the database, e.g. "1133.50". */
export function paiseToDecimal(a: Paise): string {
  const negative = a < 0;
  const abs = Math.abs(a);
  const rest = abs % 100;
  const rupees = (abs - rest) / 100;
  return `${negative ? '-' : ''}${rupees}.${String(rest).padStart(2, '0')}`;
}

const INDIAN_GROUPING = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

/**
 * Show an amount the Indian way: ₹1,13,300 or ₹1,13,300.50.
 * Paise are shown only when there are any. Negative amounts use a true minus sign.
 */
export function formatINR(a: Paise): string {
  const negative = a < 0;
  const abs = Math.abs(a);
  const rest = abs % 100;
  const rupees = (abs - rest) / 100;
  const paisePart = rest ? `.${String(rest).padStart(2, '0')}` : '';
  return `${negative ? '−' : ''}₹${INDIAN_GROUPING.format(rupees)}${paisePart}`;
}
