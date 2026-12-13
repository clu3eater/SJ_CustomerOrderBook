import { useQuery } from '@tanstack/react-query';
import { api } from './api';

/** The shop's settings, as GET /api/v1/settings gives them (apps/server/src/settings.ts). */
export interface ShopSettings {
  /** Entering the open orders from the paper book before go-live (MIG-1). */
  paperBook: boolean;
}

export const settingsKey = ['settings'] as const;

/** Reloaded on every device when the owner changes a setting (topic `settings`). */
export function useSettings() {
  return useQuery({ queryKey: settingsKey, queryFn: () => api<ShopSettings>('GET', '/settings') });
}
