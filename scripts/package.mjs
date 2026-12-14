// Makes the shop PC's install package (M5): one zip with everything the shop PC needs, and
// nothing to download there.
//
//   npm run package
//
// Needs `npm run db:setup` (the PostgreSQL binaries) and `npm run tools` (Node.js, WinSW, restic) first.
// Output: dist/shop/JCOMS-<version>.zip, unzipping to one folder:
//
//   Install order book.cmd       asks for administrator rights, then runs app\setup\setup.mjs
//   Uninstall order book.cmd     the same for app\setup\uninstall.mjs (keeps the data)
//   Reset owner PIN.cmd          the same for app\setup\owner-pin.mjs (AUTH-4)
//   READ ME.txt
//   app\VERSION                  <date>-<git commit>, -changed-<hhmm> when built from uncommitted changes
//                                (so two test builds on one day differ, and an update can tell them apart)
//   app\node\                    node.exe and its licence
//   app\server\                  the server bundled into a few .mjs files (no node_modules)
//   app\web\                     the built screens
//   app\pgsql\                   PostgreSQL 18: the programs, their DLLs and share\, and its licence
//   app\tools\                   WinSW, restic and Microsoft's Visual C++ runtime installer (PostgreSQL needs it)
//   app\setup\                   scripts/shop/*.mjs and the desktop icon
import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';
import { TOOLS, toolPath } from './tools.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const PGSQL = join(ROOT, 'data', 'pg18', 'pgsql');
const OUT = join(ROOT, 'dist', 'shop');

const ok = (message) => console.log(`✓ ${message}`);
function fail(message) {
  console.error(`\n✗ ${message}`);
  process.exit(1);
}
function run(cmd, args, options = {}) {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', windowsHide: true, ...options });
  if (r.status !== 0) fail(`${cmd} ${args.join(' ')} failed:\n${r.stdout ?? ''}${r.stderr ?? ''}`);
  return (r.stdout ?? '').trim();
}

for (const [file, fix] of [
  [join(PGSQL, 'bin', 'postgres.exe'), 'npm run db:setup'],
  [toolPath('node'), 'npm run tools'],
  [toolPath('WinSW'), 'npm run tools'],
  [toolPath('restic'), 'npm run tools'],
  [toolPath('vcredist'), 'npm run tools'],
]) if (!existsSync(file)) fail(`${file} is missing: run \`${fix}\` first.`);

