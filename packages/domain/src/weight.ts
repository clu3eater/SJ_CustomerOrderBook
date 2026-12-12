import { toSafeNumber } from './rounding';

declare const mgBrand: unique symbol;

/**
 * A weight in milligrams (1 g = 1000 mg). Always a whole number, never rounded.
 * The database stores the same value in grams as NUMERIC with 3 decimal places.
 */
export type Mg = number & { readonly [mgBrand]: 'mg' };

export function mg(value: number): Mg {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`Weight in mg must be a whole number, got ${value}`);
  }
  return value as Mg;
}

export const ZERO_MG = mg(0);

const TYPED_GRAMS = /^(\d+)(?:\.(\d{1,3}))?$/;

/**
 * Read a weight typed in grams, such as "10.456" or "0.5".
 * Returns null unless it is a non-negative number with at most 3 decimals.
 */
export function parseGrams(input: string): Mg | null {
  const match = TYPED_GRAMS.exec(input.trim());
  if (!match) return null;
  const [, whole = '', fraction = ''] = match;
  const value = BigInt(whole) * 1000n + BigInt(fraction.padEnd(3, '0'));
  return value <= BigInt(Number.MAX_SAFE_INTEGER) ? mg(Number(value)) : null;
}

const DB_GRAMS = /^(-)?(\d+)(?:\.(\d{1,3}))?$/;

/** Read a NUMERIC(…, 3) gram value as the database driver returns it, e.g. "10.456". */
export function gramsFromDecimal(text: string): Mg {
  const match = DB_GRAMS.exec(text.trim());
  if (!match) throw new RangeError(`Not a weight value: "${text}"`);
  const [, sign, whole = '', fraction = ''] = match;
  const value = BigInt(whole) * 1000n + BigInt(fraction.padEnd(3, '0'));
  return mg(toSafeNumber(sign ? -value : value, 'Weight'));
}

/** Write milligrams as a NUMERIC(…, 3) gram value, e.g. "10.456". */
export function gramsToDecimal(w: Mg): string {
  const negative = w < 0;
  const abs = Math.abs(w);
  const rest = abs % 1000;
  const grams = (abs - rest) / 1000;
  return `${negative ? '-' : ''}${grams}.${String(rest).padStart(3, '0')}`;
}

/** Show a weight with all 3 decimals: "10.456 g". Weights are never shortened. */
export function formatGrams(w: Mg): string {
  return `${gramsToDecimal(w).replace('-', '−')} g`;
}

/** Net weight = gross − stone (PRD ORD-4). Stone weight can't exceed gross. */
export function netWeight(gross: Mg, stone: Mg): Mg {
  if (gross < 0 || stone < 0) throw new RangeError('Weights cannot be negative');
  if (stone > gross) throw new RangeError('Stone weight cannot be more than the gross weight');
  return mg(gross - stone);
}

export function sumMg(weights: Iterable<Mg>): Mg {
  let total = 0n;
  for (const w of weights) total += BigInt(w);
  return mg(toSafeNumber(total, 'Total weight'));
}
