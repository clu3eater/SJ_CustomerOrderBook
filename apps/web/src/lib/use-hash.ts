import { useSyncExternalStore } from 'react';

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

/** The address after "#", e.g. "#orders". Screens are picked by it until routing arrives in M1. */
export function useHash(): string {
  return useSyncExternalStore(subscribe, () => window.location.hash);
}
