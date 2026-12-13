// M0 laptop checks: run the app the way the shop PC will, and check what can go wrong there.
// Re-run them on the Windows 10 Home test machine in M5 before installing at the shop.
//
//   npm run checks              everything below
//   npm run checks -- edge      Edge: the shop certificate, "Install app", live updates through a forced stop and restart
//   npm run checks -- database  PostgreSQL: power cut in the middle of saving, then backup → restore
//   npm run checks -- trust     trust the shop certificate on this PC (Windows asks you to confirm)
//   npm run checks -- untrust   remove it again
//
// Needs `npm run build` for edge and `npm run db:start` for database. Uses its own port and its
// own throwaway databases, so the development data is never touched. Leaves nothing behind.
import { spawn, spawnSync } from 'node:child_process';
import { createHash, X509Certificate } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:https';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const ROOT = resolve(import.meta.dirname, '..');
const DATA = join(ROOT, 'data');
const TLS = join(DATA, 'tls');
const CHECKS = join(DATA, 'checks');
const BIN = join(DATA, 'pg18', 'pgsql', 'bin');
const CLUSTER = join(DATA, 'pgdata');
const PG = { host: '127.0.0.1', port: '5433' };
const PORT = 4444; // not npm run shop's 4443, so both can run
const BASE = `https://localhost:${PORT}`;

let failures = 0;
const pass = (msg) => console.log(`  ✓ ${msg}`);
const fail = (msg) => {
  failures++;
  console.log(`  ✗ ${msg}`);
};
const note = (msg) => console.log(`    ${msg}`);
const check = (ok, good, bad = good) => (ok ? pass(good) : fail(bad));

async function waitFor(what, fn, timeoutMs, everyMs = 200) {
  const start = Date.now();
  for (;;) {
    const value = await fn().catch(() => undefined);
    if (value) return { value, ms: Date.now() - start };
    if (Date.now() - start > timeoutMs) return { value: undefined, ms: Date.now() - start, what };
    await delay(everyMs);
  }
}

// ---------------------------------------------------------------- the server

function startServer() {
  // Process settings win over laptop-shop.env, so only the port changes.
  const child = spawn('npm run shop -w @jcoms/server', {
    cwd: ROOT,
    shell: true,
    env: { ...process.env, JCOMS_PORT: String(PORT) },
    stdio: 'ignore',
    windowsHide: true,
  });
  return child;
}

/** A forced stop, as when the PC loses power: no chance to close anything. */
function killTree(child) {
  if (child?.pid) spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
}

function getJson(path) {
  const ca = readFileSync(join(TLS, 'ca.crt'));
  return new Promise((resolve, reject) => {
    request({ host: '127.0.0.1', port: PORT, path, ca, servername: 'localhost', timeout: 2000 }, (res) => {
      let text = '';
      res.on('data', (c) => (text += c));
      res.on('end', () => (res.statusCode === 200 ? resolve(JSON.parse(text)) : reject(new Error(String(res.statusCode)))));
    })
      .on('error', reject)
      .on('timeout', function () {
        this.destroy(new Error('timeout'));
      })
      .end();
  });
}

const serverUp = () => waitFor('the server', () => getJson('/api/v1/health'), 30_000);

// ---------------------------------------------------------------- Edge, driven through its DevTools protocol

const EDGE = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles]
  .filter(Boolean)
  .map((p) => join(p, 'Microsoft', 'Edge', 'Application', 'msedge.exe'))
  .find(existsSync);

