import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiError } from './api';

/**
 * Server data on the screens (TanStack Query). Live updates keep it current: the server
 * announces each saved change, and after a reconnect everything is reloaded
 * (components/shell/use-connection.ts). So the screens don't refetch on every window
 * switch, and a failed load is retried once, since the shop PC is on the same network.
 */
export function createQueryClient(): QueryClient {
  // Signed out from elsewhere (removed by the owner, or switched on another tab): back to the sign-in screen.
  const signedOut = (error: unknown) => {
    if (error instanceof ApiError && error.code === 'signed_out') client.setQueryData(['me'], null);
  };
  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError: signedOut }),
    mutationCache: new MutationCache({ onError: signedOut }),
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        refetchOnWindowFocus: false,
        // Once, and only when the shop PC didn't answer: a refusal (wrong PIN, owner only…) won't change on a retry.
        retry: (failures, error) => failures < 1 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
      },
      mutations: {
        // A save is never repeated by the library: repeating is the server's job, with a save key (PAY-5).
        retry: 0,
      },
    },
  });
  return client;
}
