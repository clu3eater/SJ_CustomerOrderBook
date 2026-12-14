import type { FastifyInstance } from 'fastify';
import { sql, type Kysely, type Transaction } from 'kysely';
import {
  businessDate,
  metalSchema,
  paise,
  paiseFromDecimal,
  paiseToDecimal,
  todayRatesSchema,
  type MetalId,
  type Paise,
  type RateUnit,
} from '@jcoms/domain';
import type { Database } from './db/schema';
import { parse, UNIQUE_VIOLATION } from './http';
import { Refused } from './saves';

/**
 * Metal types and today's rates (D39, RATE-1…4, migration 0008).
 *
 * - The owner keeps the list of metal types in Settings: add, rename, change the unit, hide.
 * - Anyone signed in types today's rates (each morning, no internet: D18). Every entry is kept with
 *   who and when; the latest entry of the day counts.
 * - New order fills each item's booking rate in from today's rate (RATE-3); the server only records it.
 */

export interface Metal {
  id: MetalId;
  name: string;
  unit: RateUnit;
  hidden: boolean;
}

/** One rate as typed in: for one `unit` of the metal, on the shop's `date`. */
export interface RateEntry {
  rate: Paise;
  unit: RateUnit;
  date: string;
  at: string;
  by: string;
}

/** What Today's rate strip shows (RATE-2): each metal type on the list with today's and the last day's rate. */
export interface RateBoard {
  today: string;
  metals: (Omit<Metal, 'hidden'> & { today: RateEntry | null; last: RateEntry | null })[];
}

type Db = Kysely<Database> | Transaction<Database>;

/** Every metal type, in list order, hidden ones included (orders still show their names). */
export async function metalList(db: Db): Promise<Metal[]> {
  return db.selectFrom('metals').select(['id', 'name', 'unit', 'hidden']).orderBy('position').execute();
}

/** The latest rate entry of each metal type: on `today`, or (with `before`) on the last day before it. */
async function latestRates(db: Db, today: string, before: boolean): Promise<Map<MetalId, RateEntry>> {
  const rows = await db
    .selectFrom('metal_rates')
    .innerJoin('staff', 'staff.id', 'metal_rates.set_by')
    .distinctOn('metal_rates.metal')
    .select(['metal_rates.metal', 'metal_rates.rate', 'metal_rates.unit', 'metal_rates.rate_date', 'metal_rates.set_at', 'staff.name as by'])
    .where('metal_rates.rate_date', before ? '<' : '=', today)
    .orderBy('metal_rates.metal')
    .orderBy('metal_rates.rate_date', 'desc')
    .orderBy('metal_rates.id', 'desc')
    .execute();
  return new Map(
    rows.map((r) => [r.metal, { rate: paiseFromDecimal(r.rate), unit: r.unit, date: r.rate_date, at: r.set_at.toISOString(), by: r.by }]),
  );
}

export async function rateBoard(db: Db, today: string): Promise<RateBoard> {
  const [metals, todays, lasts] = await Promise.all([metalList(db), latestRates(db, today, false), latestRates(db, today, true)]);
  return {
    today,
    metals: metals
      .filter((m) => !m.hidden)
      .map(({ id, name, unit }) => ({ id, name, unit, today: todays.get(id) ?? null, last: lasts.get(id) ?? null })),
  };
}

/**
 * Checks each item's metal is on the list (RATE-1). A hidden metal can't be picked for an item, but
 * an item that already had it keeps it (`had`: the metal each saved item had, by item id).
 */
export async function checkMetals(
  tx: Transaction<Database>,
  items: readonly { id?: number | null; metal: string }[],
  had: ReadonlyMap<number, string> = new Map(),
): Promise<void> {
  const metals = new Map((await metalList(tx)).map((m) => [m.id, m]));
  for (const [n, item] of items.entries()) {
    const metal = metals.get(item.metal);
    const path = ['items', n, 'metal'];
    if (!metal) throw new Refused(400, 'unknown_metal', 'Pick the metal from the list.', { path });
    const kept = item.id != null && had.get(item.id) === item.metal;
    if (metal.hidden && !kept) throw new Refused(409, 'metal_hidden', `${metal.name} has been taken off the list. Pick another metal.`, { path });
  }
}

