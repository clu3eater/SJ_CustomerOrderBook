import { useEffect, useState } from 'react';

export type Connection = 'checking' | 'connected' | 'offline';

/** Polls the server's health check. Milestone M1 replaces this with live updates (SSE). */
export function useConnection(): { connection: Connection; businessDate: string | null } {
  const [connection, setConnection] = useState<Connection>('checking');
  const [businessDate, setBusinessDate] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const check = async () => {
      try {
        const response = await fetch('/api/v1/health');
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const body = (await response.json()) as { businessDate: string };
        if (!active) return;
        setConnection('connected');
        setBusinessDate(body.businessDate);
      } catch {
        if (active) setConnection('offline');
      }
    };
    void check();
    const timer = window.setInterval(() => void check(), 10_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  return { connection, businessDate };
}
