import type { FastifyInstance } from 'fastify';
import { paperBookSwitchSchema } from '@jcoms/domain';
import type { Kysely, Transaction } from 'kysely';
import type { Database } from './db/schema';
import { parse } from './http';

/** What every screen needs to know about the shop's settings. */
export interface ShopSettings {
  /** Entering the open orders from the paper book before go-live (MIG-1). */
  paperBook: boolean;
}

/** Whether New order is entering the paper book (MIG-1). Off until the owner switches it on. */
export async function paperBookOn(db: Kysely<Database> | Transaction<Database>): Promise<boolean> {
  const row = await db.selectFrom('settings').select('value').where('key', '=', 'paper_book').executeTakeFirst();
  return row?.value === true;
}

/** Settings (owner): read by every signed-in person, changed by the owner. */
export function registerSettings(app: FastifyInstance, { db }: { db: Kysely<Database> }): void {
  app.get('/api/v1/settings', { preHandler: app.requireStaff }, async (): Promise<ShopSettings> => ({ paperBook: await paperBookOn(db) }));

  app.put('/api/v1/settings/paper-book', { preHandler: app.requireOwner }, async (request, reply) => {
    const input = parse(paperBookSwitchSchema, request.body, reply);
    if (!input) return;
    return app.save(request, reply, async ({ tx, staff, now, changed }) => {
      await tx
        .insertInto('settings')
        .values({ key: 'paper_book', value: JSON.stringify(input.on), updated_by: staff.id, updated_at: now })
        .onConflict((c) => c.column('key').doUpdateSet({ value: JSON.stringify(input.on), updated_by: staff.id, updated_at: now }))
        .execute();
      changed('settings');
      return { status: 200, body: { paperBook: input.on } satisfies ShopSettings };
    });
  });
}
