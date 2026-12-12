import type { QueryKey } from '@tanstack/react-query';

/**
 * What to reload when the server says a kind of thing changed (`changed` live updates,
 * apps/server/src/saves.ts). Each new screen adds its queries here.
 */
const TOPIC_QUERIES: Record<string, QueryKey[]> = {
  // The sign-in names, the owner's staff list, and who is signed in here (removed staff are signed out).
  staff: [['sign-in'], ['staff'], ['me']],
};

export function queriesFor(topics: string[]): QueryKey[] {
  return topics.flatMap((t) => TOPIC_QUERIES[t] ?? []);
}
