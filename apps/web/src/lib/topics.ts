import type { QueryKey } from '@tanstack/react-query';

/**
 * What to reload when the server says a kind of thing changed (`changed` live updates,
 * apps/server/src/saves.ts). Each new screen adds its queries here. A key reloads every
 * query that starts with it: ['orders'] covers the list and each open order page.
 */
const TOPIC_QUERIES: Record<string, QueryKey[]> = {
  // The sign-in names, the owner's staff list, and who is signed in here (removed staff are signed out).
  staff: [['sign-in'], ['staff'], ['me']],
  orders: [['orders']],
  // "Known customer · 1 open order · owes …" under the mobile number.
  customers: [['customers']],
  // A renamed karigar shows on their orders too.
  karigars: [['karigars'], ['orders']],
  // The owner's switches, e.g. entering the paper book (MIG-1).
  settings: [['settings']],
  // The owner's "Backups OK" line, after each backup or restore test (BAK-4).
  backups: [['backups']],
  // The owner's metal types: the pickers, today's rate strip and the metal names on orders (RATE-1).
  metals: [['metals'], ['rates'], ['orders']],
  // Today's rates, typed in on any device (RATE-2).
  rates: [['rates']],
};

export function queriesFor(topics: string[]): QueryKey[] {
  return topics.flatMap((t) => TOPIC_QUERIES[t] ?? []);
}
