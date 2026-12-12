import { z } from 'zod';

/**
 * Staff and signing in (PRD §3, AUTH-1…3, D23): two roles, a name to tap and a
 * 4-digit PIN. The same rules check the screens' forms and the server's input.
 */

export const ROLES = ['owner', 'staff'] as const;
export type Role = (typeof ROLES)[number];

/** Wrong PINs in a row before a name is locked for a while. */
export const PIN_TRIES = 5;
/** How long a name stays locked after too many wrong PINs. The owner can unlock it sooner by setting a new PIN. */
export const PIN_LOCK_MINUTES = 5;

export const PIN_LENGTH = 4;

export const pinSchema = z.string().regex(/^\d{4}$/, 'The PIN is 4 digits');

/** What people tap to sign in: trimmed, single spaces, 1–30 characters. */
export const staffNameSchema = z
  .string()
  .transform((s) => s.trim().replace(/\s+/g, ' '))
  .pipe(z.string().min(1, 'Enter a name').max(30, 'Keep the name to 30 letters or fewer'));

export const signInSchema = z.object({ staffId: z.number().int().positive(), pin: pinSchema });
export type SignInInput = z.infer<typeof signInSchema>;

/** The first person on a new shop PC, who becomes the owner. */
export const setupSchema = z.object({ name: staffNameSchema, pin: pinSchema });
export type SetupInput = z.infer<typeof setupSchema>;

/** The owner adds staff (AUTH-1). Only Staff: there is one owner. */
export const newStaffSchema = z.object({ name: staffNameSchema, pin: pinSchema });
export type NewStaffInput = z.infer<typeof newStaffSchema>;

/** The owner sets someone's PIN, which also unlocks them. */
export const setPinSchema = z.object({ pin: pinSchema });
export type SetPinInput = z.infer<typeof setPinSchema>;

/** After one more wrong PIN: how many tries are left, or the time the lock ends. */
export function afterWrongPin(failedBefore: number, now: Date): { failed: number; lockedUntil: Date | null } {
  const failed = failedBefore + 1;
  if (failed < PIN_TRIES) return { failed, lockedUntil: null };
  return { failed: 0, lockedUntil: new Date(now.getTime() + PIN_LOCK_MINUTES * 60_000) };
}

/** "A" for "Asha", "OK" for "Om Kale": the letters on a sign-in tile. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? [words[0]![0], words[words.length - 1]![0]] : [words[0]?.[0]];
  return letters.join('').toUpperCase();
}
