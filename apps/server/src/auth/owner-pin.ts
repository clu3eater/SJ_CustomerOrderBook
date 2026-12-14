import type { Kysely } from 'kysely';
import { pinSchema } from '@jcoms/domain';
import type { Database } from '../db/schema';
import { hashPin } from './pins';

/**
 * The owner forgot their PIN, and nobody can sign in as owner to set a new one (AUTH-4).
 * Only an administrator on the shop PC can do this, with "Reset owner PIN.cmd" (owner-pin-cli.ts).
 * It sets the new PIN, unlocks the name and signs the owner out on every device, so a reset
 * never goes unnoticed. Returns the owner's name, or undefined when there is no owner yet.
 */
export async function resetOwnerPin(db: Kysely<Database>, pin: string, now: Date): Promise<string | undefined> {
  const pinHash = await hashPin(pinSchema.parse(pin));
  return db.transaction().execute(async (tx) => {
    const owner = await tx
      .updateTable('staff')
      .set({ pin_hash: pinHash, failed_pins: 0, locked_until: null })
      .where('role', '=', 'owner')
      .where('active', '=', true)
      .returning(['id', 'name'])
      .executeTakeFirst();
    if (!owner) return undefined;
    await tx.updateTable('sessions').set({ ended_at: now }).where('staff_id', '=', owner.id).where('ended_at', 'is', null).execute();
    return owner.name;
  });
}
