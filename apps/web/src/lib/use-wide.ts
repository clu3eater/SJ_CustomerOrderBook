import { useSyncExternalStore } from 'react';

/** The `pc` breakpoint in theme.css: the side menu shows from here. */
const QUERY = '(min-width: 1000px)';

function subscribe(onChange: () => void) {
  const list = window.matchMedia(QUERY);
  list.addEventListener('change', onChange);
  return () => list.removeEventListener('change', onChange);
}

/**
 * True on a screen 1000 px wide or more (a PC, an iPad on its side). For parts that exist once
 * and move, like the search box: the menu holds it on a PC, the top bar below that.
 */
export function useWide(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => true,
  );
}
