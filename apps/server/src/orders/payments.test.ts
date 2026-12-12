import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { sql, type Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NewOrderInput } from '@jcoms/domain';
import { buildApp } from '../app';
import { COOKIE } from '../auth/sessions';
import type { Database } from '../db/schema';
import { freshTestDb, testDatabaseUrl } from '../db/test-db';

const url = testDatabaseUrl();

describe.skipIf(!url)('money: payments, Money back, undo and the hand-over (PAY-1…7)', () => {
  let db: Kysely<Database>;
  let app: FastifyInstance;
  const clock = new Date('2026-12-12T04:30:00Z');
  let owner = '';
  let asha = '';
  let ramesh = 0;

  async function call(method: 'GET' | 'POST' | 'PUT', path: string, cookie: string, body?: object, saveKey: string = randomUUID()) {
    const res = await app.inject({
      method,
      url: path,
      remoteAddress: '127.0.0.1',
      headers: { cookie: `${COOKIE}=${cookie}`, ...(method === 'GET' ? {} : { 'idempotency-key': saveKey }) },
      ...(body ? { payload: body } : {}),
    });
    return { status: res.statusCode, body: res.body ? res.json() : undefined, replay: res.headers['idempotent-replay'] === 'true' };
  }

  const newOrder = async (extra: Partial<NewOrderInput> = {}) =>
    (
      await call('POST', '/api/v1/orders', asha, {
        customerId: null,
        mobile: '9820012345',
        name: 'Sunita Patil',
        items: [{ category: 'Ring', metal: 'g22', weightMg: null, size: '', notes: '' }],
        deliveryDate: '2026-12-20',
        urgent: false,
        karigarId: ramesh,
        notes: '',
        estimate: 3_200_000,
        advance: 1_000_000,
        advanceMethod: 'cash',
        advanceReference: '',
        ...extra,
      })
    ).body.order.orderNo as number;
  const money = async (orderNo: number) => {
    const { order } = (await call('GET', `/api/v1/orders/${orderNo}`, asha)).body;
    const paid = order.payments.reduce((sum: number, p: { amount: number }) => sum + p.amount, 0);
    const total = order.status === 'cancelled' ? 0 : (order.finalAmount ?? order.estimate);
    return { order, paid, due: total - paid };
  };
  const pay = (orderNo: number, body: object, cookie = asha, key?: string) => call('POST', `/api/v1/orders/${orderNo}/payments`, cookie, body, key);
  const step = (orderNo: number, action: string, from: string, cookie = asha) => call('POST', `/api/v1/orders/${orderNo}/step`, cookie, { action, from });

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

  it('a payment is added at any time and the due goes down by it (PAY-1, PAY-2)', async () => {
    const no = await newOrder();
    expect((await money(no)).due).toBe(2_200_000);
    const res = await pay(no, { direction: 'in', amount: 500_050, method: 'upi', reference: ' 88213 ' });
    expect(res.status).toBe(201);
    const { order, due } = await money(no);
    expect(due).toBe(1_699_950);
    expect(order.payments.at(-1)).toMatchObject({ amount: 500_050, method: 'upi', reference: '88213', receivedOn: '2026-12-12', by: 'Asha', undone: false });
    expect(order.history[0]).toMatchObject({ kind: 'payment', by: 'Asha', details: { amount: 500_050, method: 'upi' } });
  });

  it('a double tap or a retry on slow Wi-Fi saves a payment once (PAY-5)', async () => {
    const no = await newOrder();
    const key = randomUUID();
    const body = { direction: 'in', amount: 300_000, method: 'cash', reference: '' };
    const [one, two] = await Promise.all([pay(no, body, asha, key), pay(no, body, asha, key)]);
    expect([one.status, two.status]).toEqual([201, 201]);
    expect(one.body).toEqual(two.body);
    expect((await pay(no, body, asha, key)).replay).toBe(true);
    expect((await money(no)).order.payments).toHaveLength(2); // the advance and this one
  });

  it('only the owner undoes a payment; it stays on the order, struck through, and no longer counts (PAY-4)', async () => {
    const no = await newOrder();
    const wrong = (await pay(no, { direction: 'in', amount: 500_000, method: 'cash', reference: '' })).body.payment.id;
    expect((await call('POST', `/api/v1/orders/${no}/payments/${wrong}/undo`, asha)).status).toBe(403);
    const undo = await call('POST', `/api/v1/orders/${no}/payments/${wrong}/undo`, owner);
    expect(undo.status).toBe(201);

    const { order, due } = await money(no);
    expect(due).toBe(2_200_000);
    expect(order.payments.find((p: { id: number }) => p.id === wrong)).toMatchObject({ undone: true });
    expect(order.payments.find((p: { reverses: number }) => p.reverses === wrong)).toMatchObject({ amount: -500_000, method: 'cash', by: 'Owner' });
    expect(order.history[0]).toMatchObject({ kind: 'payment_undone', by: 'Owner', details: { amount: 500_000 } });

    expect((await call('POST', `/api/v1/orders/${no}/payments/${wrong}/undo`, owner)).body).toMatchObject({ error: 'already_undone' });
    expect((await call('POST', `/api/v1/orders/${no}/payments/${undo.body.payment.id}/undo`, owner)).body).toMatchObject({ error: 'cannot_undo' });
    expect((await call('POST', `/api/v1/orders/${no}/payments/999999/undo`, owner)).status).toBe(404);
  });

  it('payments can never be changed or deleted, even straight in the database (PAY-4)', async () => {
    // The types already refuse this; the database refuses it too.
    await expect(sql`UPDATE payments SET reference = 'changed'`.execute(db)).rejects.toMatchObject({ code: 'JC001' });
    await expect(db.deleteFrom('payments').execute()).rejects.toMatchObject({ code: 'JC001' });
  });

  it('a cancelled order shows Refund due, and Money back brings it to nothing (PAY-6)', async () => {
    const no = await newOrder();
    await step(no, 'cancel', 'booked', owner);
    expect((await money(no)).due).toBe(-1_000_000); // the advance is to give back
    expect((await pay(no, { direction: 'in', amount: 100, method: 'cash', reference: '' })).body).toMatchObject({ error: 'order_cancelled' });
    expect((await pay(no, { direction: 'back', amount: 1_000_100, method: 'cash', reference: '' })).body).toMatchObject({ error: 'more_than_paid', path: ['amount'] });
    expect((await pay(no, { direction: 'back', amount: 1_000_000, method: 'cash', reference: '' })).status).toBe(201);
    const { order, due } = await money(no);
    expect(due).toBe(0);
    expect(order.payments.at(-1)).toMatchObject({ amount: -1_000_000 });
  });

  it('paying more than the total shows Refund due (PAY-6)', async () => {
    const no = await newOrder({ estimate: 1_000_000, advance: 1_200_000 });
    expect((await money(no)).due).toBe(-200_000);
  });

  it('the hand-over sets the final amount, takes the money and marks Delivered in one save (STA-2, PAY-3)', async () => {
    const no = await newOrder();
    await step(no, 'advance', 'booked');
    // Not Ready yet: refused, nothing saved.
    const early = await call('POST', `/api/v1/orders/${no}/hand-over`, asha, { from: 'with_karigar', finalAmount: null, takingNow: 0, method: null, reference: '' });
    expect(early.body).toMatchObject({ error: 'not_ready' });
    await step(no, 'advance', 'with_karigar');

    const hand = await call('POST', `/api/v1/orders/${no}/hand-over`, asha, { from: 'ready', finalAmount: 3_450_000, takingNow: 2_450_000, method: 'upi', reference: '7731' });
    expect(hand.body).toEqual({ status: 'delivered' });
    const { order, due } = await money(no);
    expect(order).toMatchObject({ status: 'delivered', finalAmount: 3_450_000 });
    expect(due).toBe(0);
    expect(order.history.slice(0, 2).map((h: { kind: string }) => h.kind)).toEqual(['step', 'payment']);
    expect(order.history[0]).toMatchObject({ to: 'delivered', details: { finalAmount: 3_450_000 } });

    // A second device tapping it too is told, and nothing is taken twice.
    const again = await call('POST', `/api/v1/orders/${no}/hand-over`, owner, { from: 'ready', finalAmount: null, takingNow: 2_450_000, method: 'upi', reference: '' });
    expect(again.body).toMatchObject({ error: 'order_moved' });
    expect((await money(no)).due).toBe(0);
  });

  it('handing over with money still due is allowed: they pay later, and the due stays on the order', async () => {
    const no = await newOrder({ karigarId: ramesh });
    await step(no, 'advance', 'booked');
    await step(no, 'advance', 'with_karigar');
    expect((await call('POST', `/api/v1/orders/${no}/hand-over`, asha, { from: 'ready', finalAmount: null, takingNow: 0, method: null, reference: '' })).body).toEqual({ status: 'delivered' });
    expect((await money(no)).due).toBe(2_200_000);
    expect((await pay(no, { direction: 'in', amount: 2_200_000, method: 'cash', reference: '' })).status).toBe(201); // paid a week later
    expect((await money(no)).due).toBe(0);
  });

  it('the owner can correct the final amount later; the change is in the history', async () => {
    const no = await newOrder();
    await step(no, 'advance', 'booked');
    await step(no, 'advance', 'with_karigar');
    await call('POST', `/api/v1/orders/${no}/hand-over`, asha, { from: 'ready', finalAmount: 3_000_000, takingNow: 0, method: null, reference: '' });
    const { order } = await money(no);
    const body = {
      deliveryDate: order.deliveryDate,
      urgent: false,
      karigarId: ramesh,
      notes: '',
      estimate: order.estimate,
      finalAmount: 3_100_000,
      items: order.items.map(({ id, category, metal, weightMg, size, notes, photoId }: Record<string, unknown>) => ({ id, category, metal, weightMg, size, notes, photoId })),
    };
    expect((await call('PUT', `/api/v1/orders/${no}`, asha, body)).body).toMatchObject({ error: 'owner_only' });
    expect((await call('PUT', `/api/v1/orders/${no}`, owner, body)).body).toEqual({ changed: true });
    const after = await money(no);
    expect(after.order.finalAmount).toBe(3_100_000);
    expect(after.order.history[0].details.changes.finalAmount).toEqual({ from: 3_000_000, to: 3_100_000 });
    // Leaving it out keeps it.
    const { finalAmount: _, ...without } = body;
    expect((await call('PUT', `/api/v1/orders/${no}`, owner, { ...without, notes: 'Collected by her son' })).body).toEqual({ changed: true });
    expect((await money(no)).order.finalAmount).toBe(3_100_000);
  });

  it('the customer owes what is due across their orders', async () => {
    const [customer] = (await call('GET', '/api/v1/customers?mobile=9820012345', asha)).body.customers;
    const page = (await call('GET', `/api/v1/customers/${customer.id}`, asha)).body;
    const dues = page.orders.map((o: { due: number }) => Math.max(o.due, 0));
    expect(page.customer.owes).toBe(dues.reduce((a: number, b: number) => a + b, 0));
  });
});
