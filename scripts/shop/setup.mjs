// Installs the JCOMS order book on the shop PC (M5). Started by "Install order book.cmd", which asks
// Windows for administrator rights, then runs this with the package's own Node.js:
//
//   app\node\node.exe app\setup\setup.mjs [--ip 192.168.1.20] [--yes]
//
//   --ip    the shop PC's fixed address on the router, always put in the certificate (JCOMS_TLS_IPS)
//   --yes   don't stop to wait for Enter (for test runs without anyone at the keyboard)
//
// On a PC that already has the order book, the same file updates it instead: see update.mjs.
//
// It installs once. It changes nothing outside these places:
// - Microsoft's Visual C++ runtime, which PostgreSQL needs (a Windows part other programs share, so
//   uninstalling leaves it);
// - C:\Program Files\JCOMS     the program (replaced by updates);
// - C:\ProgramData\JCOMS       the shop's data: database, certificates, backups, logs, settings. Only
//                              Windows, administrators and the services' own account may open it;
// - two Windows services, started by hand (D31), under the limited Network Service account;
// - the shop certificate in this PC's trusted roots, a firewall rule for the shop network (port 443),
//   and "Start order book" on the desktop;
// - Windows' Fast startup switched off (D35), the setting before kept for uninstall to put back.
import { randomBytes, X509Certificate } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import {
  APP, DATA, FIREWALL_RULE, PATHS, PG_PORT, PG_SERVICE, PORT, SERVER_SERVICE, SID,
  fail, fastStartupOff, healthy, installRuntime, isAdmin, letUsersStartAndStop, main, makeShortcut, mustRun, note, ok,
  pgReady, psql, run, runServerScript, serviceState, waitFor, winswXml,
} from './common.mjs';
import { update } from './update.mjs';

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);

/** The package's app folder (this file is in app\setup). */
const SOURCE = resolve(import.meta.dirname, '..');
const VERSION = readFileSync(join(SOURCE, 'VERSION'), 'utf8').trim();

async function pause(question) {
  if (flag('--yes') || !process.stdin.isTTY) return;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  await rl.question(`\n  ${question}`);
  rl.close();
}

/** Letters and digits only, so they need no quoting in a URL, SQL or settings file. */
const secret = () => randomBytes(24).toString('base64url').replace(/[-_]/g, '').slice(0, 24);

function portFree(port, host) {
  return new Promise((resolve) => {
    const s = createServer()
      .once('error', () => resolve(false))
      .once('listening', () => s.close(() => resolve(true)))
      .listen(port, host);
  });
}

function icacls(path, ...rest) {
  mustRun(`Setting permissions on ${path}`, 'icacls', [path, ...rest, '/C', '/Q']);
}

/** The parts every package has; a half-unzipped one is refused before anything changes. */
export function checkPackage(source) {
  if (!isAdmin()) fail('This needs administrator rights. Start it with "Install order book.cmd" and click Yes when Windows asks.');
  for (const part of ['VERSION', 'node\\node.exe', 'server\\main.mjs', 'server\\migrate.mjs', 'server\\backup.mjs', 'web\\index.html', 'pgsql\\bin\\postgres.exe', 'tools\\restic.exe', 'tools\\WinSW-x64.exe', 'tools\\VC_redist.x64.exe']) {
    if (!existsSync(join(source, part))) fail(`The package is incomplete (${part} is missing). Unzip all of it into a folder first, then run "Install order book.cmd" from there.`);
  }
}

/** Installed: both services and the settings. Anything in between needs a person to look. */
function installed() {
  const parts = [serviceState(SERVER_SERVICE) !== 'missing', serviceState(PG_SERVICE) !== 'missing', existsSync(join(APP, 'VERSION'))];
  if (parts.every(Boolean) && existsSync(PATHS.settings)) return true;
  if (parts.some(Boolean)) fail('The order book is only partly installed on this PC, so it can be neither installed nor updated. Nothing was changed. Ask for help.');
  // Uninstalled, but the shop's data was kept.
  if (existsSync(join(PATHS.pgdata, 'PG_VERSION')) || existsSync(PATHS.settings)) {
    fail(`${DATA} already holds a database from an earlier install. Nothing was changed. ` +
      'To keep that data, ask for help; to start again empty, delete that folder first.');
  }
  return false;
}

