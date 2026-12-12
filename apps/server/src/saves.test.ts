import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildApp } from './app';
import { COOKIE } from './auth/sessions';
import type { Database } from './db/schema';
import { freshTestDb, testDatabaseUrl } from './db/test-db';
import { forgetOldSaveKeys, Refused } from './saves';

const url = testDatabaseUrl();

describe.skipIf(!url)('saves: save keys, history and live updates', () => {
  let db: Kysely<Database>;
  let app: FastifyInstance;
  let owner = '';
  let ownerId = 0;
  let orderId = 0;
  const published: unknown[] = [];

  async function post(path: string, body: object, key: string | null = randomUUID(), cookie = owner) {
    const res = await app.inject({
      method: 'POST',
      url: path,
      remoteAddress: '127.0.0.1',
      headers: { cookie: `${COOKIE}=${cookie}`, ...(key ? { 'idempotency-key': key } : {}) },
      payload: body,
    });
    return { status: res.statusCode, body: res.body ? res.json() : undefined, replay: res.headers['idempotent-replay'] === 'true' };
  }
  const countStaff = async () => (await db.selectFrom('staff').select((eb) => eb.fn.countAll<string>().as('n')).executeTakeFirstOrThrow()).n;

  beforeAll(async () => {
    db = await freshTestDb(url!);
    app = buildApp({ db, now: () => new Date('2026-12-12T05:00:00Z') });

    // Test-only saves that write order history, as the order screens will from M2.
    app.post<{ Body: { fail?: boolean } }>('/test/step', { preHandler: app.requireStaff }, (request, reply) =>
      app.save(request, reply, async ({ history, changed }) => {
        await history({ orderId, kind: 'step', fromStatus: 'booked', toStatus: 'with_karigar', details: { karigar: 'Ramesh' } });
        if (request.body.fail) throw new Refused(409, 'test_refused', 'Refused on purpose');
        changed('orders');
        return { status: 200, body: { ok: true } };
      }),
    );
    await app.ready();
    vi.spyOn(app.live, 'publish').mockImplementation((event, data) => void published.push({ event, data }));

    const setup = await app.inject({ method: 'POST', url: '/api/v1/setup', remoteAddress: '127.0.0.1', payload: { name: 'Owner', pin: '1111' } });
    owner = /jcoms_session=([^;]*)/.exec(String(setup.headers['set-cookie']))![1]!;
    ownerId = setup.json().staff.id;
    const customer = await db.insertInto('customers').values({ name: 'Sunita Patil', mobile: '9876500101', created_by: ownerId }).returning('id').executeTakeFirstOrThrow();
    orderId = (
      await db.insertInto('orders').values({ customer_id: customer.id, booked_on: '2026-12-12', delivery_date: '2026-12-19', created_by: ownerId }).returning('id').executeTakeFirstOrThrow()
    ).id;
    published.length = 0;
  });

  afterAll(async () => {
    await app?.close();
    await db?.destroy();
  });

  it('refuses a save without a key', async () => {
    const res = await post('/api/v1/staff', { name: 'Asha', pin: '2222' }, null);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('save_key_missing');
  });

  it('saves once when the same save is sent twice (double tap, retry after a Wi-Fi drop)', async () => {
    const key = randomUUID();
    const before = await countStaff();
    const first = await post('/api/v1/staff', { name: 'Asha', pin: '2222' }, key);
    const again = await post('/api/v1/staff', { name: 'Asha', pin: '2222' }, key);
    expect(first.status).toBe(201);
    expect(again).toEqual({ ...first, replay: true });
    expect(Number(await countStaff())).toBe(Number(before) + 1);
  });

  it('saves once when both copies arrive at the same moment', async () => {
    const key = randomUUID();
    const before = await countStaff();
    const results = await Promise.all(Array.from({ length: 5 }, () => post('/api/v1/staff', { name: 'Kiran', pin: '3333' }, key)));
    expect(results.map((r) => r.status)).toEqual([201, 201, 201, 201, 201]);
    expect(new Set(results.map((r) => r.body.staff.id)).size).toBe(1);
    expect(results.filter((r) => !r.replay)).toHaveLength(1);
    expect(Number(await countStaff())).toBe(Number(before) + 1);
  });

  it('refuses a key reused for a different save', async () => {
    const key = randomUUID();
    await post('/api/v1/staff', { name: 'Ravi', pin: '4444' }, key);
    const other = await post('/api/v1/staff', { name: 'Meena', pin: '5555' }, key);
    expect(other.status).toBe(422);
    expect(other.body.error).toBe('save_key_reused');
  });

  it("a refused save keeps nothing, so the corrected one goes through with the same key", async () => {
    const key = randomUUID();
    const refused = await post('/api/v1/staff', { name: 'Asha', pin: '6666' }, key);
    expect(refused.status).toBe(409);
    expect(refused.body.error).toBe('name_taken');
    const fixed = await post('/api/v1/staff', { name: 'Asha K', pin: '6666' }, key);
    expect(fixed.status).toBe(201);
  });

  it('records who did it and when in the order history, with the save (AUD-1)', async () => {
    expect((await post('/test/step', {})).status).toBe(200);
    const rows = await db.selectFrom('order_history').selectAll().where('order_id', '=', orderId).execute();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      kind: 'step',
      from_status: 'booked',
      to_status: 'with_karigar',
      details: { karigar: 'Ramesh' },
      staff_id: ownerId,
      at: new Date('2026-12-12T05:00:00Z'),
    });
  });

  it('a refused save leaves no history behind', async () => {
    const before = (await db.selectFrom('order_history').selectAll().execute()).length;
    expect((await post('/test/step', { fail: true })).status).toBe(409);
    expect((await db.selectFrom('order_history').selectAll().execute()).length).toBe(before);
  });

  it('tells every device what changed, once per save and never for a repeat or a refusal', async () => {
    published.length = 0;
    const key = randomUUID();
    await post('/api/v1/staff', { name: 'Om', pin: '7777' }, key);
    await post('/api/v1/staff', { name: 'Om', pin: '7777' }, key);
    await post('/api/v1/staff', { name: 'Om', pin: '8888' });
    await post('/test/step', {});
    expect(published).toEqual([
      { event: 'changed', data: { topics: ['staff'] } },
      { event: 'changed', data: { topics: ['orders'] } },
    ]);
  });

  it('forgets save keys after 30 days', async () => {
    const all = await db.selectFrom('idempotency_keys').select('key').execute();
    expect(all.length).toBeGreaterThan(0);
    expect(await forgetOldSaveKeys(db, new Date('2027-01-10T05:00:00Z'))).toBe(0);
    expect(await forgetOldSaveKeys(db, new Date('2027-01-12T05:00:01Z'))).toBe(all.length);
  });
});
