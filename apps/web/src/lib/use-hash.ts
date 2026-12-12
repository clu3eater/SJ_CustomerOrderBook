import { useSyncExternalStore } from 'react';

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

/** The address after "#", e.g. "#orders/1001". lib/route.ts turns it into a screen. */
export function useHash(): string {
  return useSyncExternalStore(subscribe, () => window.location.hash);
}