async function install() {
  checkPackage(SOURCE);
  if (installed()) return update({ source: SOURCE, version: VERSION, testFail: value('--test-fail') });
  console.log(`\n  JCOMS order book ${VERSION}: installing on this PC\n`);
  for (const [port, host] of [[PORT, '0.0.0.0'], [PG_PORT, '127.0.0.1']]) {
    if (!(await portFree(port, host))) fail(`Port ${port} is already used by another program on this PC. Nothing was changed.`);
  }
  ok(`Windows ${run('cmd', ['/c', 'ver']).out.replace(/^.*Version\s*/i, '').replace(/\]$/, '')}, ports ${PORT} and ${PG_PORT} free`);

  // 1. Microsoft's Visual C++ runtime, which PostgreSQL needs.
  installRuntime(SOURCE);

  // 2. The program.
  if (resolve(SOURCE) !== resolve(APP)) {
    rmSync(APP, { recursive: true, force: true });
    cpSync(SOURCE, APP, { recursive: true });
  }
  ok(`Program copied to ${APP}`);

  // 3. The data folder: closed to everyone but Windows and administrators; the services' account
  //    may only change the folders it writes to, and read its settings and service files.
  for (const dir of [DATA, PATHS.pgdata, PATHS.tls, PATHS.backups, PATHS.service, PATHS.logs]) mkdirSync(dir, { recursive: true });
  icacls(DATA, '/inheritance:r', '/grant:r', `${SID.system}:(OI)(CI)F`, `${SID.administrators}:(OI)(CI)F`, `${SID.networkService}:(RX)`);
  for (const dir of [PATHS.pgdata, PATHS.tls, PATHS.backups, PATHS.logs]) icacls(dir, '/grant', `${SID.networkService}:(OI)(CI)M`);
  icacls(PATHS.service, '/grant', `${SID.networkService}:(OI)(CI)RX`);
  ok(`Data folder ${DATA}, closed to other users`);

  // 4. The database cluster. initdb drops administrator rights while it runs, so the person
  //    installing gets the folder for a moment, and loses it again straight after.
  const superPassword = secret();
  const appPassword = secret();
  const me = run('whoami', ['/user', '/fo', 'csv', '/nh']).out.split(',').at(-1)?.replace(/"/g, '').trim();
  if (!me?.startsWith('S-1-')) fail('Could not read this Windows user\'s id (whoami /user)');
  icacls(DATA, '/grant', `*${me}:(RX)`);
  icacls(PATHS.pgdata, '/grant', `*${me}:(OI)(CI)F`);
  const pwfile = join(tmpdir(), `jcoms-initdb-${process.pid}.txt`);
  writeFileSync(pwfile, `${superPassword}\n`);
  try {
    mustRun('Creating the database (initdb)', join(PATHS.pgBin, 'initdb.exe'), [
      '-D', PATHS.pgdata, '-U', 'postgres', `--pwfile=${pwfile}`,
      '--auth=scram-sha-256', '--encoding=UTF8', '--locale-provider=builtin', '--builtin-locale=C.UTF-8']);
  } finally {
    rmSync(pwfile, { force: true });
    run('icacls', [PATHS.pgdata, '/remove:g', `*${me}`, '/T', '/C', '/Q']);
    run('icacls', [DATA, '/remove:g', `*${me}`, '/C', '/Q']);
  }
  writeFileSync(join(PATHS.pgdata, 'postgresql.conf'), [
    readFileSync(join(PATHS.pgdata, 'postgresql.conf'), 'utf8'),
    '# JCOMS (setup.mjs): only this PC can reach the database; the order book is the only client.',
    "listen_addresses = '127.0.0.1'", `port = ${PG_PORT}`,
    "timezone = 'Asia/Kolkata'", "log_timezone = 'Asia/Kolkata'",
    'logging_collector = on', "log_directory = 'log'", "log_filename = 'postgresql-%a.log'",
    'log_truncate_on_rotation = on', 'log_rotation_age = 1d', ''].join('\n'));
  // Kept for maintenance only, where only administrators can read it.
  writeFileSync(PATHS.superuser, `PostgreSQL superuser "postgres" on 127.0.0.1:${PG_PORT}\n${superPassword}\n`);
  ok('Database created (PostgreSQL 18, this PC only)');

  // 5. PostgreSQL as a service, started by hand (D31).
  mustRun('Registering the database service', join(PATHS.pgBin, 'pg_ctl.exe'), ['register', '-N', PG_SERVICE, '-U', 'NT AUTHORITY\\NetworkService', '-D', PATHS.pgdata, '-S', 'demand', '-w', '-t', '120']);
  run('sc', ['description', PG_SERVICE, 'JCOMS order book database (PostgreSQL 18). The order book needs it.']);
  run('sc', ['failure', PG_SERVICE, 'reset=', '3600', 'actions=', 'restart/5000/restart/10000/restart/60000']);
  run('sc', ['failureflag', PG_SERVICE, '1']);
  mustRun('Starting the database', 'sc', ['start', PG_SERVICE]);
  if (!(await waitFor(pgReady, 120_000))) fail(`The database did not start. See ${join(PATHS.pgdata, 'log')} and the Windows Event Viewer (Application).`);
  psql(superPassword, `CREATE ROLE jcoms LOGIN PASSWORD '${appPassword}'`);
  psql(superPassword, 'CREATE DATABASE jcoms OWNER jcoms');
  psql(superPassword, 'CREATE DATABASE jcoms_restore_check OWNER jcoms'); // the weekly restore test's spare (BAK-3)
  ok(`Database service ${PG_SERVICE} running, with the databases jcoms and jcoms_restore_check`);

  // 6. The order book's settings. Read by its service only.
  const ip = value('--ip');
  writeFileSync(PATHS.settings, [
    '# JCOMS order book settings, made by the installer. Only administrators and the service can read this file.',
    'NODE_ENV=production',
    `JCOMS_DATABASE_URL=postgres://jcoms:${appPassword}@127.0.0.1:${PG_PORT}/jcoms`,
    'JCOMS_HOST=0.0.0.0',
    `JCOMS_PORT=${PORT}`,
    `JCOMS_TLS_DIR=${PATHS.tls}`,
    ...(ip ? [`JCOMS_TLS_IPS=${ip}`] : []),
    `JCOMS_WEB_DIR=${PATHS.web}`,
    `JCOMS_BACKUP_DIR=${PATHS.backups}`,
    `JCOMS_RESTIC=${PATHS.restic}`,
    `JCOMS_PG_BIN=${PATHS.pgBin}`,
    ''].join('\r\n'));
  icacls(PATHS.settings, '/grant', `${SID.networkService}:(R)`);
  const migrated = runServerScript('migrate.mjs', [], VERSION);
  if (!migrated.ok) fail(`Setting up the tables failed: ${migrated.out}`);
  ok('Tables set up');

  // 7. Backups (BAK-1…5): the password is shown once, to be written down and sealed.
  const init = runServerScript('backup.mjs', ['init'], VERSION);
  if (!init.ok) fail(`Setting up backups failed: ${init.out}`);
  const password = /Backup password:\s*(\S+)/.exec(init.out)?.[1];
  ok(`Backups set up in ${PATHS.backups}`);
  console.log('');
  console.log('  ┌' + '─'.repeat(64) + '┐');
  for (const line of [`Backup password:  ${password ?? '(not shown: see above)'}`, '',
    'Write it down, seal it in an envelope, give it to the owner.',
    'Without it no backup can be restored on another PC.']) console.log(`  │  ${line.padEnd(62)}│`);
  console.log('  └' + '─'.repeat(64) + '┘');
  await pause('Press Enter once it is written down… ');

  // 8. The order book as a service, through WinSW, started by hand (D31).
  cpSync(PATHS.winsw, PATHS.serviceExe);
  writeFileSync(PATHS.serviceXml, winswXml(VERSION));
  mustRun('Registering the order book service', PATHS.serviceExe, ['install']);
  for (const name of [PG_SERVICE, SERVER_SERVICE]) letUsersStartAndStop(name);
  mustRun('Starting the order book', 'sc', ['start', SERVER_SERVICE]);
  if (!(await waitFor(healthy, 120_000))) fail(`The order book did not answer within 2 minutes. See ${PATHS.logs}.`);
  ok(`Order book service ${SERVER_SERVICE} running on port ${PORT}; anyone signed in may start and stop both`);

  // 9. This PC trusts the shop certificate (D29), so Edge shows no warning.
  const caFile = join(PATHS.tls, 'ca.crt');
  mustRun('Trusting the shop certificate', 'certutil', ['-addstore', '-f', 'Root', caFile]);
  ok(`This PC trusts the shop certificate (${new X509Certificate(readFileSync(caFile)).fingerprint.replace(/:/g, '').slice(0, 16)}…)`);

  // 10. The shop's other PCs and the iPad reach it over the shop network only.
  run('netsh', ['advfirewall', 'firewall', 'delete', 'rule', `name=${FIREWALL_RULE}`]);
  mustRun('Opening the firewall', 'netsh', ['advfirewall', 'firewall', 'add', 'rule', `name=${FIREWALL_RULE}`, 'dir=in', 'action=allow',
    'protocol=TCP', `localport=${PORT}`, `program=${PATHS.node}`, 'profile=private,domain', 'description=JCOMS order book: the shop\'s PCs and iPad']);
  const category = run('powershell.exe', ['-NoProfile', '-Command', '(Get-NetConnectionProfile | Select-Object -ExpandProperty NetworkCategory) -join ","']).out;
  ok(`Firewall open on port ${PORT} for private networks (this PC's network: ${category || 'unknown'})`);
  if (/Public/i.test(category)) note('! The network is set to Public, so the other devices can\'t connect yet. Set it to Private: Settings → Network & Internet → Properties.');

  // 11. Windows' Fast startup off (D35), and 12. the desktop icon.
  fastStartupOff();
  makeShortcut();

  const addresses = Object.values((await import('node:os')).networkInterfaces()).flat()
    .filter((a) => a && a.family === 'IPv4' && !a.internal).map((a) => `https://${a.address}/`);
  console.log(`\n  Done. The order book is running. On this PC: https://localhost/`);
  if (addresses.length) console.log(`  On the shop's other PCs and the iPad: ${addresses.join(' or ')}`);
  console.log('  It does not start with Windows: each morning, double-click "Start order book".');
  console.log('  Next: open it on this PC and set up the owner (only this PC can).');
}

await main(install);