export function registerRates(app: FastifyInstance, { db, now }: { db: Kysely<Database>; now: () => Date }): void {
  // ---- Metal types (RATE-1): everyone reads the list (to pick, and for names on orders); the owner changes it.

  app.get('/api/v1/metals', { preHandler: app.requireStaff }, async () => ({ metals: await metalList(db) }));

  const nameTaken = (name: string) =>
    new Refused(409, 'name_taken', `There is already a metal type called ${name}. If it is hidden, show it again instead.`, { path: ['name'] });
  const sameName = (error: unknown) => (error as { code?: string }).code === UNIQUE_VIOLATION;

  app.post('/api/v1/metals', { preHandler: app.requireOwner }, async (request, reply) => {
    const input = parse(metalSchema, request.body, reply);
    if (!input) return;
    return app.save(request, reply, async ({ tx, changed }) => {
      const metal = await tx
        .insertInto('metals')
        .values({
          name: input.name,
          unit: input.unit,
          position: sql<number>`(SELECT coalesce(max(position), 0) + 1 FROM metals)`,
        })
        .returning(['id', 'name', 'unit', 'hidden'])
        .executeTakeFirstOrThrow()
        .catch((error: unknown) => {
          throw sameName(error) ? nameTaken(input.name) : error;
        });
      changed('metals', 'rates');
      return { status: 201, body: { metal } };
    });
  });

  /** Rename, change the unit, hide or show. Rates and items already saved keep the unit they were written in. */
  app.put<{ Params: { id: string } }>('/api/v1/metals/:id', { preHandler: app.requireOwner }, async (request, reply) => {
    const input = parse(metalSchema, request.body, reply);
    if (!input) return;
    return app.save(request, reply, async ({ tx, changed }) => {
      const metal = await tx
        .updateTable('metals')
        .set({ name: input.name, unit: input.unit, hidden: input.hidden })
        .where('id', '=', request.params.id)
        .returning(['id', 'name', 'unit', 'hidden'])
        .executeTakeFirst()
        .catch((error: unknown) => {
          throw sameName(error) ? nameTaken(input.name) : error;
        });
      if (!metal) throw new Refused(404, 'not_found', 'That metal type is no longer on the list.');
      if (!(await tx.selectFrom('metals').select('id').where('hidden', '=', false).executeTakeFirst())) {
        throw new Refused(409, 'last_metal', 'Keep at least one metal type on the list, or orders have nothing to pick.');
      }
      changed('metals', 'rates', 'orders');
      return { status: 200, body: { metal } };
    });
  });

  // ---- Today's rates (RATE-2): typed in by anyone signed in, each morning.

  app.get('/api/v1/rates', { preHandler: app.requireStaff }, async () => rateBoard(db, businessDate(now())));

  app.post('/api/v1/rates', { preHandler: app.requireStaff }, async (request, reply) => {
    const input = parse(todayRatesSchema, request.body, reply);
    if (!input) return;
    return app.save(request, reply, async ({ tx, staff, now: at, changed }) => {
      const today = businessDate(at);
      const metals = new Map((await metalList(tx)).map((m) => [m.id, m]));
      const current = await latestRates(tx, today, false);
      const entries = [];
      for (const [n, { metal: id, rate }] of input.rates.entries()) {
        const metal = metals.get(id);
        if (!metal || metal.hidden) {
          throw new Refused(409, 'metal_gone', 'A metal type was changed meanwhile. Close this and open it again.', { path: ['rates', n, 'rate'] });
        }
        // The same rate again changes nothing (a second tap on Save, or confirming yesterday's rate is today's twice).
        const same = current.get(id);
        if (same && same.rate === rate && same.unit === metal.unit) continue;
        entries.push({ metal: id, rate: paiseToDecimal(paise(rate)), unit: metal.unit, rate_date: today, set_by: staff.id, set_at: at });
      }
      if (entries.length > 0) {
        await tx.insertInto('metal_rates').values(entries).execute();
        changed('rates');
      }
      return { status: 200, body: await rateBoard(tx, today) };
    });
  });
}
