// Shared by the shop PC's setup, start, update and uninstall scripts (scripts/shop/*.mjs).
// They run on the Node.js inside the package (app\node\node.exe) and use only Node's own modules.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { request } from 'node:https';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

/** The program: replaced by an update. Program Files lets everyone read it and only administrators change it. */
export const APP = join(process.env.ProgramFiles ?? 'C:\\Program Files', 'JCOMS');
/** The shop's data: kept through updates and uninstall. Only Windows itself, administrators and the services may open it. */
export const DATA = join(process.env.ProgramData ?? 'C:\\ProgramData', 'JCOMS');

export const PATHS = {
  node: join(APP, 'node', 'node.exe'),
  server: join(APP, 'server'),
  web: join(APP, 'web'),
  pgBin: join(APP, 'pgsql', 'bin'),
  restic: join(APP, 'tools', 'restic.exe'),
  winsw: join(APP, 'tools', 'WinSW-x64.exe'),
  /** Windows' Fast startup setting from before the install, for uninstall to put back (D35). */
  fastStartupBefore: join(DATA, 'fast-startup-before.txt'),
  icon: join(APP, 'setup', 'order-book.ico'),
  start: join(APP, 'setup', 'start.mjs'),
  pgdata: join(DATA, 'pgdata'),
  tls: join(DATA, 'tls'),
  backups: join(DATA, 'backups'),
  service: join(DATA, 'service'),
  logs: join(DATA, 'logs'),
  /** WinSW, renamed after the service: it finds its settings (the .xml) by its own name. */
  serviceExe: join(DATA, 'service', 'jcoms-server.exe'),
  serviceXml: join(DATA, 'service', 'jcoms-server.xml'),
  settings: join(DATA, 'settings.env'),
  superuser: join(DATA, 'postgres-superuser.txt'),
};

export const PG_SERVICE = 'jcoms-postgresql';
export const SERVER_SERVICE = 'jcoms-server';
export const PG_PORT = 5433;
/** HTTPS on the normal port, so the address is just https://<shop PC>/. */
export const PORT = 443;
export const SHORTCUT = join(process.env.PUBLIC ?? 'C:\\Users\\Public', 'Desktop', 'Start order book.lnk');
export const FIREWALL_RULE = 'JCOMS order book';

/** Windows' fixed account ids, so the scripts work whatever language Windows is in. */
export const SID = { system: '*S-1-5-18', administrators: '*S-1-5-32-544', networkService: '*S-1-5-20' };

// √ and ×, not ✓ and ✗: Windows 10's console fonts have only the first two.
export const ok = (message) => console.log(`  √ ${message}`);
export const note = (message) => console.log(`    ${message}`);
export class Stop extends Error {}
export const fail = (message) => {
  throw new Stop(message);
};

