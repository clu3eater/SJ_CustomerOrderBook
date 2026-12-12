import { useCallback, useState } from 'react';

/**
 * The key one save is sent with (apps/server/src/saves.ts). It stays the same while the person
 * retries that save (a double tap, "try again" after the Wi-Fi dropped), so it is saved once;
 * call `renew()` after it went through, ready for the next one.
 */
export function useSaveKey(): { key: string; renew: () => void } {
  const [key, setKey] = useState(() => crypto.randomUUID());
  const renew = useCallback(() => setKey(crypto.randomUUID()), []);
  return { key, renew };
}
