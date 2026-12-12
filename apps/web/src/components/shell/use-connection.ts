import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { LiveConnection, type Connection, type LiveState } from '@/lib/live';
import { queriesFor } from '@/lib/topics';

export type { Connection };

/**
 * "Connected" / "Can't reach the shop PC" and the shop date, from the live updates stream (lib/live.ts).
 * After a reconnect, everything on screen is reloaded: changes made meanwhile were not sent to this device.
 */
export function useConnection(): LiveState {
  const queryClient = useQueryClient();
  const [state, setState] = useState<LiveState>({ connection: 'checking', businessDate: null });

  useEffect(() => {
    const live = new LiveConnection(
      () => new EventSource('/api/v1/live'),
      setState,
      () => void queryClient.invalidateQueries(),
    );
    live.onChanged = (topics) => {
      for (const queryKey of queriesFor(topics)) void queryClient.invalidateQueries({ queryKey });
    };
    live.start();
    const wake = () => {
      if (document.visibilityState === 'visible') live.wake();
    };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    return () => {
      live.stop();
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
    };
  }, [queryClient]);

  return state;
}