async function launchEdge(extraArgs = []) {
  for (const old of readdirSync(tmpdir()).filter((name) => name.startsWith('jcoms-edge-'))) {
    stopEdgeUsing(join(tmpdir(), old)); // a headless Edge left by an earlier run that crashed
    try {
      rmSync(join(tmpdir(), old), { recursive: true, force: true });
    } catch {
      // still locked: try again next run
    }
  }
  const profile = mkdtempSync(join(tmpdir(), 'jcoms-edge-'));
  const child = spawn(
    EDGE,
    ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', ...extraArgs, 'about:blank'],
    { stdio: 'ignore', windowsHide: true },
  );
  const portFile = join(profile, 'DevToolsActivePort');
  const ready = await waitFor('Edge', async () => existsSync(portFile) && readFileSync(portFile, 'utf8').split('\n')[0], 20_000, 100);
  if (!ready.value) throw new Error('Edge did not start');
  const pages = await (await fetch(`http://127.0.0.1:${ready.value}/json/list`)).json();
  const browserUrl = (await (await fetch(`http://127.0.0.1:${ready.value}/json/version`)).json()).webSocketDebuggerUrl;
  const cdp = await connectCdp(pages.find((p) => p.type === 'page').webSocketDebuggerUrl);
  return {
    cdp,
    async close() {
      cdp.close();
      // msedge.exe hands itself off to another process at start, so killing the one we spawned
      // can miss the real browser. Ask Edge to close, then stop anything still using this profile.
      try {
        const browser = await connectCdp(browserUrl);
        await Promise.race([browser.send('Browser.close').catch(() => {}), delay(3_000)]);
        browser.close();
      } catch {
        // already gone
      }
      killTree(child);
      stopEdgeUsing(profile);
      await delay(500);
      // Edge's helper processes can hold files in the profile for a few seconds after it is killed.
      // Tidying up is not one of the checks, so a profile that stays locked is left for next time.
      try {
        rmSync(profile, { recursive: true, force: true, maxRetries: 20, retryDelay: 500 });
      } catch {
        console.log(`  (left Edge's temporary profile behind; it is removed on the next run: ${profile})`);
      }
    },
  };
}

/** Stops every Edge process started with this temporary profile (only the checks' own headless Edge). */
function stopEdgeUsing(profile) {
  const script =
    "Get-CimInstance Win32_Process -Filter \"Name='msedge.exe'\" | " +
    "Where-Object { $_.CommandLine -and $_.CommandLine.Contains($env:JCOMS_EDGE_PROFILE) } | " +
    'ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }';
  spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], {
    stdio: 'ignore',
    windowsHide: true,
    env: { ...process.env, JCOMS_EDGE_PROFILE: profile },
  });
}

function connectCdp(url) {
  const ws = new WebSocket(url);
  let nextId = 1;
  const pending = new Map();
  const listeners = new Set();
  ws.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
    } else for (const l of listeners) l(msg);
  };
  const api = {
    send: (method, params = {}) =>
      new Promise((resolve, reject) => {
        const id = nextId++;
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      }),
    once: (method, timeoutMs = 15_000) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          listeners.delete(l);
          reject(new Error(`no ${method}`));
        }, timeoutMs);
        const l = (msg) => {
          if (msg.method === method) {
            listeners.delete(l);
            clearTimeout(timer);
            resolve(msg.params);
          }
        };
        listeners.add(l);
      }),
    on: (fn) => listeners.add(fn),
    close: () => ws.close(),
  };
  return new Promise((resolve, reject) => {
    ws.onopen = () => resolve(api);
    ws.onerror = () => reject(new Error('DevTools connection failed'));
  });
}

async function open(edge, url) {
  const { cdp } = edge;
  let security;
  cdp.on((msg) => {
    if (msg.method === 'Security.visibleSecurityStateChanged') security = msg.params.visibleSecurityState.securityState;
  });
  await cdp.send('Security.enable');
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  const loaded = cdp.once('Page.loadEventFired');
  const nav = await cdp.send('Page.navigate', { url });
  if (nav.errorText) {
    loaded.catch(() => {}); // nothing loads after a failed navigation; nobody waits for it
    return { error: nav.errorText };
  }
  await loaded;
  return { security: () => security };
}

const pageState = async (cdp) =>
  (
    await cdp.send('Runtime.evaluate', {
      returnByValue: true,
      expression: `({ status: document.querySelector('header [role=status]')?.textContent ?? '',
                      banner: document.body.innerText.includes("Can't reach the shop PC") })`,
    })
  ).result.value;

