import { useQuery } from '@tanstack/react-query';
import type { MetalId, Paise, RateUnit } from '@jcoms/domain';
import { api } from './api';

/**
 * Metal types and today's rates, as the server sends them (apps/server/src/rates.ts, D39).
 * Both reload on every device when they change (topics `metals` and `rates`, lib/topics.ts).
 */

export interface Metal {
  id: MetalId;
  name: string;
  unit: RateUnit;
  /** Hidden by the owner: stays on the orders that have it, but can't be picked for new items. */
  hidden: boolean;
}

/** One rate as typed in, for one `unit` of the metal. */
export interface RateEntry {
  rate: Paise;
  unit: RateUnit;
  date: string;
  at: string;
  by: string;
}

/** Each metal type on the list, with today's rate and the last day's (RATE-2). */
export interface RateBoard {
  today: string;
  metals: { id: MetalId; name: string; unit: RateUnit; today: RateEntry | null; last: RateEntry | null }[];
}

export const rateKeys = {
  metals: ['metals'] as const,
  board: ['rates'] as const,
};

/** Every metal type, hidden ones included (for the names on old orders). */
export function useMetals() {
  return useQuery({ queryKey: rateKeys.metals, queryFn: () => api<{ metals: Metal[] }>('GET', '/metals'), select: (d) => d.metals });
}

export function useRateBoard() {
  return useQuery({ queryKey: rateKeys.board, queryFn: () => api<RateBoard>('GET', '/rates') });
}

/** Today's rate of one metal type, or null when nobody has typed it in today. */
export function todayRate(board: RateBoard | undefined, metal: MetalId): RateEntry | null {
  return board?.metals.find((m) => m.id === metal)?.today ?? null;
}
