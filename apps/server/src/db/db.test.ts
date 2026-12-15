import { sql, type Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { gramsFromDecimal, paiseFromDecimal } from '@jcoms/domain';
import { migrateToLatest } from './migrate';
import type { Database } from './schema';
import { freshTestDb, testDatabaseUrl } from './test-db';

const url = testDatabaseUrl();

describe.skipIf(!url)('database rules, enforced by PostgreSQL itself', () => {
  let db: Kysely<Database>;
  let owner: number;
  let customer: number;
  let karigar: number;

  async function newOrder() {
    return db
      .insertInto('orders')
      .values({ customer_id: customer, booked_on: '2026-12-11', delivery_date: '2026-12-18', estimate: '50000.00', created_by: owner })
      .returning(['id', 'order_no'])
      .executeTakeFirstOrThrow();
  }

  async function pay(orderId: number, amount: string, extra: { method?: 'cash' | 'upi'; reverses_payment_id?: number } = {}) {
    return db
      .insertInto('payments')
      .values({ order_id: orderId, amount, method: extra.method ?? 'cash', received_on: '2026-12-11', created_by: owner, reverses_payment_id: extra.reverses_payment_id ?? null })
      .returning('id')
      .executeTakeFirstOrThrow();
  }

  beforeAll(async () => {
    db = await freshTestDb(url!);
    owner = (await db.insertInto('staff').values({ name: 'Owner', role: 'owner', pin_hash: 'x' }).returning('id').executeTakeFirstOrThrow()).id;
    customer = (await db.insertInto('customers').values({ name: 'Sunita Patil', mobile: '9876500101', created_by: owner }).returning('id').executeTakeFirstOrThrow()).id;
    karigar = (await db.insertInto('karigars').values({ name: 'Ramesh Sonar' }).returning('id').executeTakeFirstOrThrow()).id;
  });

  afterAll(async () => {
    await db?.destroy();
  });

  it('migrations run from scratch, and a second run has nothing to do', async () => {
    expect(await migrateToLatest(db)).toEqual([]);
  });

  it('numbers orders from 1001, with no gaps even when a save fails (ORD-7)', async () => {
    const a = await newOrder();
    expect(a.order_no).toBe(1001);
    await expect(
      db.transaction().execute(async (tx) => {
        await tx
          .insertInto('orders')
          .values({ customer_id: customer, booked_on: '2026-12-11', delivery_date: '2026-12-18', created_by: owner })
          .execute();
        throw new Error('the save fails after the order row was written');
      }),
    ).rejects.toThrow('the save fails');
    const b = await newOrder();
    expect(b.order_no).toBe(1002);
  });

  it('an order saved without a salesperson was sold by whoever entered it (ORD-8)', async () => {
    const { id } = await newOrder();
    expect(await db.selectFrom('orders').select(['salesperson_id', 'created_by']).where('id', '=', id).executeTakeFirstOrThrow()).toEqual({ salesperson_id: owner, created_by: owner });
    await expect(sql`UPDATE orders SET salesperson_id = NULL WHERE id = ${id}`.execute(db)).rejects.toMatchObject({ code: '23502' }); // not null
  });

  it('never lets an order change its number', async () => {
    const { id } = await newOrder();
    await expect(sql`UPDATE orders SET order_no = 1 WHERE id = ${id}`.execute(db)).rejects.toMatchObject({ code: 'JC003' });
    await db.updateTable('orders').set({ notes: 'other edits still work' }).where('id', '=', id).execute();
  });

  it('gives each of many orders saved at the same time its own next number', async () => {
    const before = (await db.selectFrom('counters').select('value').where('name', '=', 'order_no').executeTakeFirstOrThrow()).value;
    const made = await Promise.all(Array.from({ length: 8 }, () => newOrder()));
    const numbers = made.map((o) => o.order_no).sort((x, y) => x - y);
    expect(numbers).toEqual(Array.from({ length: 8 }, (_, i) => before + 1 + i));
  });

  it('keeps money to the paisa and weights to the milligram, with no floats on the way', async () => {
    const { id } = await newOrder();
    await db.updateTable('orders').set({ estimate: '113300.50' }).where('id', '=', id).execute();
    await db.insertInto('order_items').values({ order_id: id, position: 1, category: 'Necklace', metal: 'g22', weight_g: '10.456' }).execute();
    const row = await db
      .selectFrom('orders')
      .innerJoin('order_items', 'order_items.order_id', 'orders.id')
      .select(['orders.estimate', 'order_items.weight_g', 'orders.delivery_date'])
      .where('orders.id', '=', id)
      .executeTakeFirstOrThrow();
    expect(row.estimate).toBe('113300.50');
    expect(paiseFromDecimal(row.estimate)).toBe(11_330_050);
    expect(row.weight_g).toBe('10.456');
    expect(gramsFromDecimal(row.weight_g!)).toBe(10_456);
    // A DATE stays the shop's date as text; it never becomes a JS Date that could shift a day.
    expect(row.delivery_date).toBe('2026-12-18');
  });

  it('rounds anything finer than a milligram, so the server must check input with parseGrams first', async () => {
    const { id } = await newOrder();
    await db.insertInto('order_items').values({ order_id: id, position: 1, category: 'Ring', metal: 'g22', weight_g: '1.0005' }).execute();
    const w = await db.selectFrom('order_items').select('weight_g').where('order_id', '=', id).executeTakeFirstOrThrow();
    // numeric(9,3) rounds on the way in. Money columns (numeric(12,2)) behave the same.
    expect(w.weight_g).toBe('1.001');
  });

  it('never lets a payment be changed or deleted', async () => {
    const { id: orderId } = await newOrder();
    const { id } = await pay(orderId, '10000.00');
    await expect(sql`UPDATE payments SET amount = 1 WHERE id = ${id}`.execute(db)).rejects.toMatchObject({ code: 'JC001' });
    await expect(db.deleteFrom('payments').where('id', '=', id).execute()).rejects.toMatchObject({ code: 'JC001' });
    await expect(sql`TRUNCATE payments CASCADE`.execute(db)).rejects.toMatchObject({ code: 'JC001' });
  });

  it('lets a payment be undone once, by an exact reversing entry', async () => {
    const { id: orderId } = await newOrder();
    const { id: paid } = await pay(orderId, '10000.00', { method: 'upi' });

    // Wrong amount, wrong method, wrong order: refused.
    await expect(pay(orderId, '-9000.00', { method: 'upi', reverses_payment_id: paid })).rejects.toMatchObject({ code: 'JC002' });
    await expect(pay(orderId, '-10000.00', { method: 'cash', reverses_payment_id: paid })).rejects.toMatchObject({ code: 'JC002' });
    const other = await newOrder();
    await expect(pay(other.id, '-10000.00', { method: 'upi', reverses_payment_id: paid })).rejects.toMatchObject({ code: 'JC002' });

    const { id: undo } = await pay(orderId, '-10000.00', { method: 'upi', reverses_payment_id: paid });
    // A second undo of the same payment: refused (unique), even if two owners tap at once.
    await expect(pay(orderId, '-10000.00', { method: 'upi', reverses_payment_id: paid })).rejects.toMatchObject({ code: '23505' });
    // Undoing an undo: refused; the payment is entered again instead.
    await expect(pay(orderId, '10000.00', { method: 'upi', reverses_payment_id: undo })).rejects.toMatchObject({ code: 'JC002' });

    const { total } = await db
      .selectFrom('payments')
      .select(sql<string>`sum(amount)`.as('total'))
      .where('order_id', '=', orderId)
      .executeTakeFirstOrThrow();
    expect(total).toBe('0.00');
  });

  it('refuses a zero payment', async () => {
    const { id } = await newOrder();
    await expect(pay(id, '0.00')).rejects.toMatchObject({ code: '23514' });
  });

  it('keeps the order history insert-only', async () => {
    const { id: orderId } = await newOrder();
    await db.insertInto('order_history').values({ order_id: orderId, kind: 'step', from_status: 'booked', to_status: 'with_karigar', staff_id: owner }).execute();
    await expect(sql`UPDATE order_history SET details = '{"x":1}' WHERE order_id = ${orderId}`.execute(db)).rejects.toMatchObject({ code: 'JC001' });
    await expect(sql`DELETE FROM order_history WHERE order_id = ${orderId}`.execute(db)).rejects.toMatchObject({ code: 'JC001' });
    // A step entry must say from and to.
    await expect(db.insertInto('order_history').values({ order_id: orderId, kind: 'step', staff_id: owner }).execute()).rejects.toMatchObject({ code: '23514' });
  });

  it('keeps the step rules: a paused order remembers its step, and With karigar needs a karigar', async () => {
    const { id } = await newOrder();
    await expect(db.updateTable('orders').set({ status: 'on_hold' }).where('id', '=', id).execute()).rejects.toMatchObject({ code: '23514' });
    await db.updateTable('orders').set({ status: 'on_hold', previous_step: 'booked' }).where('id', '=', id).execute();
    await expect(db.updateTable('orders').set({ status: 'with_karigar', previous_step: null }).where('id', '=', id).execute()).rejects.toMatchObject({ code: '23514' });
    await db.updateTable('orders').set({ status: 'with_karigar', previous_step: null, karigar_id: karigar }).where('id', '=', id).execute();
    await expect(sql`UPDATE orders SET status = 'returned' WHERE id = ${id}`.execute(db)).rejects.toMatchObject({ code: '23514' });
  });

  it('takes 10-digit mobiles only, and lets a family share one', async () => {
    await expect(db.insertInto('customers').values({ name: 'X', mobile: '98765 00101', created_by: owner }).execute()).rejects.toMatchObject({ code: '23514' });
    await expect(db.insertInto('customers').values({ name: 'X', mobile: '0222345678', created_by: owner }).execute()).rejects.toMatchObject({ code: '23514' });
    await db.insertInto('customers').values({ name: 'Rahul Patil', mobile: '9876500101', created_by: owner }).execute();
    const family = await db.selectFrom('customers').select('name').where('mobile', '=', '9876500101').execute();
    expect(family.map((c) => c.name).sort()).toEqual(['Rahul Patil', 'Sunita Patil']);
  });

  it('stops two active staff having the same name', async () => {
    await expect(db.insertInto('staff').values({ name: 'owner', role: 'staff', pin_hash: 'y' }).execute()).rejects.toMatchObject({ code: '23505' });
  });

  it('stores a save key only once', async () => {
    const key = crypto.randomUUID();
    const row = { key, staff_id: owner, request_hash: 'h', status_code: 201, response: { ok: true } };
    await db.insertInto('idempotency_keys').values(row).execute();
    await expect(db.insertInto('idempotency_keys').values(row).execute()).rejects.toMatchObject({ code: '23505' });
  });
});