async function edgeChecks() {
  console.log('\nEdge: the shop certificate, "Install app" and live updates');
  if (!EDGE) return fail('Microsoft Edge not found');
  if (!existsSync(join(ROOT, 'apps', 'web', 'dist', 'index.html'))) return fail('No built screens: run `npm run build` first');
  // Since M1 the server opens the database when it starts (signing in).
  if (existsSync(join(ROOT, 'data', 'dev.env')) && !pgRunning()) return fail('PostgreSQL is not running: run `npm run db:start`');

  if (await getJson('/api/v1/health').catch(() => undefined)) {
    return fail(`Port ${PORT} is already in use (a server left running?). Stop it and run the checks again.`);
  }
  let server = startServer();
  let edge;
  try {
    const up = await serverUp();
    if (!up.value) return fail('The server did not start on port ' + PORT);
    pass(`Server up over HTTPS in ${(up.ms / 1000).toFixed(1)} s`);

    // 1. Does this PC trust the shop certificate, as a set-up shop PC will?
    edge = await launchEdge();
    let page = await open(edge, `${BASE}/`);
    if (page.error && !/CERT/.test(page.error)) return fail(`Edge could not open the app: ${page.error}`);
    if (page.error) {
      fail(`Edge doesn't trust the shop certificate on this PC yet (${page.error})`);
      note('Run `npm run checks -- trust` once (Windows asks you to confirm), then run the checks again.');
      note('Carrying on with Edge told to accept this one certificate, to check the rest.');
      await edge.close();
      const spki = createHash('sha256')
        .update(new X509Certificate(readFileSync(join(TLS, 'server.crt'))).publicKey.export({ type: 'spki', format: 'der' }))
        .digest('base64');
      edge = await launchEdge([`--ignore-certificate-errors-spki-list=${spki}`]);
      page = await open(edge, `${BASE}/`);
      if (page.error) return fail(`Edge could not open the app: ${page.error}`);
    } else {
      await delay(500);
      check(page.security() === 'secure', 'Edge trusts the shop certificate (padlock, no warning)', `Edge's security state is "${page.security()}"`);
    }

    // 2. Can it be installed from Edge?
    const { cdp } = edge;
    let lastErrors = [];
    const installable = await waitFor('installable', async () => {
      lastErrors = (await cdp.send('Page.getInstallabilityErrors')).installabilityErrors;
      return lastErrors.length === 0;
    }, 10_000, 500);
    check(installable.value, 'Edge can install it as an app (manifest, icons, HTTPS)', `Edge can't install it: ${JSON.stringify(lastErrors)}`);
    const manifest = await cdp.send('Page.getAppManifest');
    check(manifest.url?.endsWith('/manifest.webmanifest') && manifest.errors.length === 0, 'The manifest loads without errors', `Manifest problems: ${JSON.stringify(manifest.errors)}`);

    // 3. Live updates: connected, then a forced stop, then a restart.
    const connected = await waitFor('Connected', async () => (await pageState(cdp)).status === 'Connected', 15_000);
    check(connected.value, `The screen shows "Connected" (${(connected.ms / 1000).toFixed(1)} s)`, 'The screen never showed "Connected"');

    killTree(server);
    server = undefined;
    const offline = await waitFor('banner', async () => (await pageState(cdp)).banner, 20_000);
    check(offline.value, `Forced stop of the server: "Can't reach the shop PC" shows after ${(offline.ms / 1000).toFixed(1)} s`, 'Forced stop: the banner never showed');

    server = startServer();
    const back = await serverUp();
    const recovered = await waitFor('reconnect', async () => {
      const s = await pageState(cdp);
      return s.status === 'Connected' && !s.banner;
    }, 20_000);
    check(
      back.value && recovered.value,
      `Restart: the server is back in ${(back.ms / 1000).toFixed(1)} s and the screen reconnects ${(recovered.ms / 1000).toFixed(1)} s after that, without a reload`,
      'Restart: the screen did not reconnect by itself',
    );
  } finally {
    killTree(server);
    await edge?.close();
  }
}

// ---------------------------------------------------------------- PostgreSQL

function readEnv() {
  const file = join(DATA, 'dev.env');
  if (!existsSync(file)) return {};
  return Object.fromEntries(
    readFileSync(file, 'utf8')
      .split(/\r?\n/)
      .filter((l) => /^[A-Z_]+=/.test(l))
      .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
  );
}

const exe = (name) => join(BIN, `${name}.exe`);

function psql(env, db, sql, { asAdmin = false } = {}) {
  const r = spawnSync(exe('psql'), ['-h', PG.host, '-p', PG.port, '-U', asAdmin ? 'postgres' : 'jcoms', '-d', db, '-v', 'ON_ERROR_STOP=1', '-qAtX', '-c', sql], {
    env: { ...process.env, PGPASSWORD: asAdmin ? env.JCOMS_DEV_SUPERUSER_PASSWORD : env.JCOMS_DEV_APP_PASSWORD },
    encoding: 'utf8',
    windowsHide: true,
  });
  return { ok: r.status === 0, out: (r.stdout ?? '').trim(), err: (r.stderr ?? '').trim() };
}

