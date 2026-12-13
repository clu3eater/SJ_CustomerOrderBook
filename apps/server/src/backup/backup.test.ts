import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { FastifyInstance } from 'fastify';
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app';
import { COOKIE } from '../auth/sessions';
import type { Database } from '../db/schema';
import { freshTestDb, testDatabaseUrl } from '../db/test-db';
import { backupPaths, removeFolder, restic, spareDatabaseUrl, type BackupSettings } from './backup';
import { Backups } from './backups';

const url = testDatabaseUrl();
const DATA = resolve(import.meta.dirname, '../../../../data');
const RESTIC = join(DATA, 'tools', 'restic', 'restic.exe');
const PG_BIN = join(DATA, 'pg18', 'pgsql', 'bin');
// Needs the laptop's tools: npm run tools, npm run db:setup.
const tools = existsSync(RESTIC) && existsSync(join(PG_BIN, 'pg_dump.exe'));

describe('the spare database for the restore test', () => {
  it('is the shop database with _restore_check on its name', () => {
    expect(spareDatabaseUrl('postgres://jcoms:p%40ss@127.0.0.1:5433/jcoms')).toBe('postgres://jcoms:p%40ss@127.0.0.1:5433/jcoms_restore_check');
  });
});

describe.skipIf(!url || !tools)('backups on the shop PC (BAK-1…4)', { timeout: 120_000 }, () => {
  let db: Kysely<Database>;
  let app: FastifyInstance;
  let dir = '';
  let settings: BackupSettings;
  let backups: Backups;
  let owner = '';
  let asha = '';
  let clock = new Date('2026-12-13T04:30:00Z');
  const errors: string[] = [];
  const log = { info: () => {}, error: (o: object | string) => void errors.push(String((o as { err?: Error }).err?.message ?? o)) };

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
  const newOrder = (advance: number) =>
    call('POST', '/api/v1/orders', asha, {
      customerId: null, mobile: '9820012345', name: 'Priya Shah', deliveryDate: '2026-12-20',
      items: [{ category: 'Ring', metal: 'g22', weightMg: 4_250, size: '', notes: '' }],
      urgent: false, karigarId: null, notes: '', estimate: 3_200_000, advance, advanceMethod: advance ? 'cash' : null, advanceReference: '',
    });

  beforeAll(async () => {
    db = await freshTestDb(url!);
    dir = mkdtempSync(join(tmpdir(), 'jcoms-backup-test-'));
    const tlsDir = join(dir, 'tls-source');
    settings = { dir: join(dir, 'backups'), restic: RESTIC, pgBin: PG_BIN, databaseUrl: url!, tlsDir };
    backups = new Backups(db, settings, { version: 'test', log, now: () => clock });
    app = buildApp({ db, now: () => clock, backups });
    const cookieOf = (res: { headers: Record<string, unknown> }) => String(res.headers['set-cookie']).match(new RegExp(`${COOKIE}=([^;]*)`))![1]!;
    owner = cookieOf(await app.inject({ method: 'POST', url: '/api/v1/setup', remoteAddress: '127.0.0.1', payload: { name: 'Owner', pin: '1111' } }));
    const added = await call('POST', '/api/v1/staff', owner, { name: 'Asha', pin: '2222' });
    asha = cookieOf(await app.inject({ method: 'POST', url: '/api/v1/sign-in', remoteAddress: '127.0.0.1', payload: { staffId: added.body.staff.id, pin: '2222' } }));
    expect((await newOrder(1_000_000)).status).toBe(201);
    // Stand-ins for the shop certificates, which go into every copy.
    mkdirSync(tlsDir, { recursive: true });
    writeFileSync(join(tlsDir, 'ca.crt'), 'test certificate');
  });
  afterAll(async () => {
    await app?.close();
    await db?.destroy();
    if (dir) removeFolder(dir);
  });

  it('warns while backups are not set up, and a backup then fails with what to do', async () => {
    expect((await backups.status()).warning).toEqual({ kind: 'not_set_up' });
    expect(await backups.backup('hourly')).toBe(false);
    const run = await db.selectFrom('backup_runs').selectAll().executeTakeFirstOrThrow();
    expect(run).toMatchObject({ kind: 'backup', reason: 'hourly', ok: false });
    expect(run.message).toContain('npm run backup -- init');
  });

  it('makes an encrypted copy with the records counted, and the owner sees Backups OK', async () => {
    const { password, repo } = backupPaths(settings);
    mkdirSync(settings.dir, { recursive: true });
    writeFileSync(password, 'TEST1-TEST2-TEST3-TEST4-TEST5\n');
    await restic(settings, ['init']);
    expect(readdirSync(repo)).toContain('config');

    clock = new Date('2026-12-13T05:00:00Z');
    expect(await backups.backup('start')).toBe(true);
    const run = await db.selectFrom('backup_runs').selectAll().where('ok', '=', true).executeTakeFirstOrThrow();
    expect(run.snapshot).toMatch(/^[0-9a-f]{64}$/);
    expect(run.details).toMatchObject({ census: { orders: 1, payments: 1, staff: 2, paymentsTotal: '10000.00' } });

    const status = await call('GET', '/api/v1/backups', owner);
    expect(status.body).toMatchObject({ setUp: true, lastCopy: '2026-12-13T05:00:00.000Z', busy: false, warning: null });
    expect((await call('GET', '/api/v1/backups', asha)).status).toBe(403);
  });

  it('passes the restore test: the latest copy comes back into the spare database with the same records', async () => {
    expect((await newOrder(500_000)).status).toBe(201);
    clock = new Date('2026-12-13T06:00:00Z');
    expect(await backups.backup('hourly')).toBe(true);
    expect(await backups.checkRestore('weekly')).toBe(true);
    const check = await db.selectFrom('backup_runs').selectAll().where('kind', '=', 'restore_check').executeTakeFirstOrThrow();
    expect(check).toMatchObject({ ok: true, details: { census: { orders: 2, payments: 2, paymentsTotal: '15000.00' } } });
    // The restored files, with the certificate key among them, are not left behind.
    expect(existsSync(backupPaths(settings).restoreCheck)).toBe(false);
  });

  it('runs the hourly backup and the restore test only when a week has passed', async () => {
    clock = new Date('2026-12-13T07:00:00Z');
    await backups.hourly();
    clock = new Date('2026-12-20T08:00:00Z');
    await backups.hourly();
    const runs = await db.selectFrom('backup_runs').select(['kind', 'reason', 'ok']).orderBy('id').execute();
    expect(runs.slice(-3)).toEqual([
      { kind: 'backup', reason: 'hourly', ok: true },
      { kind: 'backup', reason: 'hourly', ok: true },
      { kind: 'restore_check', reason: 'weekly', ok: true },
    ]);
  });

  it('warns the owner when the last copy is over 2 hours old', async () => {
    clock = new Date('2026-12-20T10:30:00Z');
    expect((await backups.status()).warning).toEqual({ kind: 'old', since: '2026-12-20T08:00:00.000Z' });
  });

  it('warns the owner when a backup fails, until one works again', async () => {
    const broken = new Backups(db, { ...settings, pgBin: join(dir, 'missing') }, { version: 'test', log, now: () => clock });
    expect(await broken.backup('hourly')).toBe(false);
    const status = await broken.status();
    expect(status.warning).toMatchObject({ kind: 'failed' });
    expect(status.warning?.kind === 'failed' && status.warning.message).toContain('pg_dump failed');
    expect(await backups.backup('owner')).toBe(true);
    expect((await backups.status()).warning).toBeNull();
  });

  it('lets the owner make a copy now', async () => {
    const res = await call('POST', '/api/v1/backups', owner);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, status: { warning: null } });
    expect((await call('POST', '/api/v1/backups', asha)).status).toBe(403);
  });
});
