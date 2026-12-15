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

describe.skipIf(!url)('entering the paper book before go-live (MIG-1)', () => {
  let db: Kysely<Database>;
  let app: FastifyInstance;
  const clock = new Date('2026-12-12T04:30:00Z');
  let owner = '';
  let asha = '';
  let ramesh = 0;

  async function call(method: 'GET' | 'POST' | 'PUT', path: string, cookie: string, body?: object) {
    const res = await app.inject({
      method,
      url: path,
      remoteAddress: '127.0.0.1',
      headers: { cookie: `${COOKIE}=${cookie}`, ...(method === 'GET' ? {} : { 'idempotency-key': randomUUID() }) },
      ...(body ? { payload: body } : {}),
    });
    return { status: res.statusCode, body: res.body ? res.json() : undefined };
  }
  const paperBook = (on: boolean, cookie = owner) => call('PUT', '/api/v1/settings/paper-book', cookie, { on });
  const newOrder = (extra: Partial<NewOrderInput>) =>
    call('POST', '/api/v1/orders', asha, {
      customerId: null, mobile: '9820012345', name: 'Priya Shah', deliveryDate: '2026-12-09',
      items: [{ category: 'Ring', metal: 'g22', weightMg: null, size: '', notes: '' }],
      urgent: false, karigarId: null, notes: '', estimate: 3_200_000, advance: 0, advanceMethod: null, advanceReference: '',
      ...extra,
    });
  const orderPage = async (no: number) => (await call('GET', `/api/v1/orders/${no}`, asha)).body;

  beforeAll(async () => {
    db = await freshTestDb(url!);
    app = buildApp({ db, now: () => clock });
    const cookieOf = (res: { headers: Record<string, unknown> }) => String(res.headers['set-cookie']).match(new RegExp(`${COOKIE}=([^;]*)`))![1]!;
    owner = cookieOf(await app.inject({ method: 'POST', url: '/api/v1/setup', remoteAddress: '127.0.0.1', payload: { name: 'Owner', pin: '1111' } }));
    const added = await call('POST', '/api/v1/staff', owner, { name: 'Asha', pin: '2222' });
    asha = cookieOf(await app.inject({ method: 'POST', url: '/api/v1/sign-in', remoteAddress: '127.0.0.1', payload: { staffId: added.body.staff.id, pin: '2222' } }));
    ramesh = (await call('POST', '/api/v1/karigars', owner, { name: 'Ramesh', phone: '' })).body.karigar.id;
  });
  afterAll(async () => {
    await app?.close();
    await db?.destroy();
  });

  it('is off until the owner switches it on, and only the owner can', async () => {
    expect((await call('GET', '/api/v1/settings', asha)).body).toEqual({ paperBook: false });
    expect((await paperBook(true, asha)).status).toBe(403);
    expect((await paperBook(true)).body).toEqual({ paperBook: true });
    expect((await call('GET', '/api/v1/settings', asha)).body).toEqual({ paperBook: true });
  });

  it('enters an order at the step it is at now, with the advance paid before go-live', async () => {
    const res = await newOrder({ paperBook: true, stepNow: 'with_karigar', karigarId: ramesh, advance: 1_000_000, advanceMethod: 'cash' });
    expect(res.status).toBe(201);
    const page = await orderPage(res.body.order.orderNo);
    expect(page.order.status).toBe('with_karigar');
    expect(page.order.payments).toMatchObject([{ amount: 1_000_000, beforeGoLive: true }]);
    expect(page.order.history.map((h: { kind: string; to: string | null; details: object }) => [h.kind, h.to, h.details])).toEqual([
      ['payment', null, { amount: 1_000_000, method: 'cash', advance: true, beforeGoLive: true }],
      ['created', 'with_karigar', { items: 1, paperBook: true }],
    ]);
    const row = await db.selectFrom('orders').select(['from_paper_book', 'previous_step']).where('order_no', '=', res.body.order.orderNo).executeTakeFirstOrThrow();
    expect(row).toEqual({ from_paper_book: true, previous_step: null });

    // It carries on from there like any other order.
    const step = await call('POST', `/api/v1/orders/${res.body.order.orderNo}/step`, asha, { action: 'advance', from: 'with_karigar' });
    expect(step.status).toBe(200);
  });

  it('takes URD already taken as well, also before go-live (PAY-8)', async () => {
    const res = await newOrder({ paperBook: true, stepNow: 'booked', urd: 2_500_000, advance: 1_000_000, advanceMethod: 'cash' });
    expect(res.status).toBe(201);
    const page = await orderPage(res.body.order.orderNo);
    expect(page.order.payments).toMatchObject([
      { amount: 2_500_000, method: 'old_gold', beforeGoLive: true },
      { amount: 1_000_000, method: 'cash', beforeGoLive: true },
    ]);
  });

  it('needs the karigar for an order that is with one; Ready needs none', async () => {
    const res = await newOrder({ paperBook: true, stepNow: 'with_karigar' });
    expect(res.status).toBe(400);
    expect(res.body.path).toEqual(['karigarId']);
    const ready = await newOrder({ paperBook: true, stepNow: 'ready' });
    expect(ready.status).toBe(201);
    expect((await orderPage(ready.body.order.orderNo)).order.status).toBe('ready');
  });

  it('leaves orders typed without it as ordinary new orders', async () => {
    const res = await newOrder({ advance: 500_000, advanceMethod: 'upi' });
    const page = await orderPage(res.body.order.orderNo);
    expect(page.order.status).toBe('booked');
    expect(page.order.payments).toMatchObject([{ beforeGoLive: false }]);
    expect(page.order.history.at(-1).details).toEqual({ items: 1 });
  });

  it('refuses a paper-book order once the owner has switched it off, and a step without it', async () => {
    await paperBook(false);
    const res = await newOrder({ paperBook: true, stepNow: 'ready' });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('paper_book_off');
    const stepWithout = await newOrder({ stepNow: 'ready' });
    expect(stepWithout.status).toBe(400);
    expect(stepWithout.body.path).toEqual(['stepNow']);
  });
});