function psqlOrThrow(env, db, sql, opts) {
  const r = psql(env, db, sql, opts);
  if (!r.ok) throw new Error(`psql: ${r.err}`);
  return r.out;
}

// Asks the port, not pg_ctl: pg_ctl can't see a server run by the Windows service's account (Network Service).
const pgRunning = () => spawnSync(exe('pg_isready'), ['-h', PG.host, '-p', PG.port, '-q'], { stdio: 'ignore' }).status === 0;

function freshDb(env, name) {
  psqlOrThrow(env, 'postgres', `DROP DATABASE IF EXISTS ${name} WITH (FORCE)`, { asAdmin: true });
  psqlOrThrow(env, 'postgres', `CREATE DATABASE ${name} OWNER jcoms`, { asAdmin: true });
}

function migrate(env, name) {
  const url = `postgres://jcoms:${env.JCOMS_DEV_APP_PASSWORD}@${PG.host}:${PG.port}/${name}`;
  const r = spawnSync('npm run migrate -w @jcoms/server', { cwd: ROOT, shell: true, env: { ...process.env, JCOMS_DATABASE_URL: url }, encoding: 'utf8', windowsHide: true });
  if (r.status !== 0) throw new Error(`migrate failed: ${r.stdout}${r.stderr}`);
}

/** Every table's row count and a fingerprint of its contents. */
function fingerprint(env, db) {
  const tables = psqlOrThrow(env, db, `SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY 1`).split('\n').filter(Boolean);
  return Object.fromEntries(
    tables.map((t) => [t, psqlOrThrow(env, db, `SELECT count(*) || ' rows, ' || coalesce(md5(string_agg(t::text, '|' ORDER BY t::text)), '-') FROM ${t} t`)]),
  );
}

