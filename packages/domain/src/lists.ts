/**
 * The order list's filters (LIST-1), in the order the chips show, and what the search box means
 * (SRCH-1). The server turns each filter into SQL (apps/server/src/orders/finding.ts).
 */
export const ORDER_FILTERS = [
  { id: 'open', label: 'Open' },
  { id: 'late', label: 'Late' },
  { id: 'ready', label: 'Ready' },
  { id: 'week', label: 'Due this week' },
  { id: 'on_hold', label: 'On hold' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'cancelled', label: 'Cancelled' },
  { id: 'all', label: 'All' },
] as const;

export type OrderFilter = (typeof ORDER_FILTERS)[number]['id'];

export function isOrderFilter(value: unknown): value is OrderFilter {
  return ORDER_FILTERS.some((f) => f.id === value);
}

/** Filters of orders still being worked on list the nearest delivery date first; the rest the latest first. */
export function soonestFirst(filter: OrderFilter): boolean {
  return filter !== 'delivered' && filter !== 'cancelled' && filter !== 'all';
}

/**
 * What was typed in the search box: digits are an order number or part of a mobile
 * ("98200 12345" too); anything else is part of a name. Too little to search on: null.
 */
export type SearchFor = { digits: string } | { name: string };

export function searchFor(typed: string): SearchFor | null {
  const text = typed.trim().replace(/\s+/g, ' ').slice(0, 40);
  const digits = text.replace(/[\s-]/g, '');
  if (/^\d+$/.test(digits)) return { digits };
  return text.length >= 2 ? { name: text } : null;
}
