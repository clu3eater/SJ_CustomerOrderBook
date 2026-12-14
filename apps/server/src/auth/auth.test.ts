import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PIN_TRIES } from '@jcoms/domain';
import { buildApp } from '../app';
import type { Database } from '../db/schema';
import { freshTestDb, testDatabaseUrl } from '../db/test-db';
import { resetOwnerPin } from './owner-pin';
import { hashPin, verifyPin } from './pins';
import { COOKIE, hashToken } from './sessions';

describe('PIN scrambling', () => {
  it('stores no PIN as typed, and checks it again', async () => {
    const stored = await hashPin('2222');
    expect(stored).toMatch(/^scrypt\$/);
    expect(stored).not.toContain('2222');
    expect(await verifyPin('2222', stored)).toBe(true);
    expect(await verifyPin('2223', stored)).toBe(false);
    expect(await hashPin('2222')).not.toBe(stored); // a new salt every time
  });
});

const url = testDatabaseUrl();

describe.skipIf(!url)('signing in, switching staff and the staff list (AUTH-1…3)', () => {
  let db: Kysely<Database>;
  let app: FastifyInstance;
  let clock = new Date('2026-12-12T04:30:00Z');
  const ids: Record<string, number> = {};

  const SHOP_PC = '127.0.0.1';
  const IPAD = '192.168.1.40';

  /** A request from a device holding `cookie`; returns the response and any new session cookie. */
  async function call(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, options: { cookie?: string; body?: object; from?: string; headers?: Record<string, string> } = {}) {
    const res = await app.inject({
      method,
      url: path,
      remoteAddress: options.from ?? IPAD,
      headers: {
        ...(options.cookie ? { cookie: `${COOKIE}=${options.cookie}` } : {}),
        // Every save carries a fresh save key, as the screens send (saves.ts).
        ...(method === 'GET' ? {} : { 'idempotency-key': randomUUID() }),
        ...options.headers,
      },
      ...(options.body ? { payload: options.body } : {}),
    });
    const set = res.headers['set-cookie'];
    const cookie = (Array.isArray(set) ? set[0] : set)?.match(new RegExp(`^${COOKIE}=([^;]*)`))?.[1];
    return { status: res.statusCode, body: res.body ? res.json() : undefined, cookie, setCookie: set as string | undefined };
  }

  async function signIn(name: string, pin: string) {
    return call('POST', '/api/v1/sign-in', { body: { staffId: ids[name], pin } });
  }

  beforeAll(async () => {
    db = await freshTestDb(url!);
    app = buildApp({ db, now: () => clock });
  });

  afterAll(async () => {
    await app?.close();
    await db?.destroy();
  });

  let owner = '';
  let asha = '';

  it('a new shop PC asks for the owner, and only the shop PC itself may set one up', async () => {
    expect((await call('GET', '/api/v1/sign-in', { from: SHOP_PC })).body).toEqual({ needsSetup: true, canSetUpHere: true, staff: [] });
    expect((await call('GET', '/api/v1/sign-in')).body).toMatchObject({ needsSetup: true, canSetUpHere: false });
    const fromIpad = await call('POST', '/api/v1/setup', { body: { name: 'Owner', pin: '1111' } });
    expect(fromIpad.status).toBe(403);
  });

  it('a PIN reset before anyone is set up changes nothing', async () => {
    expect(await resetOwnerPin(db, '1234', clock)).toBeUndefined();
    expect(await db.selectFrom('staff').select('id').execute()).toEqual([]);
  });

  it('the first person becomes the owner and is signed in', async () => {
    const res = await call('POST', '/api/v1/setup', { from: SHOP_PC, body: { name: ' Owner ', pin: '1111' } });
    expect(res.status).toBe(201);
    expect(res.body.staff).toMatchObject({ name: 'Owner', role: 'owner' });
    expect(res.setCookie).toMatch(/HttpOnly; SameSite=Strict/);
    owner = res.cookie!;
    ids.Owner = res.body.staff.id;
    expect((await call('GET', '/api/v1/me', { cookie: owner })).body.staff).toMatchObject({ name: 'Owner', role: 'owner' });
  });

  it('setting up twice is refused', async () => {
    expect((await call('POST', '/api/v1/setup', { from: SHOP_PC, body: { name: 'Someone', pin: '9999' } })).status).toBe(409);
  });

  it('keeps only a scrambled copy of the session token', async () => {
    const rows = await db.selectFrom('sessions').select('token_hash').execute();
    expect(rows.map((r) => r.token_hash)).toEqual([hashToken(owner)]);
  });

  it('the owner adds staff; names must differ', async () => {
    for (const [name, pin] of [['Asha', '2222'], ['Kiran', '3333']] as const) {
      const res = await call('POST', '/api/v1/staff', { cookie: owner, body: { name, pin } });
      expect(res.status).toBe(201);
      expect(res.body.staff).toMatchObject({ name, role: 'staff' });
      ids[name] = res.body.staff.id;
    }
    const twice = await call('POST', '/api/v1/staff', { cookie: owner, body: { name: 'asha', pin: '4444' } });
    expect(twice.status).toBe(409);
    expect(twice.body.error).toBe('name_taken');
    expect((await call('POST', '/api/v1/staff', { cookie: owner, body: { name: 'Ravi', pin: '12' } })).body).toMatchObject({ error: 'invalid', message: 'The PIN is 4 digits' });
  });

  it('lists the names to tap, owner first', async () => {
    const res = await call('GET', '/api/v1/sign-in');
    expect(res.body.needsSetup).toBe(false);
    expect(res.body.staff.map((s: { name: string }) => s.name)).toEqual(['Owner', 'Asha', 'Kiran']);
  });

  it('signs in with name and PIN, and the device stays signed in', async () => {
    const res = await signIn('Asha', '2222');
    expect(res.status).toBe(200);
    expect(res.setCookie).toMatch(/Max-Age=34560000/);
    asha = res.cookie!;
    const me = await call('GET', '/api/v1/me', { cookie: asha });
    expect(me.body.staff).toEqual({ id: ids.Asha, name: 'Asha', role: 'staff' });
    expect(me.cookie).toBe(asha); // the same token, sent again with a fresh expiry
  });

  it('nobody signed in: 401; staff: 403 on owner-only actions (AUTH-3)', async () => {
    expect((await call('GET', '/api/v1/me')).status).toBe(401);
    expect((await call('GET', '/api/v1/staff')).status).toBe(401);
    expect((await call('GET', '/api/v1/staff', { cookie: asha })).status).toBe(403);
    expect((await call('POST', '/api/v1/staff', { cookie: asha, body: { name: 'Ravi', pin: '5555' } })).status).toBe(403);
    expect((await call('PUT', `/api/v1/staff/${ids.Asha}/pin`, { cookie: asha, body: { pin: '0000' } })).status).toBe(403);
    expect((await call('DELETE', `/api/v1/staff/${ids.Kiran}`, { cookie: asha })).status).toBe(403);
    expect((await call('GET', '/api/v1/staff', { cookie: 'made-up-token' })).status).toBe(401);
  });

  it(`locks a name after ${PIN_TRIES} wrong PINs, then lets it try again later`, async () => {
    for (let i = 1; i < PIN_TRIES; i++) {
      const res = await signIn('Kiran', '0000');
      expect(res.status).toBe(401);
      expect(res.body).toMatchObject({ error: 'wrong_pin', triesLeft: PIN_TRIES - i });
    }
    const last = await signIn('Kiran', '0000');
    expect(last.status).toBe(423);
    expect(last.body.until).toBe('2026-12-12T04:35:00.000Z');
    expect((await signIn('Kiran', '3333')).status).toBe(423); // even the right PIN waits
    expect((await call('GET', '/api/v1/sign-in')).body.staff.find((s: { name: string }) => s.name === 'Kiran').lockedUntil).toBe('2026-12-12T04:35:00.000Z');

    clock = new Date('2026-12-12T04:35:01Z');
    expect((await signIn('Kiran', '3333')).status).toBe(200);
    const row = await db.selectFrom('staff').select(['failed_pins', 'locked_until']).where('id', '=', ids.Kiran!).executeTakeFirstOrThrow();
    expect(row).toEqual({ failed_pins: 0, locked_until: null });
  });

  it('a new PIN from the owner unlocks someone at once', async () => {
    for (let i = 0; i < PIN_TRIES; i++) await signIn('Kiran', '0000');
    expect((await call('GET', '/api/v1/staff', { cookie: owner })).body.staff.find((s: { name: string }) => s.name === 'Kiran')).toMatchObject({ locked: true });
    expect((await call('PUT', `/api/v1/staff/${ids.Kiran}/pin`, { cookie: owner, body: { pin: '3434' } })).status).toBe(204);
    expect((await signIn('Kiran', '3333')).status).toBe(401);
    expect((await signIn('Kiran', '3434')).status).toBe(200);
  });

  it('switching staff on a device signs the previous person out of it', async () => {
    const res = await call('POST', '/api/v1/sign-in', { cookie: asha, body: { staffId: ids.Kiran, pin: '3434' } });
    expect(res.status).toBe(200);
    expect((await call('GET', '/api/v1/me', { cookie: asha })).status).toBe(401);
    expect((await call('GET', '/api/v1/me', { cookie: res.cookie })).body.staff.name).toBe('Kiran');
  });

  it('signing out ends the session', async () => {
    const { cookie } = await signIn('Asha', '2222');
    const out = await call('POST', '/api/v1/sign-out', { cookie });
    expect(out.status).toBe(204);
    expect(out.setCookie).toMatch(/Max-Age=0/);
    expect((await call('GET', '/api/v1/me', { cookie })).status).toBe(401);
  });

  it('removing staff signs them out everywhere and takes them off the list; the owner stays', async () => {
    const { cookie: kiran } = await signIn('Kiran', '3434');
    expect((await call('DELETE', `/api/v1/staff/${ids.Kiran}`, { cookie: owner })).status).toBe(204);
    expect((await call('GET', '/api/v1/me', { cookie: kiran })).status).toBe(401);
    expect((await signIn('Kiran', '3434')).status).toBe(404);
    expect((await call('GET', '/api/v1/sign-in')).body.staff.map((s: { name: string }) => s.name)).toEqual(['Owner', 'Asha']);
    expect((await call('DELETE', `/api/v1/staff/${ids.Owner}`, { cookie: owner })).status).toBe(409);
    // A new Kiran can be added later: only active names must differ.
    expect((await call('POST', '/api/v1/staff', { cookie: owner, body: { name: 'Kiran', pin: '3333' } })).status).toBe(201);
  });

  it('a forgotten owner PIN: the reset unlocks the owner and signs them out everywhere, nobody else (AUTH-4)', async () => {
    const { cookie: ownerHere } = await signIn('Owner', '1111');
    const { cookie: ashaHere } = await signIn('Asha', '2222');
    for (let i = 0; i < PIN_TRIES; i++) await signIn('Owner', '0000');
    expect((await signIn('Owner', '1111')).status).toBe(423);

    expect(await resetOwnerPin(db, '4321', clock)).toBe('Owner');
    for (const cookie of [owner, ownerHere]) expect((await call('GET', '/api/v1/me', { cookie })).status).toBe(401);
    expect((await call('GET', '/api/v1/me', { cookie: ashaHere })).body.staff.name).toBe('Asha');
    expect((await signIn('Owner', '1111')).status).toBe(401);
    const back = await signIn('Owner', '4321');
    expect(back.status).toBe(200);
    owner = back.cookie!;
  });

  it('refuses a save sent from another website', async () => {
    const res = await call('POST', '/api/v1/staff', { cookie: owner, body: { name: 'Ravi', pin: '5555' }, headers: { 'sec-fetch-site': 'cross-site' } });
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('cross_site');
  });
});
