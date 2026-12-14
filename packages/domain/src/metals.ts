import { z } from 'zod';
import { MAX_PAISE } from './limits';
import type { Paise } from './money';

/**
 * Metal types and their rates (PRD ORD-2, RATE-1…4, D39). The owner keeps the list of metal types
 * in Settings; each writes its rate in its own unit, as on a rate board (gold per 10 g, silver per kg).
 * Today's rate is typed in each morning (no internet, D18) and fills in the rate an item is booked at.
 * A rate is only recorded: nothing is worked out from it (no price calculator, D24).
 */

/** The units a rate can be written in, and how many milligrams each is. */
export const RATE_UNITS = [
  { id: '1g', label: 'per gram', short: '/g', mg: 1_000 },
  { id: '10g', label: 'per 10 g', short: '/10 g', mg: 10_000 },
  { id: '1kg', label: 'per kg', short: '/kg', mg: 1_000_000 },
] as const;

export type RateUnit = (typeof RATE_UNITS)[number]['id'];

export function isRateUnit(value: string): value is RateUnit {
  return RATE_UNITS.some((u) => u.id === value);
}

/** "per 10 g" (or the short "/10 g" beside a number). */
export function rateUnitLabel(unit: RateUnit, short = false): string {
  const found = RATE_UNITS.find((u) => u.id === unit);
  if (!found) throw new RangeError(`Unknown rate unit: ${unit}`);
  return short ? found.short : found.label;
}

/** A metal type's id: one of the starting four below, or `m5`, `m6`… for those the owner adds. */
export type MetalId = string;

/** The metal types the shop starts with (migration 0008), with the ids of the first fixed list. */
export const STARTING_METALS = [
  { id: 'g24', name: 'Gold 24K', unit: '10g' },
  { id: 'g22', name: 'Gold 22K', unit: '10g' },
  { id: 'g18', name: 'Gold 18K', unit: '10g' },
  { id: 'silver', name: 'Silver', unit: '1kg' },
] as const satisfies readonly { id: MetalId; name: string; unit: RateUnit }[];

const UNIT_IDS = RATE_UNITS.map((u) => u.id) as [RateUnit, ...RateUnit[]];

/** A rate: a whole number of paise for one unit of the metal, never zero. */
export const rateSchema = z.number().int().positive('Enter the rate').max(MAX_PAISE, 'That rate is too large');
export const rateUnitSchema = z.enum(UNIT_IDS, 'Pick how the rate is written');

/** A metal type as the owner adds or changes it in Settings (RATE-1). */
export const metalSchema = z.object({
  name: z
    .string()
    .transform((s) => s.trim().replace(/\s+/g, ' '))
    .pipe(z.string().min(1, 'Enter the name').max(30, 'Keep the name to 30 letters or fewer')),
  unit: rateUnitSchema,
  /** Hidden metal types stay on the orders that have them, but can't be picked for new items. */
  hidden: z.boolean().default(false),
});
export type MetalInput = z.input<typeof metalSchema>;

/** Today's rates (RATE-2): one or more metal types at once. A metal left out keeps the rate it has. */
export const todayRatesSchema = z.object({
  rates: z
    .array(z.object({ metal: z.string().min(1).max(20), rate: rateSchema }))
    .min(1, 'Enter at least one rate')
    .max(30)
    .refine((rates) => new Set(rates.map((r) => r.metal)).size === rates.length, 'Each metal once'),
});
export type TodayRatesInput = z.input<typeof todayRatesSchema>;

/** The change from the last day's rate to today's, or null when there is nothing to compare with. */
export function rateChange(today: { rate: Paise; unit: RateUnit } | null, last: { rate: Paise; unit: RateUnit } | null): number | null {
  if (!today || !last || today.unit !== last.unit) return null;
  return today.rate - last.rate;
}

/**
 * The usual items, at the top of the "What" list (PRD ORD-2). Staff can type any other name;
 * names used on orders join the list (D38, `itemNames()` in names.ts), so there is no "Other".
 */
export const CATEGORIES = ['Ring', 'Chain', 'Necklace', 'Bangles', 'Earrings', 'Mangalsutra', 'Bracelet', 'Pendant', 'Anklet'] as const;
