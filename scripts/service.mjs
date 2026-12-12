// The last M0 laptop check: PostgreSQL and the server as Windows services that start by
// themselves, as they will on the shop PC (Windows 10 Home has no other way to start them
// before anyone signs in). The shop installer (M5) does the same with its own folders.
//
//   npm run service -- plan        show what install would do; changes nothing (no administrator needed)
//   npm run service -- install     administrator: register and start both services
//   npm run service -- status      are they installed, running, and does the server answer?
//   npm run service -- test        administrator: kill the server by force; it must come back by itself
//   npm run service -- uninstall   administrator: stop and remove both; the data stays, and
//                                  `npm run db:start` works as before
//
// Both run as Windows' limited "Network Service" account, never as an administrator.
// On this laptop the server listens on https://localhost:4443 only, so `npm run shop`
// can't run while the service does.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { request } from 'node:https';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { toolPath } from './tools.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const DATA = join(ROOT, 'data');
const CLUSTER = join(DATA, 'pgdata');
const TLS = join(DATA, 'tls');
const SERVICE_DIR = join(DATA, 'service');
const LOGS = join(SERVICE_DIR, 'logs');
const PG_CTL = join(DATA, 'pg18', 'pgsql', 'bin', 'pg_ctl.exe');
const WEB = join(ROOT, 'apps', 'web', 'dist');
const SERVER_DIR = join(ROOT, 'apps', 'server');

const PG_SERVICE = 'jcoms-postgresql';
const SERVER_SERVICE = 'jcoms-server';
const ACCOUNT = 'NT AUTHORITY\\NetworkService';
const PORT = 4443;
const WRITABLE = [CLUSTER, TLS, SERVICE_DIR]; // the only folders the services write to

const WINSW = join(SERVICE_DIR, `${SERVER_SERVICE}.exe`); // WinSW finds its settings by its own name
const WINSW_XML = join(SERVICE_DIR, `${SERVER_SERVICE}.xml`);

const ok = (msg) => console.log(`✓ ${msg}`);
const info = (msg) => console.log(`  ${msg}`);
const fail = (msg) => {
  console.error(`\n✗ ${msg}`);
  process.exit(1);
};

function run(cmd, args, { quiet = true } = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', windowsHide: true, stdio: quiet ? 'pipe' : 'inherit' });
  return { ok: r.status === 0, out: `${r.stdout ?? ''}${r.stderr ?? ''}`.trim() };
}

const isAdmin = () => run('net', ['session']).ok;
const needAdmin = () => {
  if (!isAdmin()) fail('This needs an administrator terminal: right-click Windows Terminal (or VS Code) → Run as administrator, then run it again.');
};

/** 'missing', or the service's state: RUNNING, STOPPED, START_PENDING… */
function serviceState(name) {
  const r = run('sc', ['query', name]);
  if (!r.ok) return 'missing';
  return /STATE\s+:\s+\d+\s+(\w+)/.exec(r.out)?.[1] ?? 'unknown';
}

function startType(name) {
  return /START_TYPE\s+:\s+\d+\s+(\w+)/.exec(run('sc', ['qc', name]).out)?.[1] ?? '?';
}

async function waitForState(name, wanted, timeoutMs = 60_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (serviceState(name) === wanted) return true;
    await delay(500);
  }
  return false;
}

function health() {
  const caFile = join(TLS, 'ca.crt');
  if (!existsSync(caFile)) return Promise.resolve(undefined);
  return new Promise((resolve) => {
    request({ host: '127.0.0.1', port: PORT, path: '/api/v1/health', ca: readFileSync(caFile), servername: 'localhost', timeout: 2000 }, (res) => {
      let text = '';
      res.on('data', (c) => (text += c));
      res.on('end', () => resolve(res.statusCode === 200 ? JSON.parse(text) : undefined));
    })
      .on('error', () => resolve(undefined))
      .on('timeout', function () {
        this.destroy();
      })
      .end();
  });
}

async function waitForHealth(timeoutMs) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const h = await health();
    if (h) return Date.now() - start;
    await delay(500);
  }
  return undefined;
}

