import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NewOrderInput } from '@jcoms/domain';
import { buildApp } from '../app';
import { COOKIE } from '../auth/sessions';
import type { Database } from '../db/schema';
import { freshTestDb, testDatabaseUrl } from '../db/test-db';

const url = testDatabaseUrl();

describe.skipIf(!url)('finding orders: the list, Today, search and the karigar page (LIST-1, TOD-1, SRCH-1, KAR-2)', () => {
  let db: Kysely<Database>;
  let app: FastifyInstance;
  // 10:00 in the shop on Saturday 12 Dec 2026.
  const clock = new Date('2026-12-12T04:30:00Z');
  let owner = '';
  let asha = '';
  let ramesh = 0;
  let anil = 0;
  const no: Record<string, number> = {};

  async function call(method: 'GET' | 'POST', path: string, cookie: string, body?: object) {
    const res = await app.inject({
      method,
      url: path,
      remoteAddress: '127.0.0.1',
      headers: { cookie: `${COOKIE}=${cookie}`, ...(method === 'GET' ? {} : { 'idempotency-key': randomUUID() }) },
      ...(body ? { payload: body } : {}),
    });
    return { status: res.statusCode, body: res.body ? res.json() : undefined };
  }
  const get = async (path: string, cookie = asha) => (await call('GET', path, cookie)).body;
  const nos = (rows: { orderNo: number }[]) => rows.map((r) => r.orderNo);

  async function order(name: string, mobile: string, deliveryDate: string, extra: Partial<NewOrderInput> = {}) {
    const res = await call('POST', '/api/v1/orders', asha, {
      customerId: null, mobile, name, deliveryDate,
      items: [{ category: 'Ring', metal: 'g22', weightMg: null, size: '', notes: '' }],
      urgent: false, karigarId: null, notes: '', estimate: 0, advance: 0, advanceMethod: null, advanceReference: '',
      ...extra,
    });
    expect(res.status).toBe(201);
    return res.body.order.orderNo as number;
  }
  /** The screen picks a known customer from the mobile (ORD-4); without that, a new one is made. */
  const known = async (mobile: string) => (await get(`/api/v1/customers?mobile=${mobile}`)).customers[0].id as number;
  const step = (orderNo: number, action: string, from: string, cookie = asha) => call('POST', `/api/v1/orders/${orderNo}/step`, cookie, { action, from });

  beforeAll(async () => {
    db = await freshTestDb(url!);
    app = buildApp({ db, now: () => clock });
    const cookieOf = (res: { headers: Record<string, unknown> }) => String(res.headers['set-cookie']).match(new RegExp(`${COOKIE}=([^;]*)`))![1]!;
    owner = cookieOf(await app.inject({ method: 'POST', url: '/api/v1/setup', remoteAddress: '127.0.0.1', payload: { name: 'Owner', pin: '1111' } }));
    const added = await call('POST', '/api/v1/staff', owner, { name: 'Asha', pin: '2222' });
    asha = cookieOf(await app.inject({ method: 'POST', url: '/api/v1/sign-in', remoteAddress: '127.0.0.1', payload: { staffId: added.body.staff.id, pin: '2222' } }));
    ramesh = (await call('POST', '/api/v1/karigars', owner, { name: 'Ramesh', phone: '' })).body.karigar.id;
    anil = (await call('POST', '/api/v1/karigars', owner, { name: 'Anil', phone: '' })).body.karigar.id;

    const paid = (estimate: number, advance: number) => ({ estimate, advance, advanceMethod: advance ? ('cash' as const) : null });
    // Late: due Wednesday, still with Ramesh.
    no.late = await order('Priya Shah', '9820012345', '2026-12-09', { karigarId: ramesh, ...paid(3_200_000, 1_000_000) });
    await step(no.late, 'advance', 'booked');
    // Ready, due today.
    no.ready = await order('Rakesh Mehta', '9820144310', '2026-12-12', { karigarId: ramesh, ...paid(14_215_000, 10_000_000) });
    await step(no.ready, 'advance', 'booked');
    await step(no.ready, 'advance', 'with_karigar');
    // Due tomorrow, booked for Anil but not sent yet.
    no.tomorrow = await order('Sunita Patil', '9765012345', '2026-12-13', { karigarId: anil });
    // On hold while with Ramesh, due this week.
    no.held = await order('Meera Joshi', '9820012399', '2026-12-18', { karigarId: ramesh, ...paid(5_000_000, 500_000) });
    await step(no.held, 'advance', 'booked');
    await step(no.held, 'hold', 'with_karigar');
    // Delivered and fully paid; the same mobile as Priya.
    no.delivered = await order('Priya Shah', '9820012345', '2026-11-30', { customerId: await known('9820012345'), karigarId: ramesh, ...paid(1_000_000, 1_000_000) });
    await step(no.delivered, 'advance', 'booked');
    await step(no.delivered, 'advance', 'with_karigar');
    await call('POST', `/api/v1/orders/${no.delivered}/hand-over`, asha, { from: 'ready', finalAmount: null, takingNow: 0, method: null, reference: '' });
    // Cancelled, with an advance to give back.
    no.cancelled = await order('Kavita Rao', '7000012345', '2026-12-25', paid(1_000_000, 200_000));
    await step(no.cancelled, 'cancel', 'booked', owner);
    // Open, due later this month.
    no.later = await order('Kavita Rao', '7000012345', '2026-12-30', { customerId: await known('7000012345') });
  });

  afterAll(async () => {
    await app?.close();
    await db?.destroy();
  });

  it('each filter has its count, and Open is the default, nearest delivery date first (LIST-1)', async () => {
    const list = await get('/api/v1/orders');
    expect(list.show).toBe('open');
    expect(list.counts).toEqual({ open: 5, late: 1, ready: 1, week: 3, on_hold: 1, delivered: 1, cancelled: 1, all: 7 });
    expect(nos(list.orders)).toEqual([no.late, no.ready, no.tomorrow, no.held, no.later]);
    expect(list.orders[0]).toMatchObject({ customer: 'Priya Shah', karigar: 'Ramesh', status: 'with_karigar', due: 2_200_000 });
    expect(list.orders[2]).toMatchObject({ karigar: 'Anil', status: 'booked' });
  });

  it('lists each filter, finished work the latest first', async () => {
    expect(nos((await get('/api/v1/orders?show=late')).orders)).toEqual([no.late]);
    expect(nos((await get('/api/v1/orders?show=ready')).orders)).toEqual([no.ready]);
    expect(nos((await get('/api/v1/orders?show=week')).orders)).toEqual([no.ready, no.tomorrow, no.held]);
    expect(nos((await get('/api/v1/orders?show=on_hold')).orders)).toEqual([no.held]);
    expect(nos((await get('/api/v1/orders?show=delivered')).orders)).toEqual([no.delivered]);
    expect(nos((await get('/api/v1/orders?show=cancelled')).orders)).toEqual([no.cancelled]);
    expect(nos((await get('/api/v1/orders?show=all')).orders)).toEqual([no.later, no.cancelled, no.held, no.tomorrow, no.ready, no.late, no.delivered]);
    expect((await get('/api/v1/orders?show=nonsense')).show).toBe('open');
  });

  it('Today: late, due today or tomorrow (not ready yet), ready to collect, and money due biggest first (TOD-1)', async () => {
    const today = await get('/api/v1/today');
    expect(today.today).toBe('2026-12-12');
    expect(nos(today.late)).toEqual([no.late]);
    expect(nos(today.soon)).toEqual([no.tomorrow]);
    expect(nos(today.ready)).toEqual([no.ready]);
    expect(nos(today.owing.orders)).toEqual([no.held, no.ready, no.late]);
    // ₹45,000 + ₹42,150 + ₹22,000; the cancelled order's refund doesn't reduce it.
    expect(today.owing).toMatchObject({ total: 10_915_000, count: 3 });
  });

  it('search finds an order by number, the exact number first (SRCH-1)', async () => {
    const found = await get(`/api/v1/search?q=${no.late}`);
    expect(nos(found.orders)[0]).toBe(no.late);
    expect(found.customers).toEqual([]);
    expect(nos((await get('/api/v1/search?q=100')).orders)).toHaveLength(5);
  });

  it('search finds customers by part of a mobile, spaces allowed, or part of a name', async () => {
    const byMobile = await get(`/api/v1/search?q=${encodeURIComponent('98200 12')}`);
    expect(byMobile.customers.map((c: { name: string }) => c.name).sort()).toEqual(['Meera Joshi', 'Priya Shah']);
    expect(byMobile.orders).toEqual([]);

    const byName = await get('/api/v1/search?q=PRIYA');
    expect(byName.customers).toHaveLength(1);
    expect(byName.customers[0]).toMatchObject({ name: 'Priya Shah', mobile: '9820012345', openOrders: 1, owes: 2_200_000, orders: 2 });
    expect((await get('/api/v1/search?q=rao')).customers.map((c: { name: string }) => c.name)).toEqual(['Kavita Rao']);
  });

  it('search needs two letters, and % or _ are only letters', async () => {
    expect(await get('/api/v1/search?q=p')).toEqual({ orders: [], customers: [] });
    expect(await get('/api/v1/search?q=')).toEqual({ orders: [], customers: [] });
    expect((await get(`/api/v1/search?q=${encodeURIComponent('%%')}`)).customers).toEqual([]);
    expect((await get('/api/v1/search?q=__')).customers).toEqual([]);
  });

  it('a karigar page lists what they have now, on hold included; booked-for-them and finished work are not (KAR-2)', async () => {
    const page = await get(`/api/v1/karigars/${ramesh}`);
    expect(page.karigar).toMatchObject({ id: ramesh, name: 'Ramesh', active: true });
    expect(nos(page.orders)).toEqual([no.late, no.held]);
    expect((await get(`/api/v1/karigars/${anil}`)).orders).toEqual([]);
    expect((await call('GET', '/api/v1/karigars/99999', asha)).status).toBe(404);
  });

  it('signed-out devices find nothing', async () => {
    for (const path of ['/api/v1/orders', '/api/v1/today', '/api/v1/search?q=priya', `/api/v1/karigars/${ramesh}`]) {
      expect((await app.inject({ method: 'GET', url: path, remoteAddress: '127.0.0.1' })).statusCode).toBe(401);
    }
  });
});