/** Runs a program and returns what it printed; never throws. */
export function run(file, args, options = {}) {
  const r = spawnSync(file, args, { encoding: 'utf8', windowsHide: true, ...options });
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`.trim() || (r.error ? String(r.error.message) : '');
  return { ok: r.status === 0, status: r.status, out, stdout: r.stdout ?? '' };
}

/** Why a program that printed nothing stopped. */
export function exitText(status) {
  if (status === null) return 'it was stopped before it finished';
  const hex = `0x${status.toString(16).toUpperCase()}`;
  if (status === 0xc0000135) return `Windows could not start it: a file it needs is missing from this PC (${hex})`;
  return status > 0xffff ? `exit code ${hex}` : `exit code ${status}`;
}

export function mustRun(what, file, args, options) {
  const r = run(file, args, options);
  if (!r.ok) fail(`${what} failed: ${r.out ? r.out.split(/\r?\n/).slice(-4).join(' ') : exitText(r.status)}`);
  return r.out;
}

/** 'missing', 'STOPPED', 'RUNNING', 'START_PENDING' … */
export function serviceState(name) {
  const r = run('sc', ['query', name]);
  if (!r.ok && /1060/.test(r.out)) return 'missing';
  return /STATE\s*:\s*\d+\s+(\w+)/.exec(r.out)?.[1] ?? 'missing';
}

export const isAdmin = () => run('net', ['session']).ok;

// Windows' Fast startup (D35): while it's on, "Shut down" hibernates the services instead of stopping them.
const POWER_KEY = 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Power';

/** 1 (on), 0 (off) or undefined (never set, which Windows treats as on). */
export function fastStartup() {
  const m = /HiberbootEnabled\s+REG_DWORD\s+0x([0-9a-f]+)/i.exec(run('reg', ['query', POWER_KEY, '/v', 'HiberbootEnabled']).out);
  return m ? parseInt(m[1], 16) : undefined;
}

/** 1, 0, or undefined to remove the value again. */
export function setFastStartup(value) {
  if (value === undefined) run('reg', ['delete', POWER_KEY, '/v', 'HiberbootEnabled', '/f']);
  else mustRun('Changing Fast startup', 'reg', ['add', POWER_KEY, '/v', 'HiberbootEnabled', '/t', 'REG_DWORD', '/d', String(value), '/f']);
}

export async function waitFor(check, timeoutMs, everyMs = 1000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    if (await check()) return true;
    await delay(everyMs);
  }
  // One last look: if the PC froze for a while, the clock jumps past the deadline without a real try.
  return Boolean(await check());
}

/**
 * The version the order book on this PC reports, or undefined if it doesn't answer. Only asks
 * "are you up?", so the certificate isn't checked here.
 */
export function runningVersion() {
  return new Promise((resolve) => {
    const req = request({ host: '127.0.0.1', port: PORT, path: '/api/v1/health', rejectUnauthorized: false, timeout: 3000 }, (res) => {
      let body = '';
      res.setEncoding('utf8').on('data', (chunk) => (body += chunk)).on('end', () => {
        try {
          resolve(res.statusCode === 200 ? (JSON.parse(body).version ?? '?') : undefined);
        } catch {
          resolve(undefined);
        }
      });
    });
    req.on('error', () => resolve(undefined));
    req.on('timeout', () => req.destroy());
    req.end();
  });
}

export const healthy = async () => (await runningVersion()) !== undefined;

export const pgReady = () => run(join(PATHS.pgBin, 'pg_isready.exe'), ['-h', '127.0.0.1', '-p', String(PG_PORT), '-q']).ok;

/** Stops a service and waits until it has; true if it is stopped (or not installed). */
export async function stopService(name, timeoutMs = 90_000) {
  if (['missing', 'STOPPED'].includes(serviceState(name))) return true;
  run('sc', ['stop', name]);
  return waitFor(() => ['missing', 'STOPPED'].includes(serviceState(name)), timeoutMs);
}

/**
 * Starts a service and waits until Windows says it is running. Returns '' once it is, or Windows'
 * reason why not. A refused start is tried again every few seconds while time remains: a service
 * that depends on another one can be refused while that one is still starting.
 */
export async function startService(name, timeoutMs = 120_000) {
  const until = Date.now() + timeoutMs;
  let why = '';
  let lastTry = 0;
  while (Date.now() < until) {
    const state = serviceState(name);
    if (state === 'RUNNING') return '';
    if (state === 'missing') return `${name} is not installed`;
    if (state === 'STOPPED' && Date.now() - lastTry > 5000) {
      lastTry = Date.now();
      const r = run('sc', ['start', name]);
      // 1056: already running (someone else just started it).
      if (!r.ok && !/1056/.test(r.out)) why = r.out.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).at(-1) ?? exitText(r.status);
      // 5: access denied, 1058: disabled, 1060: not installed. Trying again won't change those.
      if (!r.ok && /FAILED (5|1058|1060):/.test(r.out)) return `Windows refused to start ${name}: ${why}`;
    }
    await delay(1000);
  }
  if (serviceState(name) === 'RUNNING') return ''; // one last look, as in waitFor
  return why ? `Windows refused to start ${name}: ${why}` : `${name} did not start within ${timeoutMs / 1000} s`;
}

/** Starts the database, then the order book. Returns '' once it answers, or why not. */
export async function startBoth(timeoutMs = 120_000) {
  const pg = await startService(PG_SERVICE, timeoutMs);
  if (pg) return pg;
  if (!(await waitFor(pgReady, timeoutMs))) return 'the database started but does not take connections';
  const server = await startService(SERVER_SERVICE, timeoutMs);
  if (server) return server;
  return (await waitFor(healthy, timeoutMs)) ? '' : `the order book started but did not answer within ${timeoutMs / 1000} s (logs: ${PATHS.logs})`;
}

/** Runs one of the server's scripts (migrate.mjs, backup.mjs) with the shop's settings, as installed now. */
export function runServerScript(script, args = [], version) {
  return run(PATHS.node, [`--env-file=${PATHS.settings}`, join(PATHS.server, script), ...args],
    { env: { ...process.env, ...(version ? { JCOMS_VERSION: version } : {}) } });
}

/** psql as PostgreSQL's superuser, whose password the installer keeps where only administrators can read it. */
export function psql(superPassword, sqlText, db = 'postgres') {
  return mustRun('Changing the database', join(PATHS.pgBin, 'psql.exe'),
    ['-h', '127.0.0.1', '-p', String(PG_PORT), '-U', 'postgres', '-d', db, '-v', 'ON_ERROR_STOP=1', '-q', '-c', sqlText],
    { env: { ...process.env, PGPASSWORD: superPassword } });
}

/**
 * Microsoft's Visual C++ runtime: PostgreSQL's programs don't start without it, and a fresh Windows 10
 * lacks it. Microsoft's own installer does nothing when this version or a newer one is already there
 * (1638); 3010 means installed, with a restart wanted some time.
 */
export function installRuntime(source) {
  const system32 = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32');
  const dllsMissing = () => ['vcruntime140.dll', 'vcruntime140_1.dll', 'msvcp140.dll'].filter((f) => !existsSync(join(system32, f)));
  // Windows' own record of the version installed, e.g. v14.44.35211.00; skipped if it is this one or newer.
  const have = /Version\s+REG_SZ\s+v?([\d.]+)/i.exec(run('reg', ['query', 'HKLM\\SOFTWARE\\Microsoft\\VisualStudio\\14.0\\VC\\Runtimes\\x64', '/v', 'Version']).out)?.[1];
  const versionFile = join(source, 'tools', 'VC_redist.x64.version');
  const bundled = existsSync(versionFile) ? readFileSync(versionFile, 'utf8').trim() : undefined;
  if (have && bundled && atLeast(have, bundled) && !dllsMissing().length) return ok(`Microsoft Visual C++ runtime already on this PC (${have})`);
  note('Installing the Microsoft Visual C++ runtime (up to a minute)…');
  const vc = run(join(source, 'tools', 'VC_redist.x64.exe'), ['/install', '/quiet', '/norestart']);
  const missing = dllsMissing();
  if (![0, 1638, 3010].includes(vc.status) || missing.length) {
    fail(`Installing the Microsoft Visual C++ runtime failed (${exitText(vc.status)}${missing.length ? `, still missing ${missing.join(', ')}` : ''}). Nothing else was changed.`);
  }
  ok(vc.status === 1638 ? 'Microsoft Visual C++ runtime already on this PC' : `Microsoft Visual C++ runtime ${bundled ?? ''} installed`.replace('  ', ' '));
}

/** Whether version a (14.52.37025.0) is the same as or newer than b (14.44.35211). */
function atLeast(a, b) {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return true;
}

/**
 * Windows' Fast startup off (D35). With it on, "Shut down" hibernates the services instead of stopping
 * them, so the order book would be running again at the next power-on (against D31) and the copy at stop
 * wouldn't be made. The setting from before is kept once, for uninstall to put back.
 */
export function fastStartupOff() {
  const before = fastStartup();
  if (!existsSync(PATHS.fastStartupBefore)) writeFileSync(PATHS.fastStartupBefore, `${before ?? 'unset'}\r\n`);
  if (before !== 0) setFastStartup(0);
  ok('Fast startup off, so "Shut down" really stops the order book');
}

/** "Start order book" on the desktop of everyone who signs in to this PC (D31). */
export function makeShortcut() {
  const ps = [
    `$s = (New-Object -ComObject WScript.Shell).CreateShortcut('${SHORTCUT}')`,
    `$s.TargetPath = '${PATHS.node}'`,
    `$s.Arguments = '"${PATHS.start}"'`,
    `$s.WorkingDirectory = '${APP}'`,
    `$s.IconLocation = '${PATHS.icon},0'`,
    "$s.Description = 'Starts the order book and opens it'",
    '$s.Save()'].join('; ');
  mustRun('Making the desktop icon', 'powershell.exe', ['-NoProfile', '-Command', ps]);
  ok('"Start order book" is on the desktop, for everyone who signs in to this PC');
}

/** Reads KEY=value lines (settings.env). */
export function parseEnv(text) {
  return Object.fromEntries(
    text
      .split(/\r?\n/)
      .filter((l) => /^[A-Z_]+=/.test(l))
      .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
  );
}

const xmlEscape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function winswXml(version) {
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- Made by the JCOMS installer (setup.mjs); made again by every update. -->
<service>
  <id>${SERVER_SERVICE}</id>
  <name>JCOMS order book</name>
  <description>The JCOMS order book: the screens and the API over HTTPS on port ${PORT}. Needs ${PG_SERVICE}.</description>
  <executable>${xmlEscape(PATHS.node)}</executable>
  <arguments>--env-file="${xmlEscape(PATHS.settings)}" "${xmlEscape(join(PATHS.server, 'main.mjs'))}"</arguments>
  <workingdirectory>${xmlEscape(PATHS.server)}</workingdirectory>
  <env name="JCOMS_VERSION" value="${xmlEscape(version)}" />
  <serviceaccount>
    <domain>NT AUTHORITY</domain>
    <user>NetworkService</user>
  </serviceaccount>
  <!-- Started by hand with "Start order book", never with Windows (D31). -->
  <startmode>Manual</startmode>
  <depend>${PG_SERVICE}</depend>
  <!-- Ctrl+C first, so the server makes its last backup and closes its connections; forced after 20 s. -->
  <stoptimeout>20 sec</stoptimeout>
  <onfailure action="restart" delay="5 sec" />
  <onfailure action="restart" delay="10 sec" />
  <onfailure action="restart" delay="60 sec" />
  <resetfailure>1 hour</resetfailure>
  <logpath>${xmlEscape(PATHS.logs)}</logpath>
  <log mode="roll-by-size">
    <sizeThreshold>10240</sizeThreshold>
    <keepFiles>8</keepFiles>
  </log>
</service>
`;
}

/** Lets anyone signed in at the PC start, stop and query the service: the desktop icon needs no password. */
export function letUsersStartAndStop(name) {
  const current = run('sc', ['sdshow', name]).out.split(/\r?\n/).map((l) => l.trim()).find((l) => l.startsWith('D:'));
  if (!current) fail(`Could not read the permissions of ${name}`);
  const ace = '(A;;CCLCSWRPWPLOCRRC;;;IU)'; // query and read as Windows gives by default, plus RP WP: start and stop
  const next = /\(A;;[A-Z]*;;;IU\)/.test(current) ? current.replace(/\(A;;[A-Z]*;;;IU\)/, ace) : current.replace(/^D:/, `D:${ace}`);
  mustRun(`Letting users start ${name}`, 'sc', ['sdset', name, next]);
}

/** Ends a script with what went wrong, in plain words. */
export async function main(work) {
  try {
    await work();
  } catch (error) {
    console.log('');
    console.log(`  × ${error instanceof Stop ? error.message : (error?.stack ?? String(error))}`);
    process.exitCode = 1;
  }
}
