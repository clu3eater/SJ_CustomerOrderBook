import { QueryClient } from '@tanstack/react-query';

/**
 * Server data on the screens (TanStack Query). Live updates keep it current: the server
 * announces each saved change, and after a reconnect everything is reloaded
 * (components/shell/use-connection.ts). So the screens don't refetch on every window
 * switch, and a failed load is retried once, since the shop PC is on the same network.
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        refetchOnWindowFocus: false,
        retry: 1,
      },
      mutations: {
        // A save is never repeated by the library: repeating is the server's job, with a save key (PAY-5).
        retry: 0,
      },
    },
  });
}