const xmlEscape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** WinSW settings for the server. Node runs the TypeScript through tsx here; M5 ships a built bundle instead. */
function winswXml() {
  const env = {
    NODE_ENV: 'production',
    JCOMS_HOST: '127.0.0.1', // the shop: 0.0.0.0, with a firewall rule for the shop network only
    JCOMS_PORT: String(PORT),
    JCOMS_TLS_DIR: TLS,
    JCOMS_WEB_DIR: WEB,
  };
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- Made by scripts/service.mjs. Re-made on every install. -->
<service>
  <id>${SERVER_SERVICE}</id>
  <name>JCOMS server</name>
  <description>The JCOMS order book: serves the screens and the API over HTTPS. Needs ${PG_SERVICE}.</description>
  <executable>${xmlEscape(process.execPath)}</executable>
  <arguments>--import tsx src/main.ts</arguments>
  <workingdirectory>${xmlEscape(SERVER_DIR)}</workingdirectory>
${Object.entries(env).map(([k, v]) => `  <env name="${k}" value="${xmlEscape(v)}" />`).join('\n')}
  <serviceaccount>
    <domain>NT AUTHORITY</domain>
    <user>NetworkService</user>
  </serviceaccount>
  <startmode>Automatic</startmode>
  <depend>${PG_SERVICE}</depend>
  <!-- Ctrl+C first, so the server closes its connections (main.ts); forced after 20 s. -->
  <stoptimeout>20 sec</stoptimeout>
  <onfailure action="restart" delay="5 sec" />
  <onfailure action="restart" delay="10 sec" />
  <onfailure action="restart" delay="60 sec" />
  <resetfailure>1 hour</resetfailure>
  <logpath>${xmlEscape(LOGS)}</logpath>
  <log mode="roll-by-size">
    <sizeThreshold>10240</sizeThreshold>
    <keepFiles>8</keepFiles>
  </log>
</service>
`;
}

function preflight() {
  const problems = [];
  if (!existsSync(join(CLUSTER, 'PG_VERSION'))) problems.push('No development database: run `npm run db:setup`');
  if (!existsSync(PG_CTL)) problems.push('PostgreSQL binaries missing: run `npm run db:setup`');
  if (!existsSync(toolPath('WinSW'))) problems.push('WinSW missing: run `npm run tools`');
  if (!existsSync(join(WEB, 'index.html'))) problems.push('No built screens: run `npm run build`');
  if (!existsSync(join(TLS, 'ca.crt'))) problems.push('No shop certificate yet: run `npm run shop` once (Ctrl+C after it starts)');
  return problems;
}

function plan() {
  const problems = preflight();
  console.log('install would:');
  info(`1. stop PostgreSQL if it was started by hand (npm run db:start)`);
  info(`2. let ${ACCOUNT} change ${WRITABLE.map((d) => d.replace(ROOT + '\\', '')).join(', ')}`);
  info(`3. register "${PG_SERVICE}" (pg_ctl register, automatic start, restart if it fails), and start it`);
  info(`4. register "${SERVER_SERVICE}" (WinSW ${WINSW.replace(ROOT + '\\', '')}, automatic start after the database,`);
  info(`   restart after 5 s / 10 s / 60 s if it fails, logs in ${LOGS.replace(ROOT + '\\', '')}), and start it`);
  info(`5. check that https://localhost:${PORT}/api/v1/health answers`);
  mkdirSync(SERVICE_DIR, { recursive: true });
  writeFileSync(join(SERVICE_DIR, 'plan.xml'), winswXml());
  info(`The WinSW settings it would use are in ${join(SERVICE_DIR, 'plan.xml').replace(ROOT + '\\', '')}`);
  if (problems.length) {
    console.log('\nFix first:');
    for (const p of problems) info(`- ${p}`);
  } else console.log('\nReady. In an administrator terminal: npm run service -- install');
}

async function install() {
  needAdmin();
  const problems = preflight();
  if (problems.length) fail(problems.join('\n  '));
  if (serviceState(PG_SERVICE) !== 'missing' || serviceState(SERVER_SERVICE) !== 'missing') {
    fail('Already installed. Run `npm run service -- uninstall` first to install again.');
  }

  // 1. A PostgreSQL started by hand holds the cluster: stop it so the service can start it.
  if (run(PG_CTL, ['status', '-D', CLUSTER]).ok) {
    const r = run(PG_CTL, ['stop', '-D', CLUSTER, '-m', 'fast', '-w']);
    if (!r.ok) fail(`Could not stop PostgreSQL: ${r.out}`);
    ok('Stopped PostgreSQL that was started by hand');
  }

  // 2. Permissions: only the folders the services write to.
  mkdirSync(LOGS, { recursive: true });
  for (const dir of WRITABLE) {
    const r = run('icacls', [dir, '/grant', `${ACCOUNT}:(OI)(CI)M`, '/T', '/C', '/Q']);
    if (!r.ok) fail(`icacls ${dir}: ${r.out}`);
  }
  ok(`${ACCOUNT} may change ${WRITABLE.length} folders under data\\`);

  // 3. PostgreSQL, with its own service support. Its log goes to data\pgdata\log.
  let r = run(PG_CTL, ['register', '-N', PG_SERVICE, '-U', ACCOUNT, '-D', CLUSTER, '-S', 'auto', '-w', '-t', '120',
    '-o', '-c logging_collector=on -c log_directory=log -c log_filename=postgresql-%a.log -c log_truncate_on_rotation=on -c log_rotation_age=1d']);
  if (!r.ok) fail(`pg_ctl register: ${r.out}`);
  run('sc', ['description', PG_SERVICE, 'JCOMS database (PostgreSQL 18). The JCOMS server needs it.']);
  run('sc', ['failure', PG_SERVICE, 'reset=', '3600', 'actions=', 'restart/5000/restart/10000/restart/60000']);
  run('sc', ['failureflag', PG_SERVICE, '1']); // also restart when it stops with an error, not only on a crash
  r = run('sc', ['start', PG_SERVICE]);
  if (!r.ok || !(await waitForState(PG_SERVICE, 'RUNNING'))) fail(`${PG_SERVICE} did not start: ${r.out}\n  See data\\pgdata\\log and the Windows Event Viewer (Application).`);
  ok(`${PG_SERVICE} registered and running`);

  // 4. The server, through WinSW.
  copyFileSync(toolPath('WinSW'), WINSW);
  writeFileSync(WINSW_XML, winswXml());
  r = run(WINSW, ['install']);
  if (!r.ok) fail(`WinSW install: ${r.out}`);
  r = run(WINSW, ['start']);
  if (!r.ok || !(await waitForState(SERVER_SERVICE, 'RUNNING'))) fail(`${SERVER_SERVICE} did not start: ${r.out}\n  See data\\service\\logs.`);
  ok(`${SERVER_SERVICE} registered and running`);

  // 5. It answers.
  const ms = await waitForHealth(60_000);
  if (ms === undefined) fail(`The server is running but https://localhost:${PORT} does not answer. See data\\service\\logs\\${SERVER_SERVICE}.err.log`);
  ok(`https://localhost:${PORT} answers (${(ms / 1000).toFixed(1)} s after start)`);
  console.log('\nNext: restart the laptop, then run `npm run service -- status` (no administrator needed).');
}

