import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NewOrderInput, OrderItemInput } from '@jcoms/domain';
import { buildApp } from '../app';
import { COOKIE } from '../auth/sessions';
import type { Database } from '../db/schema';
import { freshTestDb, testDatabaseUrl } from '../db/test-db';

const url = testDatabaseUrl();

describe.skipIf(!url)('karigars, customers and new orders (KAR-1, ORD-1…4, ORD-7, CUS-3)', () => {
  let db: Kysely<Database>;
  let app: FastifyInstance;
  // 10:00 in the shop on 12 Dec 2026.
  const clock = new Date('2026-12-12T04:30:00Z');
  let owner = '';
  let asha = '';

  async function call(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, cookie: string, body?: object, saveKey: string = randomUUID()) {
    const res = await app.inject({
      method,
      url: path,
      remoteAddress: '127.0.0.1',
      headers: { cookie: `${COOKIE}=${cookie}`, ...(method === 'GET' ? {} : { 'idempotency-key': saveKey }) },
      ...(body ? { payload: body } : {}),
    });
    return { status: res.statusCode, body: res.body ? res.json() : undefined, replay: res.headers['idempotent-replay'] === 'true' };
  }

  const slip = (extra: Partial<NewOrderInput> = {}): NewOrderInput => ({
    customerId: null,
    mobile: '98200 12345',
    name: 'Sunita Patil',
    items: [{ category: 'Ring', metal: 'g22', weightMg: 4_250, size: '14', notes: 'Floral, like the photo' }],
    deliveryDate: '2026-12-20',
    urgent: false,
    karigarId: null,
    notes: '',
    estimate: 3_200_000,
    advance: 1_000_000,
    advanceMethod: 'cash',
    advanceReference: '',
    ...extra,
  });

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

  let ramesh = 0;

  it('the owner adds karigars; staff can see the list but not change it', async () => {
    const res = await call('POST', '/api/v1/karigars', owner, { name: ' Ramesh  Soni ', phone: '+91 98765 43210' });
    expect(res.status).toBe(201);
    expect(res.body.karigar).toMatchObject({ name: 'Ramesh Soni', phone: '9876543210' });
    ramesh = res.body.karigar.id;
    expect((await call('POST', '/api/v1/karigars', owner, { name: 'Anil', phone: '' })).status).toBe(201);

    expect((await call('GET', '/api/v1/karigars', asha)).body.karigars.map((k: { name: string }) => k.name)).toEqual(['Anil', 'Ramesh Soni']);
    expect((await call('POST', '/api/v1/karigars', asha, { name: 'Mahesh', phone: '' })).status).toBe(403);
  });

  it('two karigars on the list never share a name, but a removed one frees it', async () => {
    const twin = await call('POST', '/api/v1/karigars', owner, { name: 'ramesh soni', phone: '' });
    expect(twin.status).toBe(409);
    expect(twin.body).toMatchObject({ error: 'name_taken', path: ['name'] });

    const anil = (await call('GET', '/api/v1/karigars', owner)).body.karigars.find((k: { name: string }) => k.name === 'Anil');
    expect((await call('PUT', `/api/v1/karigars/${anil.id}`, owner, { name: 'Ramesh Soni', phone: '' })).status).toBe(409);
    expect((await call('PUT', `/api/v1/karigars/${anil.id}`, owner, { name: 'Anil Verma', phone: '9123456789' })).body.karigar).toMatchObject({ name: 'Anil Verma' });
    expect((await call('DELETE', `/api/v1/karigars/${anil.id}`, owner)).status).toBe(204);
    expect((await call('POST', '/api/v1/karigars', owner, { name: 'Anil Verma', phone: '' })).status).toBe(201);
  });

  let first = { id: 0, orderNo: 0 };

  it('a new order from the slip makes the customer, the order, its items and the advance in one save', async () => {
    const res = await call('POST', '/api/v1/orders', asha, slip({ karigarId: ramesh }));
    expect(res.status).toBe(201);
    first = res.body.order;
    expect(first.orderNo).toBe(1001);

    const page = await call('GET', '/api/v1/orders/1001', asha);
    expect(page.status).toBe(200);
    expect(page.body.order).toMatchObject({
      orderNo: 1001,
      status: 'booked',
      bookedOn: '2026-12-12',
      deliveryDate: '2026-12-20',
      estimate: 3_200_000,
      finalAmount: null,
      createdBy: 'Asha',
      customer: { name: 'Sunita Patil', mobile: '9820012345' },
      karigar: { name: 'Ramesh Soni' },
      items: [{ position: 1, category: 'Ring', metal: 'g22', weightMg: 4_250, size: '14', notes: 'Floral, like the photo' }],
      payments: [{ amount: 1_000_000, method: 'cash', receivedOn: '2026-12-12', undone: false, by: 'Asha' }],
    });
    // Newest first: the advance, then the order being booked. Both by Asha.
    expect(page.body.order.history.map((h: { kind: string; by: string }) => `${h.kind} by ${h.by}`)).toEqual(['payment by Asha', 'created by Asha']);
  });

  it('a double tap saves the order once, and the next order takes the next number', async () => {
    const key = randomUUID();
    const one = await call('POST', '/api/v1/orders', asha, slip({ advance: 0, advanceMethod: null }), key);
    const again = await call('POST', '/api/v1/orders', asha, slip({ advance: 0, advanceMethod: null }), key);
    expect(one.body.order.orderNo).toBe(1002);
    expect(again).toMatchObject({ status: 201, replay: true, body: one.body });
    expect((await call('POST', '/api/v1/orders', asha, slip({ advance: 0, advanceMethod: null }))).body.order.orderNo).toBe(1003);
    const sunita = await db.selectFrom('customers').select('id').where('mobile', '=', '9820012345').execute();
    expect(sunita).toHaveLength(3); // each order above made a new customer: none was picked
  });

  it('typing a known mobile finds the customer, with their open orders and what they owe (ORD-4, CUS-3)', async () => {
    const found = await call('GET', '/api/v1/customers?mobile=%2B91%2098200%2012345', asha);
    expect(found.status).toBe(200);
    expect(found.body.customers[0]).toMatchObject({ name: 'Sunita Patil', openOrders: 1, owes: 2_200_000 });
    expect((await call('GET', '/api/v1/customers?mobile=12345', asha)).status).toBe(400);
    expect((await call('GET', '/api/v1/customers?mobile=9999999999', asha)).body.customers).toEqual([]);
  });

  it('an order for a picked customer keeps their name; a mobile that does not match is refused', async () => {
    const [customer] = (await call('GET', '/api/v1/customers?mobile=9820012345', asha)).body.customers;
    const res = await call('POST', '/api/v1/orders', asha, slip({ customerId: customer.id, name: 'Someone Else', advance: 0, advanceMethod: null }));
    expect(res.status).toBe(201);
    expect((await call('GET', `/api/v1/orders/${res.body.order.orderNo}`, asha)).body.order.customer).toMatchObject({ id: customer.id, name: 'Sunita Patil' });

    const wrong = await call('POST', '/api/v1/orders', asha, slip({ customerId: customer.id, mobile: '9123456789' }));
    expect(wrong).toMatchObject({ status: 409, body: { error: 'customer_changed' } });
  });

  it('refuses a bad order with the field to fix, and saves nothing, not even a number', async () => {
    const before = await db.selectFrom('orders').select(({ fn }) => fn.countAll<string>().as('n')).executeTakeFirstOrThrow();
    expect((await call('POST', '/api/v1/orders', asha, slip({ items: [] }))).body).toMatchObject({ error: 'invalid', path: ['items'] });
    expect((await call('POST', '/api/v1/orders', asha, slip({ advanceMethod: null }))).body).toMatchObject({ error: 'invalid', path: ['advanceMethod'] });
    expect((await call('POST', '/api/v1/orders', asha, slip({ deliveryDate: '2029-01-01' }))).body).toMatchObject({ error: 'invalid', path: ['deliveryDate'] });
    expect((await call('POST', '/api/v1/orders', asha, slip({ mobile: '12345' }))).body).toMatchObject({ error: 'invalid', path: ['mobile'] });

    const gone = (await call('GET', '/api/v1/karigars', owner)).body.karigars.find((k: { name: string }) => k.name === 'Anil Verma');
    await call('DELETE', `/api/v1/karigars/${gone.id}`, owner);
    expect((await call('POST', '/api/v1/orders', asha, slip({ karigarId: gone.id }))).body).toMatchObject({ error: 'karigar_gone', path: ['karigarId'] });

    const after = await db.selectFrom('orders').select(({ fn }) => fn.countAll<string>().as('n')).executeTakeFirstOrThrow();
    expect(after.n).toBe(before.n);
    const next = await call('POST', '/api/v1/orders', asha, slip({ advance: 0, advanceMethod: null }));
    expect(next.body.order.orderNo).toBe(Number(before.n) + 1001); // no gap after the refusals (ORD-7)
  });

  const step = (cookie: string, no: number, action: string, from: string, extra: object = {}) =>
    call('POST', `/api/v1/orders/${no}/step`, cookie, { action, from, ...extra });

  it('steps move one tap at a time and each is kept in the history with who did it (STA-1, STA-6)', async () => {
    const [{ orderNo }] = [(await call('POST', '/api/v1/orders', asha, slip({ advance: 0, advanceMethod: null }))).body.order];
    // No karigar yet: moving to With karigar asks for one (STA-2).
    expect((await step(asha, orderNo, 'advance', 'booked')).body).toMatchObject({ error: 'karigar_needed', path: ['karigarId'] });
    expect((await step(asha, orderNo, 'advance', 'booked', { karigarId: ramesh })).body).toEqual({ status: 'with_karigar' });
    expect((await step(asha, orderNo, 'advance', 'with_karigar')).body).toEqual({ status: 'ready' });
    expect((await step(owner, orderNo, 'advance', 'ready')).body).toEqual({ status: 'delivered' });

    const page = (await call('GET', `/api/v1/orders/${orderNo}`, asha)).body.order;
    expect(page.karigar).toMatchObject({ name: 'Ramesh Soni' });
    expect(page.history.slice(0, 3).map((h: { from: string; to: string; by: string }) => `${h.from}→${h.to} by ${h.by}`)).toEqual([
      'ready→delivered by Owner',
      'with_karigar→ready by Asha',
      'booked→with_karigar by Asha',
    ]);

    // Back from Delivered is the owner's call (STA-3).
    expect((await step(asha, orderNo, 'back', 'delivered')).body).toMatchObject({ error: 'owner_only' });
    expect((await step(owner, orderNo, 'back', 'delivered')).body).toEqual({ status: 'ready' });
  });

  it('two devices tapping at once move the order one step, not two', async () => {
    const { orderNo } = (await call('POST', '/api/v1/orders', asha, slip({ karigarId: ramesh, advance: 0, advanceMethod: null }))).body.order;
    expect((await step(asha, orderNo, 'advance', 'booked')).status).toBe(200);
    const late = await step(owner, orderNo, 'advance', 'booked');
    expect(late).toMatchObject({ status: 409, body: { error: 'order_moved', status: 'with_karigar' } });
    expect(late.body.message).toContain('With karigar');
  });

  it('on hold remembers the step; cancel and reopen are the owner\'s (STA-4)', async () => {
    const { orderNo } = (await call('POST', '/api/v1/orders', asha, slip({ karigarId: ramesh, advance: 0, advanceMethod: null }))).body.order;
    await step(asha, orderNo, 'advance', 'booked');
    expect((await step(asha, orderNo, 'hold', 'with_karigar')).body).toEqual({ status: 'on_hold' });
    expect((await step(asha, orderNo, 'advance', 'on_hold')).body).toMatchObject({ error: 'on_hold', message: 'This order is on hold. Resume it first.' });
    expect((await step(asha, orderNo, 'resume', 'on_hold')).body).toEqual({ status: 'with_karigar' });

    expect((await step(asha, orderNo, 'cancel', 'with_karigar')).body).toMatchObject({ error: 'owner_only' });
    expect((await step(owner, orderNo, 'cancel', 'with_karigar')).body).toEqual({ status: 'cancelled' });
    expect((await step(asha, orderNo, 'reopen', 'cancelled')).body).toMatchObject({ error: 'owner_only' });
    expect((await step(owner, orderNo, 'reopen', 'cancelled')).body).toEqual({ status: 'with_karigar' });
  });

  it('editing an order keeps item ids, records what was and what is, and skips a save that changes nothing (ORD-6)', async () => {
    const { orderNo } = (await call('POST', '/api/v1/orders', asha, slip({
      advance: 0,
      advanceMethod: null,
      items: [
        { category: 'Ring', metal: 'g22', weightMg: 4_250, size: '14', notes: '' },
        { category: 'Chain', metal: 'g22', weightMg: null, size: '', notes: '18 inch' },
      ],
    }))).body.order;
    const before = (await call('GET', `/api/v1/orders/${orderNo}`, asha)).body.order;
    const [ring, chain] = before.items;
    const edit = (cookie: string, change: object = {}) =>
      call('PUT', `/api/v1/orders/${orderNo}`, cookie, {
        deliveryDate: before.deliveryDate,
        urgent: before.urgent,
        karigarId: null,
        notes: before.notes,
        estimate: before.estimate,
        items: before.items.map(({ id, category, metal, weightMg, size, notes }: Record<string, unknown>) => ({ id, category, metal, weightMg, size, notes })),
        ...change,
      });

    expect((await edit(asha)).body).toEqual({ changed: false });
    // Drop the ring, keep the chain first, add earrings; move the date.
    const res = await edit(asha, {
      deliveryDate: '2026-12-24',
      items: [
        { id: chain.id, category: 'Chain', metal: 'g22', weightMg: 12_000, size: '', notes: '18 inch' },
        { id: null, category: 'Earrings', metal: 'g18', weightMg: null, size: '', notes: '' },
      ],
    });
    expect(res.body).toEqual({ changed: true });

    const after = (await call('GET', `/api/v1/orders/${orderNo}`, asha)).body.order;
    expect(after.deliveryDate).toBe('2026-12-24');
    expect(after.items.map((i: { id: number; position: number; category: string }) => [i.position, i.category, i.id === chain.id])).toEqual([
      [1, 'Chain', true],
      [2, 'Earrings', false],
    ]);
    expect(after.items.some((i: { id: number }) => i.id === ring.id)).toBe(false);
    const [line] = after.history;
    expect(line).toMatchObject({ kind: 'edited', by: 'Asha', details: { changes: { deliveryDate: { from: '2026-12-20', to: '2026-12-24' } } } });
    expect(line.details.changes.items.to).toHaveLength(2);
    expect(Object.keys(line.details.changes).sort()).toEqual(['deliveryDate', 'items']); // jsonb keeps keys in its own order
  });

  it('a delivered order can only be edited by the owner, and an order with the karigar keeps one', async () => {
    const { orderNo } = (await call('POST', '/api/v1/orders', asha, slip({ karigarId: ramesh, advance: 0, advanceMethod: null }))).body.order;
    const body = (change: object) => ({ deliveryDate: '2026-12-20', urgent: false, karigarId: ramesh, notes: '', estimate: 3_200_000, items: [], ...change });
    const page = (await call('GET', `/api/v1/orders/${orderNo}`, asha)).body.order;
    const items = page.items.map(({ id, category, metal, weightMg, size, notes }: Record<string, unknown>) => ({ id, category, metal, weightMg, size, notes }));

    await step(asha, orderNo, 'advance', 'booked');
    expect((await call('PUT', `/api/v1/orders/${orderNo}`, asha, body({ items, karigarId: null }))).body).toMatchObject({ error: 'karigar_needed' });
    await step(asha, orderNo, 'advance', 'with_karigar');
    await step(asha, orderNo, 'advance', 'ready');
    expect((await call('PUT', `/api/v1/orders/${orderNo}`, asha, body({ items, urgent: true }))).body).toMatchObject({ error: 'owner_only' });
    expect((await call('PUT', `/api/v1/orders/${orderNo}`, owner, body({ items, urgent: true }))).body).toEqual({ changed: true });
  });

  it('the order list has one line per order, with what is due (the filters are in finding.test.ts)', async () => {
    const { orders, today } = (await call('GET', '/api/v1/orders?show=all', asha)).body;
    expect(today).toBe('2026-12-12');
    expect(orders.find((o: { orderNo: number }) => o.orderNo === 1001)).toMatchObject({
      orderNo: 1001,
      status: 'booked',
      deliveryDate: '2026-12-20',
      urgent: false,
      customer: 'Sunita Patil',
      mobile: '9820012345',
      items: 'Ring',
      due: 2_200_000,
    });
    expect(orders.some((o: { items: string }) => o.items === 'Chain + 1 more')).toBe(true);
  });

  it('the customer page shows their orders and what they owe, and their details can be corrected (CUS-1, CUS-2)', async () => {
    const [sunita] = (await call('GET', '/api/v1/customers?mobile=9820012345', asha)).body.customers;
    const page = await call('GET', `/api/v1/customers/${sunita.id}`, asha);
    expect(page.body.customer).toMatchObject({ name: 'Sunita Patil', mobile: '9820012345', orders: 2, openOrders: 2, owes: 2_200_000 + 3_200_000 }); // 1001 and the order for her picked above
    expect(page.body.orders.map((o: { orderNo: number }) => o.orderNo)).toContain(1001);

    const edit = await call('PUT', `/api/v1/customers/${sunita.id}`, asha, { name: 'Sunita  Patel', mobile: '98200-12345', notes: 'Ring size 14, likes matte' });
    expect(edit.body.customer).toEqual({ id: sunita.id, name: 'Sunita Patel', mobile: '9820012345', notes: 'Ring size 14, likes matte' });
    expect((await call('GET', '/api/v1/orders/1001', asha)).body.order.customer.name).toBe('Sunita Patel');
    expect((await call('PUT', `/api/v1/customers/${sunita.id}`, asha, { name: 'Sunita', mobile: '12345', notes: '' })).body).toMatchObject({ path: ['mobile'] });
    expect((await call('GET', '/api/v1/customers/99999', asha)).body).toMatchObject({ error: 'not_found' });
  });

  it('without a mobile, the customers list shows the latest first', async () => {
    const { customers } = (await call('GET', '/api/v1/customers', asha)).body;
    expect(customers.length).toBeGreaterThan(1);
    expect(customers[0]).toHaveProperty('owes');
  });

  const jpeg = (n: number) => Buffer.from([0xff, 0xd8, 0xff, 0xe0, n, 1, 2, 3]);
  async function sendPhoto(bytes: Buffer, cookie = asha, type = 'image/jpeg') {
    const res = await app.inject({ method: 'POST', url: '/api/v1/photos', remoteAddress: '127.0.0.1', headers: { cookie: `${COOKIE}=${cookie}`, 'content-type': type }, payload: bytes });
    return { status: res.statusCode, body: res.json() };
  }

  it('a photo sent while the order is typed joins its item when the order is saved (ORD-2, D32)', async () => {
    const sent = await sendPhoto(jpeg(1));
    expect(sent.status).toBe(201);
    const photoId = sent.body.photo.id;
    const items: OrderItemInput[] = [{ category: 'Ring', metal: 'g22', weightMg: null, size: '', notes: '', photoId }];
    const { orderNo } = (await call('POST', '/api/v1/orders', asha, slip({ items, advance: 0, advanceMethod: null }))).body.order;
    expect((await call('GET', `/api/v1/orders/${orderNo}`, asha)).body.order.items[0].photoId).toBe(photoId);

    const shown = await app.inject({ method: 'GET', url: `/api/v1/photos/${photoId}`, headers: { cookie: `${COOKIE}=${asha}` } });
    expect(shown.headers['content-type']).toBe('image/jpeg');
    expect(shown.rawPayload.equals(jpeg(1))).toBe(true);
    expect((await app.inject({ method: 'GET', url: `/api/v1/photos/${photoId}` })).statusCode).toBe(401);

    // The same photo can't go on a second order.
    expect((await call('POST', '/api/v1/orders', asha, slip({ items, advance: 0, advanceMethod: null }))).body).toMatchObject({ error: 'photo_gone', path: ['items', 0, 'photoId'] });
  });

  it('refuses anything that is not a JPEG photo', async () => {
    expect((await sendPhoto(Buffer.from('<svg/>'))).body).toMatchObject({ error: 'not_a_photo' });
    expect((await sendPhoto(Buffer.from('GIF89a'), asha, 'image/gif')).status).toBe(415);
  });

  it('editing can change or remove a photo, and removing an item removes its photo', async () => {
    const first = (await sendPhoto(jpeg(2))).body.photo.id;
    const items: OrderItemInput[] = [
      { category: 'Ring', metal: 'g22', weightMg: null, size: '', notes: '', photoId: first },
      { category: 'Chain', metal: 'g22', weightMg: null, size: '', notes: '', photoId: (await sendPhoto(jpeg(3))).body.photo.id },
    ];
    const { orderNo } = (await call('POST', '/api/v1/orders', asha, slip({ items, advance: 0, advanceMethod: null }))).body.order;
    const order = (await call('GET', `/api/v1/orders/${orderNo}`, asha)).body.order;
    const second = (await sendPhoto(jpeg(4))).body.photo.id;
    const edit = await call('PUT', `/api/v1/orders/${orderNo}`, asha, {
      deliveryDate: order.deliveryDate,
      urgent: false,
      karigarId: null,
      notes: '',
      estimate: order.estimate,
      // A new photo for the ring; the chain is taken off the order.
      items: [{ id: order.items[0].id, category: 'Ring', metal: 'g22', weightMg: null, size: '', notes: '', photoId: second }],
    });
    expect(edit.body).toEqual({ changed: true });
    expect((await call('GET', `/api/v1/orders/${orderNo}`, asha)).body.order.items.map((i: { photoId: number }) => i.photoId)).toEqual([second]);
    const left = await db.selectFrom('photos').select('id').where('id', 'in', [first, items[1]!.photoId]).execute();
    expect(left).toEqual([]);
  });

  it('photos never saved with an order are cleared after a day', async () => {
    const spare = (await sendPhoto(jpeg(5))).body.photo.id;
    const { forgetUnusedPhotos } = await import('./photos');
    expect(await forgetUnusedPhotos(db, new Date(Date.now() + 60_000))).toBe(0);
    expect(await forgetUnusedPhotos(db, new Date(Date.now() + 25 * 60 * 60_000))).toBeGreaterThanOrEqual(1);
    expect(await db.selectFrom('photos').select('id').where('id', '=', spare).executeTakeFirst()).toBeUndefined();
    expect(await db.selectFrom('photos').select('id').where('order_item_id', 'is not', null).execute()).not.toEqual([]);
  });

  const karigarNames = async () => (await call('GET', '/api/v1/karigars', asha)).body.karigars.map((k: { name: string }) => k.name);

  it('staff can type a new karigar or item name on an order; both join their lists with the save (D38)', async () => {
    const res = await call('POST', '/api/v1/orders', asha, slip({
      newKarigar: '  suresh   kale ',
      items: [
        { category: ' nose  pin', metal: 'g22', weightMg: null, size: '', notes: '' },
        { category: 'RING', metal: 'g22', weightMg: null, size: '', notes: '' },
      ],
    }));
    expect(res.status).toBe(201);
    const page = (await call('GET', `/api/v1/orders/${res.body.order.orderNo}`, asha)).body.order;
    expect(page.karigar).toMatchObject({ name: 'Suresh kale', phone: '' });
    // A typed name that is on the list takes the list's spelling.
    expect(page.items.map((i: { category: string }) => i.category)).toEqual(['Nose pin', 'Ring']);

    expect(await karigarNames()).toContain('Suresh kale');
    const names = (await call('GET', '/api/v1/item-names', asha)).body.names;
    expect(names.slice(0, 2)).toEqual(['Ring', 'Chain']); // the usual items first
    expect(names.filter((n: string) => n.toLowerCase() === 'nose pin')).toEqual(['Nose pin']);
    expect(names.filter((n: string) => n === 'Ring')).toHaveLength(1);

    // Typed again in another case, both are the ones already on the list.
    const again = await call('POST', '/api/v1/orders', asha, slip({ newKarigar: 'SURESH KALE', items: [{ category: 'NOSE PIN', metal: 'g22', weightMg: null, size: '', notes: '' }] }));
    const second = (await call('GET', `/api/v1/orders/${again.body.order.orderNo}`, asha)).body.order;
    expect(second.karigar.id).toBe(page.karigar.id);
    expect(second.items[0].category).toBe('Nose pin');
    expect((await karigarNames()).filter((n: string) => n.toLowerCase() === 'suresh kale')).toHaveLength(1);

    // Picked from the list and typed as new at once is refused.
    expect((await call('POST', '/api/v1/orders', asha, slip({ karigarId: ramesh, newKarigar: 'Suresh' }))).body).toMatchObject({ error: 'invalid', path: ['karigarId'] });
  });

  it('sending to a karigar, or editing the order, can name a new karigar too (D38)', async () => {
    const { orderNo } = (await call('POST', '/api/v1/orders', asha, slip({ advance: 0, advanceMethod: null }))).body.order;
    expect((await step(asha, orderNo, 'advance', 'booked', { newKarigar: 'mahesh' })).body).toEqual({ status: 'with_karigar' });
    expect((await call('GET', `/api/v1/orders/${orderNo}`, asha)).body.order.karigar).toMatchObject({ name: 'Mahesh' });

    const before = (await call('GET', `/api/v1/orders/${orderNo}`, asha)).body.order;
    const edited = await call('PUT', `/api/v1/orders/${orderNo}`, asha, {
      deliveryDate: before.deliveryDate,
      urgent: before.urgent,
      karigarId: null,
      newKarigar: 'Dinesh',
      notes: before.notes,
      estimate: before.estimate,
      items: before.items.map(({ id, category, metal, weightMg, size, notes }: Record<string, unknown>) => ({ id, category, metal, weightMg, size, notes })),
    });
    expect(edited.body).toEqual({ changed: true });
    const after = (await call('GET', `/api/v1/orders/${orderNo}`, asha)).body.order;
    expect(after.karigar).toMatchObject({ name: 'Dinesh' });
    expect(after.history[0].details.changes.karigarId).toEqual({ from: before.karigar.id, to: after.karigar.id });
    expect(await karigarNames()).toEqual(expect.arrayContaining(['Mahesh', 'Dinesh']));
  });

  it('an order that does not exist is a plain "not found"', async () => {
    expect((await call('GET', '/api/v1/orders/999', asha)).body).toMatchObject({ error: 'not_found' });
    expect((await call('GET', '/api/v1/orders/abc', asha)).status).toBe(404);
  });

  it('signed-out devices see nothing', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/orders/1001' });
    expect(res.statusCode).toBe(401);
  });

  it('the salesperson is whoever saves the order, or the one picked; a change is in the history (ORD-8, D42)', async () => {
    const people = (await call('GET', '/api/v1/sign-in', asha)).body.staff as { id: number; name: string }[];
    const idOf = (name: string) => people.find((p) => p.name === name)!.id;

    const own = (await call('POST', '/api/v1/orders', asha, slip({ advance: 0, advanceMethod: null }))).body.order;
    expect((await call('GET', `/api/v1/orders/${own.orderNo}`, asha)).body.order).toMatchObject({ createdBy: 'Asha', salesperson: { id: idOf('Asha'), name: 'Asha' } });

    // The owner types in the slip for an order Asha sold.
    const forAsha = (await call('POST', '/api/v1/orders', owner, slip({ advance: 0, advanceMethod: null, salespersonId: idOf('Asha') }))).body.order;
    const before = (await call('GET', `/api/v1/orders/${forAsha.orderNo}`, owner)).body.order;
    expect(before).toMatchObject({ createdBy: 'Owner', salesperson: { name: 'Asha' } });

    const edit = (cookie: string, change: object) =>
      call('PUT', `/api/v1/orders/${forAsha.orderNo}`, cookie, {
        deliveryDate: before.deliveryDate,
        urgent: before.urgent,
        karigarId: null,
        notes: before.notes,
        estimate: before.estimate,
        items: before.items.map(({ id, category, metal, weightMg, size, notes }: Record<string, unknown>) => ({ id, category, metal, weightMg, size, notes })),
        ...change,
      });
    expect((await edit(asha, { salespersonId: idOf('Asha') })).body).toEqual({ changed: false });
    expect((await edit(asha, { salespersonId: idOf('Owner') })).body).toEqual({ changed: true });
    const after = (await call('GET', `/api/v1/orders/${forAsha.orderNo}`, asha)).body.order;
    expect(after.salesperson).toMatchObject({ name: 'Owner' });
    expect(after.history[0]).toMatchObject({ kind: 'edited', by: 'Asha', details: { changes: { salesperson: { from: 'Asha', to: 'Owner' } } } });

    // Someone removed from the staff list stays on what they sold, but can't be picked anew.
    const kiran = (await call('POST', '/api/v1/staff', owner, { name: 'Kiran', pin: '3333' })).body.staff.id as number;
    const sold = (await call('POST', '/api/v1/orders', asha, slip({ advance: 0, advanceMethod: null, salespersonId: kiran }))).body.order;
    expect((await call('DELETE', `/api/v1/staff/${kiran}`, owner)).status).toBe(204);
    expect((await call('GET', `/api/v1/orders/${sold.orderNo}`, asha)).body.order.salesperson).toMatchObject({ name: 'Kiran' });
    const refused = await call('POST', '/api/v1/orders', asha, slip({ advance: 0, advanceMethod: null, salespersonId: kiran }));
    expect(refused).toMatchObject({ status: 409, body: { error: 'salesperson_gone', path: ['salespersonId'] } });
    expect((await edit(asha, { salespersonId: kiran })).body).toMatchObject({ error: 'salesperson_gone' });
  });

  it('URD and the advance are two payments, and together they count as paid (PAY-8, D43)', async () => {
    const { orderNo } = (await call('POST', '/api/v1/orders', asha, slip({ estimate: 10_000_000, urd: 2_000_000, advance: 500_000, advanceMethod: 'upi', advanceReference: '7781' }))).body.order;
    const order = (await call('GET', `/api/v1/orders/${orderNo}`, asha)).body.order;
    expect(order.payments).toMatchObject([
      { amount: 2_000_000, method: 'old_gold', reference: '', by: 'Asha' },
      { amount: 500_000, method: 'upi', reference: '7781', by: 'Asha' },
    ]);
    expect(order.history.filter((h: { kind: string }) => h.kind === 'payment').map((h: { details: object }) => h.details)).toEqual([
      { amount: 500_000, method: 'upi', advance: true },
      { amount: 2_000_000, method: 'old_gold', advance: true },
    ]);
    const row = (await call('GET', '/api/v1/orders?show=all', asha)).body.orders.find((o: { orderNo: number }) => o.orderNo === orderNo);
    expect(row.due).toBe(10_000_000 - 2_000_000 - 500_000);

    // URD alone: no "paid by" needed.
    const urdOnly = (await call('POST', '/api/v1/orders', asha, slip({ urd: 1_500_000, advance: 0, advanceMethod: null }))).body.order;
    expect((await call('GET', `/api/v1/orders/${urdOnly.orderNo}`, asha)).body.order.payments).toMatchObject([{ amount: 1_500_000, method: 'old_gold' }]);
  });

  it('a note after calling the customer goes in the history, and the newest shows in the lists (STA-7, D44)', async () => {
    const { orderNo } = (await call('POST', '/api/v1/orders', asha, slip({ karigarId: ramesh, deliveryDate: '2026-12-12' }))).body.order;
    expect((await call('POST', `/api/v1/orders/${orderNo}/step`, asha, { action: 'advance', from: 'booked' })).status).toBe(200);
    expect((await call('POST', `/api/v1/orders/${orderNo}/step`, asha, { action: 'advance', from: 'with_karigar' })).status).toBe(200);
    const readyRow = async () => (await call('GET', '/api/v1/today', asha)).body.ready.find((o: { orderNo: number }) => o.orderNo === orderNo);
    expect((await readyRow()).lastNote).toBeNull();

    const first = await call('POST', `/api/v1/orders/${orderNo}/notes`, asha, { text: '  No answer ', comingOn: null });
    expect(first.status).toBe(201);
    expect((await call('POST', `/api/v1/orders/${orderNo}/notes`, owner, { text: 'Will bring the old chain', comingOn: '2026-12-14' })).status).toBe(201);

    // The newest note takes over; both stay in the history with who wrote them.
    expect((await readyRow()).lastNote).toEqual({ text: 'Will bring the old chain', comingOn: '2026-12-14', at: clock.toISOString() });
    const notes = (await call('GET', `/api/v1/orders/${orderNo}`, asha)).body.order.history.filter((h: { kind: string }) => h.kind === 'note');
    expect(notes).toMatchObject([
      { details: { text: 'Will bring the old chain', comingOn: '2026-12-14' }, by: 'Owner' },
      { details: { text: 'No answer', comingOn: null }, by: 'Asha' },
    ]);

    // Something to say is needed; the day can't be past or a year off.
    expect((await call('POST', `/api/v1/orders/${orderNo}/notes`, asha, { text: ' ', comingOn: null })).body).toMatchObject({ error: 'invalid', path: ['text'] });
    const past = await call('POST', `/api/v1/orders/${orderNo}/notes`, asha, { text: '', comingOn: '2026-12-11' });
    expect(past).toMatchObject({ status: 400, body: { path: ['comingOn'], message: 'Pick today or a later day.' } });
    expect((await call('POST', `/api/v1/orders/${orderNo}/notes`, asha, { text: '', comingOn: '2027-12-14' })).status).toBe(400);
    expect((await call('POST', `/api/v1/orders/${orderNo}/notes`, asha, { text: '', comingOn: '2026-12-12' })).status).toBe(201); // today is fine

    // Once handed over, the order takes no more notes.
    const handOver = { from: 'ready', finalAmount: null, takingNow: 0, method: null, reference: '' };
    expect((await call('POST', `/api/v1/orders/${orderNo}/hand-over`, asha, handOver)).status).toBe(200);
    expect((await call('POST', `/api/v1/orders/${orderNo}/notes`, asha, { text: 'Happy with it' })).body).toMatchObject({ error: 'order_closed' });
    expect((await call('POST', '/api/v1/orders/999999/notes', asha, { text: 'x' })).status).toBe(404);
  });
});
