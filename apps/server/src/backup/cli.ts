import { randomInt } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { sql } from 'kysely';
import { loadConfig } from '../config';
import { createDb } from '../db/connect';
import { pendingMigrations } from '../db/migrate';
import { backupPaths, censusOf, compareCensus, isSetUp, loadDump, removeFolder, restic, restoreFiles, type BackupSettings } from './backup';
import { Backups } from './backups';

/**
 * `npm run backup -- <command>` (BAK-1…5), with the same settings as the server:
 * - `init`: makes the password and the repository, once per PC. Prints the password to write down (BAK-5);
 * - `now`: makes a copy;
 * - `check`: the restore test, as done weekly;
 * - `list`: the copies kept;
 * - `restore [copy]`: puts the latest copy (or the one named) into an EMPTY database, and the shop
 *   certificates back if this PC has none. For moving to a new PC; it never overwrites anything.
 */
const config = loadConfig(process.env);
const command = process.argv[2] ?? 'help';

const say = (line: string) => console.log(line);
function stop(message: string): never {
  console.error(`✗ ${message}`);
  process.exit(1);
}

if (!config.backup) stop('Backups are not configured here: JCOMS_BACKUP_DIR, JCOMS_RESTIC and JCOMS_PG_BIN must all be set.');
if (!config.databaseUrl) stop('JCOMS_DATABASE_URL is not set.');
const settings: BackupSettings = { ...config.backup, databaseUrl: config.databaseUrl, tlsDir: config.tlsDir };
const paths = backupPaths(settings);

/** 25 letters and digits in 5 groups, without ones easily misread when written down (0/O, 1/I/L). */
function newPassword(): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => alphabet[randomInt(alphabet.length)]).join('')).join('-');
}

async function withBackups<T>(work: (backups: Backups) => Promise<T>): Promise<T> {
  const db = createDb(settings.databaseUrl);
  try {
    if ((await pendingMigrations(db)).length) stop('The database needs updating first: npm run db:migrate');
    const log = { info: () => {}, error: () => {} };
    return await work(new Backups(db, settings, { version: config.version, log }));
  } finally {
    await db.destroy();
  }
}

switch (command) {
  case 'init': {
    if (isSetUp(settings)) stop(`Already set up in ${settings.dir}`);
    if (existsSync(paths.repo) && readdirSync(paths.repo).length) stop(`${paths.repo} is not empty, but its password is missing. Put password.txt back, or move the folder away.`);
    mkdirSync(settings.dir, { recursive: true });
    const password = newPassword();
    writeFileSync(paths.password, `${password}\n`, { mode: 0o600 });
    await restic(settings, ['init']);
    say(`✓ Backups set up in ${settings.dir}`);
    say('');
    say(`  Backup password: ${password}`);
    say('');
    say('  Write it down, seal it in an envelope and give it to the owner (BAK-5).');
    say('  Without it no copy can be restored on another PC. It is also kept in password.txt for the app.');
    break;
  }
  case 'now': {
    const ok = await withBackups(async (b) => (await b.backup('command')) && (await b.status()));
    if (!ok || ok.warning?.kind === 'failed') stop(ok && ok.warning?.kind === 'failed' ? ok.warning.message : 'The backup failed');
    say(`✓ Copy made at ${new Date(ok.lastCopy!).toLocaleString()}`);
    break;
  }
  case 'check': {
    const status = await withBackups(async (b) => {
      await b.checkRestore('command');
      return b.status();
    });
    if (!status.lastCheck?.ok) stop(status.lastCheck?.message ?? 'The restore test failed');
    say('✓ The latest copy restored into the spare database and matched');
    break;
  }
  case 'list': {
    if (!isSetUp(settings)) stop('Backups are not set up here. Run: npm run backup -- init');
    process.stdout.write(await restic(settings, ['snapshots', '--host', 'jcoms', '--compact']));
    break;
  }
  case 'restore': {
    if (!isSetUp(settings)) stop(`No backups in ${settings.dir}. Copy the backup folder here first (with its password.txt).`);
    const db = createDb(settings.databaseUrl);
    try {
      const tables = (await sql<{ n: number }>`SELECT count(*)::int AS n FROM pg_tables WHERE schemaname = 'public'`.execute(db)).rows[0]!.n;
      if (tables > 0) stop('This database already has the order book in it. A restore only goes into an empty database, so nothing is overwritten.');
    } finally {
      await db.destroy();
    }
    const target = join(settings.dir, 'restore');
    try {
      const { folder, manifest } = await restoreFiles(settings, process.argv[3] ?? 'latest', target);
      await loadDump(settings, folder, settings.databaseUrl);
      const differences = compareCensus(manifest, await censusOf(settings.databaseUrl));
      if (differences.length) stop(`Restored, but it does not match the copy: ${differences.join('; ')}`);
      say(`✓ Restored the copy made ${new Date(manifest.madeAt).toLocaleString()}: ${manifest.census.orders} orders, ${manifest.census.payments} payments`);
      const tls = join(folder, 'tls');
      if (settings.tlsDir && existsSync(tls)) {
        if (existsSync(join(settings.tlsDir, 'ca.key'))) say('  This PC already has shop certificates; they were left as they are.');
        else {
          cpSync(tls, settings.tlsDir, { recursive: true });
          say('  The shop certificates were put back, so the other devices trust this PC without setting up again.');
        }
      }
    } finally {
      removeFolder(target);
    }
    break;
  }
  default:
    say('npm run backup -- init | now | check | list | restore [copy]');
}
