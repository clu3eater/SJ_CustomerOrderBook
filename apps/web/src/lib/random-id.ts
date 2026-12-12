/**
 * A new random save key (a version 4 UUID, as the server expects: apps/server/src/saves.ts).
 *
 * Browsers offer crypto.randomUUID() only over HTTPS or on the PC itself. The shop always uses
 * HTTPS, but an iPad trying the development screens over plain http on the Wi-Fi would have none,
 * so the same kind of key is made from crypto.getRandomValues(), which is there either way.
 */
export function newSaveKey(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40; // version 4
  b[8] = (b[8]! & 0x3f) | 0x80; // the standard variant
  const hex = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
