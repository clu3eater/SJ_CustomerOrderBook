import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { sql, type Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NewOrderInput } from '@jcoms/domain';
import { buildApp } from './app';
import { COOKIE } from './auth/sessions';
import type { Database } from './db/schema';
import { freshTestDb, testDatabaseUrl } from './db/test-db';

const url = testDatabaseUrl();

describe.skipIf(!url)('metal types, today’s rates and booking rates (RATE-1…4, D39)', () => {
  let db: Kysely<Database>;
  let app: FastifyInstance;
  // 10:00 in the shop on 14 Dec 2026; moved on to the next day further down.
  let clock = new Date('2026-12-14T04:30:00Z');
  let owner = '';
  let asha = '';

  async function call(method: 'GET' | 'POST' | 'PUT', path: string, cookie: string, body?: object, saveKey: string = randomUUID()) {
    const res = await app.inject({
      method,
      url: path,
      remoteAddress: '127.0.0.1',
      headers: { cookie: `${COOKIE}=${cookie}`, ...(method === 'GET' ? {} : { 'idempotency-key': saveKey }) },
      ...(body ? { payload: body } : {}),
    });
    return { status: res.statusCode, body: res.body ? res.json() : undefined };
  }

  const slip = (items: NewOrderInput['items']): NewOrderInput => ({
    customerId: null,
    mobile: '98200 12345',
    name: 'Sunita Patil',
    items,
    deliveryDate: '2026-12-24',
    urgent: false,
    karigarId: null,
    notes: '',
    estimate: 0,
    advance: 0,
    advanceMethod: null,
    advanceReference: '',
  });
  const ring = { category: 'Ring', metal: 'g22', weightMg: 4_250, size: '14', notes: '' };

  beforeAll(async () => {
    db = await freshTestDb(url!);
    app = buildApp({ db, now: () => clock });
    const cookieOf = (res: { headers: Record<string, unknown> }) => String(res.headers['set-cookie']).match(new RegExp(`${COOKIE}=([^;]*)`))![1]!;
    owner = cookieOf(await app.inject({ method: 'POST', url: '/api/v1/setup', remoteAddress: '127.0.0.1', payload: { name: 'Owner', pin: '1111' } }));
    const added = await call('POST', '/api/v1/staff', owner, { name: 'Asha', pin: '2222' });
    asha = cookieOf(await app.inject({ method: 'POST', url: '/api/v1/sign-in', remoteAddress: '127.0.0.1', payload: { staffId: added.body.staff.id, pin: '2222' } }));
  });

  afterAll(async () => {
    await app?.close();
    await db?.destroy();
  });

  let platinum = '';

  it('starts with the four metals, gold per 10 g and silver per kg; only the owner changes the list', async () => {
    const list = (await call('GET', '/api/v1/metals', asha)).body.metals;
    expect(list).toEqual([
      { id: 'g24', name: 'Gold 24K', unit: '10g', hidden: false },
      { id: 'g22', name: 'Gold 22K', unit: '10g', hidden: false },
      { id: 'g18', name: 'Gold 18K', unit: '10g', hidden: false },
      { id: 'silver', name: 'Silver', unit: '1kg', hidden: false },
    ]);
    expect((await call('POST', '/api/v1/metals', asha, { name: 'Platinum', unit: '1g' })).status).toBe(403);

    const added = await call('POST', '/api/v1/metals', owner, { name: ' Platinum ', unit: '1g' });
    expect(added.status).toBe(201);
    expect(added.body.metal).toEqual({ id: 'm5', name: 'Platinum', unit: '1g', hidden: false });
    platinum = added.body.metal.id;
  });

  it('no two metal types share a name, hidden or not, and the last one shown stays', async () => {
    const twin = await call('POST', '/api/v1/metals', owner, { name: 'gold 22k', unit: '10g' });
    expect(twin).toMatchObject({ status: 409, body: { error: 'name_taken', path: ['name'] } });

    expect((await call('PUT', `/api/v1/metals/${platinum}`, owner, { name: 'Platinum 950', unit: '1g', hidden: true })).body.metal).toMatchObject({
      name: 'Platinum 950',
      hidden: true,
    });
    expect((await call('POST', '/api/v1/metals', owner, { name: 'PLATINUM 950', unit: '1g' })).status).toBe(409);
    expect((await call('PUT', '/api/v1/metals/nope', owner, { name: 'X', unit: '1g' })).status).toBe(404);

    for (const id of ['g24', 'g22', 'g18']) {
      await db.updateTable('metals').set({ hidden: true }).where('id', '=', id).execute();
    }
    const last = await call('PUT', '/api/v1/metals/silver', owner, { name: 'Silver', unit: '1kg', hidden: true });
    expect(last).toMatchObject({ status: 409, body: { error: 'last_metal' } });
    await db.updateTable('metals').set({ hidden: false }).where('id', 'in', ['g24', 'g22', 'g18']).execute();
  });

  it('anyone types today’s rates; the board says who and when, and hidden metals are left off it', async () => {
    const empty = (await call('GET', '/api/v1/rates', asha)).body;
    expect(empty.today).toBe('2026-12-14');
    expect(empty.metals.map((m: { id: string }) => m.id)).toEqual(['g24', 'g22', 'g18', 'silver']); // Platinum is hidden
    expect(empty.metals.every((m: { today: unknown; last: unknown }) => m.today === null && m.last === null)).toBe(true);

    const set = await call('POST', '/api/v1/rates', asha, { rates: [{ metal: 'g22', rate: 7_158_000 }, { metal: 'silver', rate: 9_250_000 }] });
    expect(set.status).toBe(200);
    const g22 = set.body.metals.find((m: { id: string }) => m.id === 'g22');
    expect(g22.today).toEqual({ rate: 7_158_000, unit: '10g', date: '2026-12-14', at: clock.toISOString(), by: 'Asha' });
    expect(set.body.metals.find((m: { id: string }) => m.id === 'g24').today).toBeNull();
  });

  it('the same rate again adds nothing; a correction is a new entry and the latest counts', async () => {
    const count = async () => Number((await db.selectFrom('metal_rates').select((e) => e.fn.countAll().as('n')).executeTakeFirstOrThrow()).n);
    const before = await count();
    await call('POST', '/api/v1/rates', owner, { rates: [{ metal: 'g22', rate: 7_158_000 }] });
    expect(await count()).toBe(before);

    const fixed = await call('POST', '/api/v1/rates', owner, { rates: [{ metal: 'g22', rate: 7_190_000 }] });
    expect(fixed.body.metals.find((m: { id: string }) => m.id === 'g22').today).toMatchObject({ rate: 7_190_000, by: 'Owner' });
    expect(await count()).toBe(before + 1);

    // Insert-only, like payments: a rate once typed is never changed.
    await expect(sql`UPDATE metal_rates SET rate = 1`.execute(db)).rejects.toMatchObject({ code: 'JC001' });
  });

  it('a hidden or unknown metal can’t get a rate', async () => {
    for (const metal of [platinum, 'nope']) {
      const res = await call('POST', '/api/v1/rates', asha, { rates: [{ metal, rate: 100 }] });
      expect(res).toMatchObject({ status: 409, body: { error: 'metal_gone' } });
    }
  });

  it('next day, today’s rate is empty until typed, and the last day’s rate is there to compare', async () => {
    clock = new Date('2026-12-15T03:00:00Z');
    const board = (await call('GET', '/api/v1/rates', asha)).body;
    expect(board.today).toBe('2026-12-15');
    const g22 = board.metals.find((m: { id: string }) => m.id === 'g22');
    expect(g22.today).toBeNull();
    expect(g22.last).toMatchObject({ rate: 7_190_000, unit: '10g', date: '2026-12-14', by: 'Owner' });
  });

  let orderNo = 0;

  it('an item records the rate it was booked at, with its unit; the order page shows the metal’s name', async () => {
    const res = await call('POST', '/api/v1/orders', asha, slip([{ ...ring, rate: 7_210_000, rateUnit: '10g' }, { ...ring, category: 'Anklet', metal: 'silver' }]));
    expect(res.status).toBe(201);
    orderNo = res.body.order.orderNo;
    const items = (await call('GET', `/api/v1/orders/${orderNo}`, asha)).body.order.items;
    expect(items[0]).toMatchObject({ metal: 'g22', metalName: 'Gold 22K', rate: 7_210_000, rateUnit: '10g' });
    expect(items[1]).toMatchObject({ metal: 'silver', metalName: 'Silver', rate: null, rateUnit: null });
  });

  it('a hidden or unknown metal can’t be picked for a new item, but an item that has it keeps it', async () => {
    const hidden = await call('POST', '/api/v1/orders', asha, slip([{ ...ring, metal: platinum }]));
    expect(hidden).toMatchObject({ status: 409, body: { error: 'metal_hidden', path: ['items', 0, 'metal'] } });
    const unknown = await call('POST', '/api/v1/orders', asha, slip([{ ...ring, metal: 'brass' }]));
    expect(unknown).toMatchObject({ status: 400, body: { error: 'unknown_metal', path: ['items', 0, 'metal'] } });

    // Silver is hidden after the order was saved: the anklet keeps it when the order is edited.
    await db.updateTable('metals').set({ hidden: true }).where('id', '=', 'silver').execute();
    const order = (await call('GET', `/api/v1/orders/${orderNo}`, asha)).body.order;
    const items = order.items.map(({ id, category, metal, weightMg, size, notes, photoId, rate, rateUnit }: Record<string, unknown>) => ({
      id, category, metal, weightMg, size, notes, photoId, rate, rateUnit,
    }));
    const details = { deliveryDate: order.deliveryDate, urgent: order.urgent, karigarId: null, notes: '', estimate: 0 };
    const kept = await call('PUT', `/api/v1/orders/${orderNo}`, asha, { ...details, items: [{ ...items[0], rate: 7_200_000 }, items[1]] });
    expect(kept.body).toEqual({ changed: true });
    expect((await call('GET', `/api/v1/orders/${orderNo}`, asha)).body.order.items[0].rate).toBe(7_200_000);

    const moved = await call('PUT', `/api/v1/orders/${orderNo}`, asha, { ...details, items: [{ ...items[0], metal: 'silver' }, items[1]] });
    expect(moved).toMatchObject({ status: 409, body: { error: 'metal_hidden', path: ['items', 0, 'metal'] } });
    await db.updateTable('metals').set({ hidden: false }).where('id', '=', 'silver').execute();
  });
});