async function databaseChecks() {
  console.log('\nPostgreSQL: power cut while saving, then backup → restore');
  const env = readEnv();
  if (!env.JCOMS_DEV_SUPERUSER_PASSWORD) return fail('No development database: run `npm run db:setup`');
  if (!pgRunning()) return fail('PostgreSQL is not running: run `npm run db:start`');
  if (spawnSync('sc', ['query', 'jcoms-postgresql'], { stdio: 'ignore' }).status === 0) {
    return fail('PostgreSQL is a Windows service now; this check cuts its power. Run it after npm run service -- uninstall.');
  }
  const DB = 'jcoms_m0_check';
  const RESTORED = 'jcoms_m0_restored';
  mkdirSync(CHECKS, { recursive: true });

  try {
    // Settings that decide whether "saved" survives a power cut.
    const settings = Object.fromEntries(
      ['fsync', 'synchronous_commit', 'full_page_writes', 'wal_sync_method'].map((s) => [s, psqlOrThrow(env, 'postgres', `SHOW ${s}`, { asAdmin: true })]),
    );
    check(settings.fsync === 'on' && settings.synchronous_commit === 'on' && settings.full_page_writes === 'on',
      `Crash-safe settings: fsync on, synchronous_commit on, full_page_writes on (wal_sync_method ${settings.wal_sync_method})`,
      `Unsafe settings: ${JSON.stringify(settings)}`);

    freshDb(env, DB);
    migrate(env, DB);
    psqlOrThrow(env, DB, `
      INSERT INTO staff (name, role, pin_hash) VALUES ('Check', 'owner', 'x');
      INSERT INTO customers (name, mobile, created_by) VALUES ('Check customer', '9876543210', 1);
      INSERT INTO orders (customer_id, booked_on, delivery_date, estimate, created_by) VALUES (1, current_date, current_date + 7, 50000, 1);`);

    // Saves as the app will make them: a payment and its history line in one transaction.
    // psql prints "saved n" only after COMMIT has returned, i.e. after PostgreSQL said it is on disk.
    const N = 50_000;
    const lines = [];
    for (let n = 1; n <= N; n++) {
      lines.push(
        'BEGIN;',
        `INSERT INTO payments (order_id, amount, method, received_on, created_by) VALUES (1, 1.00, 'cash', current_date, 1);`,
        `INSERT INTO order_history (order_id, kind, details, staff_id) VALUES (1, 'payment', jsonb_build_object('payment_id', currval(pg_get_serial_sequence('payments', 'id')), 'n', ${n}), 1);`,
        'COMMIT;',
        `\\echo saved ${n}`,
      );
    }
    const writerSql = join(CHECKS, 'writer.sql');
    writeFileSync(writerSql, lines.join('\n'));
    const pgEnv = { ...process.env, PGPASSWORD: env.JCOMS_DEV_APP_PASSWORD };
    const args = ['-h', PG.host, '-p', PG.port, '-U', 'jcoms', '-d', DB, '-qX'];
    let saved = 0;
    const writer = spawn(exe('psql'), [...args, '-f', writerSql], { env: pgEnv, windowsHide: true });
    writer.stdout.on('data', (d) => {
      for (const m of String(d).matchAll(/saved (\d+)/g)) saved = Math.max(saved, Number(m[1]));
    });
    writer.stderr.resume();
    // One save that is guaranteed to be half-done when the power goes.
    const halfDone = spawn(exe('psql'), [...args, '-c', `BEGIN; INSERT INTO payments (order_id, amount, method, reference, received_on, created_by) VALUES (1, 999.00, 'cash', 'half-done', current_date, 1); SELECT pg_sleep(60); COMMIT;`], { env: pgEnv, stdio: 'ignore', windowsHide: true });
    const writerDone = new Promise((r) => writer.on('exit', r));
    const halfDoneDone = new Promise((r) => halfDone.on('exit', r));

    await waitFor('saves', async () => saved >= 500, 30_000, 50);
    // Power cut: stop PostgreSQL without letting it write anything more.
    spawnSync(exe('pg_ctl'), ['stop', '-D', CLUSTER, '-m', 'immediate'], { stdio: 'ignore' });
    await Promise.all([writerDone, halfDoneDone]);
    note(`Stopped PostgreSQL by force after ${saved} confirmed saves, in the middle of more`);

    const start = spawnSync(process.execPath, [join(ROOT, 'scripts', 'db.mjs'), 'start'], { encoding: 'utf8' });
    check(start.status === 0, 'PostgreSQL starts again and recovers by itself', `PostgreSQL did not start again: ${start.stdout}${start.stderr}`);
    if (start.status !== 0) return;

    const [payments, history, linked, lastN, halfDoneRows] = [
      `SELECT count(*) FROM payments WHERE reference = ''`,
      `SELECT count(*) FROM order_history WHERE kind = 'payment'`,
      `SELECT count(*) FROM order_history h JOIN payments p ON p.id = (h.details->>'payment_id')::int WHERE h.kind = 'payment'`,
      `SELECT coalesce(max((details->>'n')::int), 0) FROM order_history WHERE kind = 'payment'`,
      `SELECT count(*) FROM payments WHERE reference = 'half-done'`,
    ].map((q) => Number(psqlOrThrow(env, DB, q)));
    check(lastN >= saved, `Every confirmed save is there (${saved} confirmed, ${lastN} found)`, `Lost saves: ${saved} were confirmed but only ${lastN} found`);
    check(payments === history && history === linked && lastN === history, `No half-saved changes: ${payments} payments, each with its history line`, `Half-saved data: ${payments} payments, ${history} history lines, ${linked} linked, last ${lastN}`);
    check(halfDoneRows === 0, 'The save that was half-done when the power went is gone, as if never started', 'A half-done save survived the power cut');

    // Backup → restore onto a fresh database, as a restore onto another PC would.
    const dump = join(CHECKS, 'check.dump');
    const d = spawnSync(exe('pg_dump'), ['-h', PG.host, '-p', PG.port, '-U', 'jcoms', '-d', DB, '-Fc', '-f', dump], { env: pgEnv, encoding: 'utf8' });
    check(d.status === 0, `Backup made (${(readFileSize(dump) / 1024).toFixed(0)} KB)`, `pg_dump failed: ${d.stderr}`);
    freshDb(env, RESTORED);
    const r = spawnSync(exe('pg_restore'), ['-h', PG.host, '-p', PG.port, '-U', 'jcoms', '-d', RESTORED, '--exit-on-error', dump], { env: pgEnv, encoding: 'utf8' });
    check(r.status === 0, 'Backup restored onto an empty database', `pg_restore failed: ${r.stderr}`);
    const before = fingerprint(env, DB);
    const after = fingerprint(env, RESTORED);
    const differs = Object.keys(before).filter((t) => before[t] !== after[t]);
    check(differs.length === 0, `Restored copy is identical, table by table (${Object.keys(before).length} tables)`, `Restored copy differs in: ${differs.join(', ')}`);

    const first = `(SELECT min(id) FROM payments)`; // id 1 may not exist: a save cut off by the power takes its number
    const update = psql(env, RESTORED, `UPDATE payments SET amount = 2 WHERE id = ${first}`);
    const remove = psql(env, RESTORED, `DELETE FROM order_history WHERE id = (SELECT min(id) FROM order_history)`);
    check(
      !update.ok && /never changed/.test(update.err) && !remove.ok && /never changed/.test(remove.err),
      'In the restored copy, payments and history still refuse to be changed or deleted',
      `Restored copy lets money records change: ${update.err || 'update allowed'}; ${remove.err || 'delete allowed'}`,
    );
    const nextId = Number(psqlOrThrow(env, RESTORED, `INSERT INTO payments (order_id, amount, method, received_on, created_by) VALUES (1, 5, 'upi', current_date, 1) RETURNING id`));
    const maxId = Number(psqlOrThrow(env, DB, `SELECT max(id) FROM payments`));
    const maxOrder = Number(psqlOrThrow(env, DB, `SELECT max(order_no) FROM orders`));
    const nextOrder = Number(psqlOrThrow(env, RESTORED, `INSERT INTO orders (customer_id, booked_on, delivery_date, created_by) VALUES (1, current_date, current_date, 1) RETURNING order_no`));
    // Payment ids may skip after a power cut (PostgreSQL sequences); order numbers never do (ORD-7).
    check(nextId > maxId && nextOrder === maxOrder + 1, `New payments carry on after the restored ones, and the next order is ${nextOrder}, straight after ${maxOrder}`, `Numbering wrong after restore: payment ${nextId} (max ${maxId}), order ${nextOrder} after ${maxOrder}`);
  } finally {
    if (pgRunning()) {
      for (const db of [DB, RESTORED]) psql(env, 'postgres', `DROP DATABASE IF EXISTS ${db} WITH (FORCE)`, { asAdmin: true });
    }
    rmSync(CHECKS, { recursive: true, force: true });
  }
}

