// Development database on this laptop: a portable PostgreSQL 18 kept in data/ (git-ignored).
// Not used at the shop. The shop installer (M5) sets PostgreSQL up the same way, from the
// same official zip, so this doubles as a rehearsal.
//
//   npm run db:setup    unpack the zip, create the cluster, the jcoms role and databases
//   npm run db:start    start it (127.0.0.1:5433)
//   npm run db:stop     stop it
//   npm run db:status   is it running?
//   npm run db:psql     open psql on the jcoms database
//
// Uses only Node and Windows' own tar.exe (Windows 10 1803 and later).
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync, appendFileSync, rmSync, mkdirSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const DATA = join(ROOT, 'data');
const DOWNLOAD = join(DATA, 'download');
const PG_HOME = join(DATA, 'pg18');           // the unpacked zip: data/pg18/pgsql/bin/...
const BIN = join(PG_HOME, 'pgsql', 'bin');
const CLUSTER = join(DATA, 'pgdata');
const LOG = join(DATA, 'postgres.log');
const ENV_FILE = join(DATA, 'dev.env');
const PORT = 5433;                            // not 5432, so it never clashes with another PostgreSQL
const HOST = '127.0.0.1';
const ZIP_HINT = 'https://www.enterprisedb.com/download-postgresql-binaries (Windows x86-64, version 18)';

const exe = name => join(BIN, `${name}.exe`);
const fail = msg => { console.error(`\n✗ ${msg}`); process.exit(1); };
const ok = msg => console.log(`✓ ${msg}`);

function run(cmd, args, { env, quiet = false, stdio } = {}) {
  const r = spawnSync(cmd, args, { env: { ...process.env, ...env }, encoding: 'utf8', stdio: stdio ?? (quiet ? 'pipe' : 'inherit'), windowsHide: true });
  if (r.error) fail(`${cmd}: ${r.error.message}`);
  return r;
}

