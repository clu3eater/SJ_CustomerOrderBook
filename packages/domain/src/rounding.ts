/**
 * Exact integer division with rounding: the only place amounts are rounded.
 *
 * Rule (PRD §7.8): round half away from zero. To be confirmed with the
 * shop's CA; if it changes, it changes here only.
 */
export function divRound(numerator: bigint, denominator: bigint): bigint {
  if (denominator === 0n) throw new RangeError('Division by zero');
  let n = numerator;
  let d = denominator;
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const quotient = n / d; // BigInt division truncates toward zero
  const remainder = n % d;
  const absRemainder = remainder < 0n ? -remainder : remainder;
  if (2n * absRemainder >= d) return n < 0n ? quotient - 1n : quotient + 1n;
  return quotient;
}

/** Turn a BigInt result back into a safe whole number, or fail loudly. */
export function toSafeNumber(value: bigint, what: string): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new RangeError(`${what} is too large to handle exactly: ${value}`);
  }
  return Number(value);
}
