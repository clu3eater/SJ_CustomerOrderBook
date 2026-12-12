import { useEffect, useState } from 'react';
import { LiveConnection, type Connection, type LiveState } from '@/lib/live';

export type { Connection };

/** "Connected" / "Can't reach the shop PC" and the shop date, from the live updates stream (lib/live.ts). */
export function useConnection(): LiveState {
  const [state, setState] = useState<LiveState>({ connection: 'checking', businessDate: null });

  useEffect(() => {
    const live = new LiveConnection(
      () => new EventSource('/api/v1/live'),
      setState,
      () => {
        // M1: reload what the screen shows (TanStack Query: invalidate everything).
      },
    );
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
  }, []);

  return state;
}