function readEnv() {
  if (!existsSync(ENV_FILE)) return {};
  return Object.fromEntries(readFileSync(ENV_FILE, 'utf8').split(/\r?\n/)
    .filter(l => /^[A-Z_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
}

// Asks the port, not pg_ctl: pg_ctl can't see a server run by the Windows service's account (Network Service).
const isRunning = () => existsSync(exe('pg_isready'))
  && run(exe('pg_isready'), ['-h', HOST, '-p', String(PORT), '-q'], { quiet: true }).status === 0;

function unpack() {
  if (existsSync(exe('postgres'))) return ok('PostgreSQL binaries already unpacked');
  const zips = existsSync(DOWNLOAD) ? readdirSync(DOWNLOAD).filter(f => /^postgresql-18\.[\d.]+-\d+-windows-x64-binaries\.zip$/.test(f)).sort() : [];
  if (!zips.length) fail(`No PostgreSQL 18 zip in data/download/. Download it from ${ZIP_HINT} and put it there.`);
  const zip = join(DOWNLOAD, zips.at(-1));
  const tar = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');
  if (!existsSync(tar)) fail('Windows tar.exe not found (needs Windows 10 1803 or later).');
  mkdirSync(PG_HOME, { recursive: true });
  console.log(`Unpacking ${zips.at(-1)} (leaving out pgAdmin, StackBuilder, docs and debug symbols)…`);
  const r = run(tar, ['-xf', zip, '-C', PG_HOME,
    '--exclude', 'pgsql/pgAdmin 4', '--exclude', 'pgsql/StackBuilder', '--exclude', 'pgsql/symbols', '--exclude', 'pgsql/doc']);
  if (r.status !== 0 || !existsSync(exe('postgres'))) fail('Unpacking failed.');
  ok('Unpacked');
}

function initCluster(env) {
  if (existsSync(join(CLUSTER, 'PG_VERSION'))) return ok('Database cluster already exists');
  const pwfile = join(DATA, '.initdb-pw');
  writeFileSync(pwfile, env.JCOMS_DEV_SUPERUSER_PASSWORD + '\n');
  try {
    // builtin C.UTF-8: same sorting on every PC, no dependence on Windows locales.
    const r = run(exe('initdb'), ['-D', CLUSTER, '-U', 'postgres', `--pwfile=${pwfile}`,
      '--auth=scram-sha-256', '--encoding=UTF8', '--locale-provider=builtin', '--builtin-locale=C.UTF-8'], { quiet: true });
    if (r.status !== 0) fail(`initdb failed:\n${r.stderr || r.stdout}`);
  } finally { rmSync(pwfile, { force: true }); }
  appendFileSync(join(CLUSTER, 'postgresql.conf'), [
    '', '# JCOMS development settings (scripts/db.mjs)',
    `listen_addresses = '${HOST}'`, `port = ${PORT}`,
    "timezone = 'Asia/Kolkata'", "log_timezone = 'Asia/Kolkata'", ''].join('\n'));
  ok(`Cluster created in data/pgdata (${HOST}:${PORT})`);
}

// While PostgreSQL is the jcoms-postgresql Windows service (npm run service -- install), Windows starts and stops it.
const SERVICE = 'jcoms-postgresql';
const isService = () => spawnSync('sc', ['query', SERVICE], { stdio: 'ignore', windowsHide: true }).status === 0;
const SERVICE_NOTE = `PostgreSQL is installed as the Windows service ${SERVICE}, so it is started and stopped with npm run service -- start / stop. To go back to db:start, run npm run service -- uninstall (administrator).`;

function start() {
  if (!existsSync(join(CLUSTER, 'PG_VERSION'))) fail('No database yet. Run: npm run db:setup');
  if (isRunning()) return ok(`Already running on ${HOST}:${PORT}`);
  if (isService()) fail(`${SERVICE_NOTE}\nIt isn't running now: npm run service -- start`);
  // stdio 'ignore' so the server process does not hold this terminal's pipes open.
  const r = run(exe('pg_ctl'), ['start', '-D', CLUSTER, '-l', LOG, '-w', '-t', '60'], { stdio: 'ignore' });
  if (r.status !== 0) {
    const tail = existsSync(LOG) ? readFileSync(LOG, 'utf8').split(/\r?\n/).slice(-15).join('\n') : '';
    fail(`PostgreSQL did not start. Last lines of data/postgres.log:\n${tail}`);
  }
  ok(`Running on ${HOST}:${PORT}`);
}

function stop() {
  if (isService()) fail(SERVICE_NOTE);
  if (!isRunning()) return ok('Not running');
  const r = run(exe('pg_ctl'), ['stop', '-D', CLUSTER, '-m', 'fast', '-w'], { quiet: true });
  if (r.status !== 0) fail(`pg_ctl stop failed:\n${r.stderr || r.stdout}`);
  ok('Stopped');
}

function psqlAdmin(env, sql) {
  const r = run(exe('psql'), ['-h', HOST, '-p', String(PORT), '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-qAt', '-c', sql],
    { env: { PGPASSWORD: env.JCOMS_DEV_SUPERUSER_PASSWORD }, quiet: true });
  if (r.status !== 0) fail(`psql failed:\n${r.stderr}`);
  return r.stdout.trim();
}

function createAppDb(env) {
  const role = psqlAdmin(env, "SELECT 1 FROM pg_roles WHERE rolname = 'jcoms'");
  if (!role) psqlAdmin(env, `CREATE ROLE jcoms LOGIN PASSWORD '${env.JCOMS_DEV_APP_PASSWORD}'`);
  // The _restore_check ones are the spare databases the weekly backup restore test empties and fills (BAK-3).
  for (const db of ['jcoms', 'jcoms_test', 'jcoms_restore_check', 'jcoms_test_restore_check']) {
    if (!psqlAdmin(env, `SELECT 1 FROM pg_database WHERE datname = '${db}'`)) psqlAdmin(env, `CREATE DATABASE ${db} OWNER jcoms`);
  }
  ok('Role jcoms and databases jcoms, jcoms_test and their spare restore-test databases ready');
}

function setup() {
  mkdirSync(DATA, { recursive: true });
  unpack();
  let env = readEnv();
  if (!env.JCOMS_DEV_SUPERUSER_PASSWORD || !env.JCOMS_DEV_APP_PASSWORD) {
    if (existsSync(join(CLUSTER, 'PG_VERSION'))) fail('data/pgdata exists but data/dev.env is missing its passwords. Delete data/pgdata and run db:setup again.');
    const su = randomBytes(18).toString('base64url'), app = randomBytes(18).toString('base64url');
    env = { JCOMS_DEV_SUPERUSER_PASSWORD: su, JCOMS_DEV_APP_PASSWORD: app };
    writeFileSync(ENV_FILE, [
      '# Development database on this laptop, made by `npm run db:setup`. Not used at the shop. Git-ignored.',
      `JCOMS_DATABASE_URL=postgres://jcoms:${app}@${HOST}:${PORT}/jcoms`,
      `JCOMS_TEST_DATABASE_URL=postgres://jcoms:${app}@${HOST}:${PORT}/jcoms_test`,
      `JCOMS_DEV_APP_PASSWORD=${app}`,
      `JCOMS_DEV_SUPERUSER_PASSWORD=${su}`, ''].join('\n'));
  }
  initCluster(env);
  start();
  createAppDb(env);
  const v = psqlAdmin(env, 'SHOW server_version');
  ok(`PostgreSQL ${v} ready. Connection settings are in data/dev.env`);
}

function psql() {
  if (!isRunning()) fail('Not running. Run: npm run db:start');
  const env = readEnv();
  const r = run(exe('psql'), ['-h', HOST, '-p', String(PORT), '-U', 'jcoms', '-d', 'jcoms'], { env: { PGPASSWORD: env.JCOMS_DEV_APP_PASSWORD } });
  process.exit(r.status ?? 0);
}

const cmd = process.argv[2];
const commands = { setup, start, stop, psql, status: () => console.log(isRunning() ? `Running on ${HOST}:${PORT}` : 'Not running') };
if (!commands[cmd]) fail(`Usage: node scripts/db.mjs ${Object.keys(commands).join('|')}`);
commands[cmd]();