async function status() {
  let good = true;
  for (const name of [PG_SERVICE, SERVER_SERVICE]) {
    const state = serviceState(name);
    if (state === 'missing') {
      console.log(`- ${name}: not installed`);
      good = false;
      continue;
    }
    const type = startType(name);
    const fine = state === 'RUNNING' && type === 'AUTO_START';
    good &&= fine;
    console.log(`${fine ? '✓' : '✗'} ${name}: ${state}, start: ${type}`);
  }
  const h = await health();
  console.log(h ? `✓ https://localhost:${PORT} answers: shop date ${h.businessDate}` : `✗ https://localhost:${PORT} does not answer`);
  if (!h || !good) process.exitCode = 1;
}

/** Kills the server's Node.js by force, as a crash would; WinSW and Windows must bring it back. */
async function crashTest() {
  needAdmin();
  if (serviceState(SERVER_SERVICE) !== 'RUNNING') fail(`${SERVER_SERVICE} is not running`);
  const pid = /PID\s+:\s+(\d+)/.exec(run('sc', ['queryex', SERVER_SERVICE]).out)?.[1];
  const children = run('powershell.exe', ['-NoProfile', '-Command',
    `Get-CimInstance Win32_Process -Filter "ParentProcessId=${pid} AND Name='node.exe'" | ForEach-Object { $_.ProcessId }`]).out.split(/\s+/).filter(Boolean);
  if (!children.length) fail('Could not find the server\'s node.exe');
  run('taskkill', ['/PID', children[0], '/F']);
  ok(`Killed the server (node.exe ${children[0]}) by force`);
  const gone = Date.now();
  await delay(1500);
  const ms = await waitForHealth(90_000);
  if (ms === undefined) fail('The server did not come back within 90 s. See data\\service\\logs.');
  ok(`It came back by itself and answers again, ${((Date.now() - gone) / 1000).toFixed(1)} s after the crash`);
}

async function uninstall() {
  needAdmin();
  if (serviceState(SERVER_SERVICE) !== 'missing') {
    if (existsSync(WINSW)) {
      run(WINSW, ['stop']);
      await waitForState(SERVER_SERVICE, 'STOPPED', 30_000);
      const r = run(WINSW, ['uninstall']);
      if (!r.ok) fail(`WinSW uninstall: ${r.out}`);
    } else {
      run('sc', ['stop', SERVER_SERVICE]);
      run('sc', ['delete', SERVER_SERVICE]);
    }
    ok(`${SERVER_SERVICE} removed`);
  }
  if (serviceState(PG_SERVICE) !== 'missing') {
    run('sc', ['stop', PG_SERVICE]);
    await waitForState(PG_SERVICE, 'STOPPED', 60_000);
    const r = run(PG_CTL, ['unregister', '-N', PG_SERVICE]);
    if (!r.ok) fail(`pg_ctl unregister: ${r.out}`);
    ok(`${PG_SERVICE} removed`);
  }
  for (const dir of WRITABLE) if (existsSync(dir)) run('icacls', [dir, '/remove:g', ACCOUNT, '/T', '/C', '/Q']);
  ok(`Removed ${ACCOUNT}'s extra permissions. The data is untouched; start PostgreSQL by hand again with npm run db:start`);
}

const commands = { plan, install, status, test: crashTest, uninstall };
const what = process.argv[2];
if (!commands[what]) fail(`Usage: npm run service -- ${Object.keys(commands).join('|')}`);
await commands[what]();