function readFileSize(file) {
  return existsSync(file) ? readFileSync(file).length : 0;
}

// ---------------------------------------------------------------- trusting the shop certificate on this PC

function trust() {
  const ca = join(TLS, 'ca.crt');
  if (!existsSync(ca)) return fail('No shop certificate yet: run `npm run shop` once to make it');
  console.log('Windows will ask you to confirm installing the "JCOMS shop certificate". Check the thumbprint matches:');
  console.log(`  ${new X509Certificate(readFileSync(ca)).fingerprint.replace(/:/g, ' ')} (SHA-1, as Windows shows it)`);
  const r = spawnSync('certutil', ['-user', '-addstore', 'Root', ca], { stdio: 'inherit' });
  check(r.status === 0, 'Trusted on this PC, for this Windows user only. Restart Edge to pick it up.', 'Not trusted (cancelled or failed)');
}

function untrust() {
  const ca = join(TLS, 'ca.crt');
  if (!existsSync(ca)) return fail('No shop certificate in data/tls');
  const serial = new X509Certificate(readFileSync(ca)).serialNumber;
  const r = spawnSync('certutil', ['-user', '-delstore', 'Root', serial], { stdio: 'inherit' });
  check(r.status === 0, 'Removed from this PC', 'Not removed');
}

// ----------------------------------------------------------------

const what = process.argv[2] ?? 'all';
const runs = { edge: [edgeChecks], database: [databaseChecks], all: [edgeChecks, databaseChecks], trust: [trust], untrust: [untrust] };
if (!runs[what]) {
  console.error(`Usage: npm run checks -- [${Object.keys(runs).join('|')}]`);
  process.exit(2);
}
for (const run of runs[what]) {
  try {
    await run();
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error));
  }
}
console.log(failures ? `\n${failures} check(s) failed.` : '\nAll checks passed.');
process.exit(failures ? 1 : 0);