const commit = run('git', ['rev-parse', '--short', 'HEAD']);
const changed = run('git', ['status', '--porcelain']).length > 0;
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).replace(/-/g, '.');
const now = new Date();
const hhmm = `${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
const version = `${today}-${commit}${changed ? `-changed-${hhmm}` : ''}`;
const name = `JCOMS-${version}`;
const dir = join(OUT, name);
const app = join(dir, 'app');
rmSync(dir, { recursive: true, force: true });
rmSync(`${dir}.zip`, { force: true });
mkdirSync(app, { recursive: true });

// The screens.
run('npm run build -w @jcoms/web', [], { shell: true });
cpSync(join(ROOT, 'apps', 'web', 'dist'), join(app, 'web'), { recursive: true });
ok('Screens built');

// The server, bundled: Node.js runs it with no node_modules and no TypeScript.
await build({
  entryPoints: {
    main: join(ROOT, 'apps', 'server', 'src', 'main.ts'),
    migrate: join(ROOT, 'apps', 'server', 'src', 'db', 'migrate-cli.ts'),
    backup: join(ROOT, 'apps', 'server', 'src', 'backup', 'cli.ts'),
    'owner-pin': join(ROOT, 'apps', 'server', 'src', 'auth', 'owner-pin-cli.ts'),
  },
  outdir: join(app, 'server'),
  bundle: true,
  splitting: true,
  format: 'esm',
  platform: 'node',
  target: 'node24',
  outExtension: { '.js': '.mjs' },
  external: ['pg-native'], // pg's optional native driver, never used
  // Some of the libraries are CommonJS and expect these.
  banner: {
    js: "import { createRequire as __jcomsRequire } from 'node:module'; import { fileURLToPath as __jcomsPath } from 'node:url'; import { dirname as __jcomsDir } from 'node:path'; const require = __jcomsRequire(import.meta.url); const __filename = __jcomsPath(import.meta.url); const __dirname = __jcomsDir(__filename);",
  },
  legalComments: 'linked',
  logLevel: 'warning',
});
ok('Server bundled');

// Node.js, WinSW, restic and the Visual C++ runtime installer, as fetched and checked by scripts/tools.mjs.
mkdirSync(join(app, 'node'));
copyFileSync(toolPath('node'), join(app, 'node', 'node.exe'));
copyFileSync(join(toolPath('node'), '..', 'LICENSE.txt'), join(app, 'node', 'LICENSE.txt'));
mkdirSync(join(app, 'tools'));
copyFileSync(toolPath('WinSW'), join(app, 'tools', 'WinSW-x64.exe'));
copyFileSync(toolPath('restic'), join(app, 'tools', 'restic.exe'));
copyFileSync(toolPath('vcredist'), join(app, 'tools', 'VC_redist.x64.exe'));
// Its version, so the installer can skip it on a PC that already has this one or a newer one.
writeFileSync(join(app, 'tools', 'VC_redist.x64.version'), `${TOOLS.find((t) => t.name === 'vcredist').version}\n`);
ok('Node.js, WinSW, restic and the Visual C++ runtime installer');

// PostgreSQL: what the server and the installer run, without pgAdmin, StackBuilder, headers or import libraries.
const pg = join(app, 'pgsql');
const skipBin = /^(stackbuilder\.exe|test_cloexec\.exe|testplug\.dll|wx.*\.dll|.*\.lib)$/i;
mkdirSync(join(pg, 'bin'), { recursive: true });
for (const f of readdirSync(join(PGSQL, 'bin'))) if (!skipBin.test(f)) copyFileSync(join(PGSQL, 'bin', f), join(pg, 'bin', f));
mkdirSync(join(pg, 'lib'));
for (const f of readdirSync(join(PGSQL, 'lib'))) if (/\.dll$/i.test(f)) copyFileSync(join(PGSQL, 'lib', f), join(pg, 'lib', f));
cpSync(join(PGSQL, 'share'), join(pg, 'share'), { recursive: true });
for (const f of ['server_license.txt', 'commandlinetools_3rd_party_licenses.txt']) copyFileSync(join(PGSQL, f), join(pg, f));
ok('PostgreSQL 18');

// The installer's scripts and the desktop icon (a Windows .ico holding the app's PNG icon).
const setup = join(app, 'setup');
mkdirSync(setup);
for (const f of readdirSync(join(ROOT, 'scripts', 'shop'))) if (f.endsWith('.mjs')) copyFileSync(join(ROOT, 'scripts', 'shop', f), join(setup, f));
writeFileSync(join(setup, 'order-book.ico'), icoFromPng(readFileSync(join(ROOT, 'apps', 'web', 'public', 'icon-192.png'))));
writeFileSync(join(app, 'VERSION'), `${version}\n`);

const elevate = (script, what) => `@echo off
rem ${what} Asks Windows for administrator rights first.
net session >nul 2>&1
if errorlevel 1 (
  powershell.exe -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
title SJ Order Book
"%~dp0app\\node\\node.exe" "%~dp0app\\setup\\${script}" %*
echo.
pause
`;
writeFileSync(join(dir, 'Install order book.cmd'), elevate('setup.mjs', 'Installs SJ Order Book on this PC, or updates it if it is already there.').replace(/\n/g, '\r\n'));
writeFileSync(join(dir, 'Uninstall order book.cmd'), elevate('uninstall.mjs', 'Removes SJ Order Book from this PC; the shop\'s data stays.').replace(/\n/g, '\r\n'));
writeFileSync(join(dir, 'Reset owner PIN.cmd'), elevate('owner-pin.mjs', 'Sets a new PIN for the owner, who forgot theirs.').replace(/\n/g, '\r\n'));
writeFileSync(join(dir, 'READ ME.txt'), `SJ Order Book ${version}, Shahane Jewellers' order book

To install on the shop PC (Windows 10 or 11):
1. Unzip this whole folder, for example onto the Desktop.
2. Double-click "Install order book.cmd" and click Yes when Windows asks.
3. Write down the backup password it shows, seal it in an envelope and give it to the owner.
4. Double-click "Start order book" on the desktop, and set up the owner.

The order book does not start with Windows: each morning, double-click "Start order book".

To update: unzip the new version's folder and double-click its "Install order book.cmd".
It makes a backup copy first, keeps the shop's data, and puts the old version back by itself
if anything goes wrong.

To remove it: "Uninstall order book.cmd". The shop's data stays in C:\\ProgramData\\JCOMS.

If the owner forgot their PIN: "Reset owner PIN.cmd" on the shop PC (administrator).
`.replace(/\n/g, '\r\n'));

// One zip, made with Windows' own tar (not Git's, which can't make zips).
run(join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'), ['-a', '-c', '-f', `${name}.zip`, name], { cwd: OUT });
const size = (p) => (statSync(p).isDirectory() ? readdirSync(p).reduce((sum, f) => sum + size(join(p, f)), 0) : statSync(p).size);
ok(`${join('dist', 'shop', `${name}.zip`)}: ${(statSync(`${dir}.zip`).size / 1048576).toFixed(0)} MB (${(size(dir) / 1048576).toFixed(0)} MB unzipped)`);
if (changed) console.log('  Built from uncommitted changes: fine for testing, not for the shop.');

/** A .ico with one PNG image inside, which Windows Vista and later show as is. */
function icoFromPng(png) {
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  const header = Buffer.alloc(22);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // icon
  header.writeUInt16LE(1, 4); // one image
  header.writeUInt8(width >= 256 ? 0 : width, 6);
  header.writeUInt8(height >= 256 ? 0 : height, 7);
  header.writeUInt16LE(1, 10); // colour planes
  header.writeUInt16LE(32, 12); // bits per pixel
  header.writeUInt32LE(png.length, 14);
  header.writeUInt32LE(22, 18); // where the image starts
  return Buffer.concat([header, png]);
}
