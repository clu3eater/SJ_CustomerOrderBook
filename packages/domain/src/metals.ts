/**
 * The metal of an item on an order (PRD ORD-2). Kept to what staff pick from;
 * there are no rates in the app (D22).
 */
export const METALS = [
  { id: 'g24', label: 'Gold 24K' },
  { id: 'g22', label: 'Gold 22K' },
  { id: 'g18', label: 'Gold 18K' },
  { id: 'silver', label: 'Silver' },
] as const;

export type MetalId = (typeof METALS)[number]['id'];

export function isMetalId(value: string): value is MetalId {
  return METALS.some((m) => m.id === value);
}

export function metalLabel(id: MetalId): string {
  const found = METALS.find((m) => m.id === id);
  if (!found) throw new RangeError(`Unknown metal: ${id}`);
  return found.label;
}

/** What the item is (PRD ORD-2). */
export const CATEGORIES = [
  'Ring',
  'Chain',
  'Necklace',
  'Bangles',
  'Earrings',
  'Mangalsutra',
  'Bracelet',
  'Pendant',
  'Anklet',
  'Other',
] as const;

export type Category = (typeof CATEGORIES)[number];

export function isCategory(value: string): value is Category {
  return (CATEGORIES as readonly string[]).includes(value);
}
