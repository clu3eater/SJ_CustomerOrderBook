import { execFile, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { sql, type Kysely } from 'kysely';
import { createDb } from '../db/connect';
import type { Database } from '../db/schema';

const execFileAsync = promisify(execFile);

/**
 * Backups on the shop PC only (BAK-1…3, D34): the database is dumped with pg_dump and kept,
 * encrypted, in a restic repository; the shop certificates go with it, so a new PC can take over.
 *
 * Everything lives in one folder (JCOMS_BACKUP_DIR):
 * - `repo/`: the restic repository, the copies themselves;
 * - `password.txt`: its password, made by `npm run backup -- init`. The owner keeps it written down (BAK-5);
 * - `work/`: the latest dump and what it holds, sent to restic each time;
 * - `restore-check/`: used by the weekly restore test, emptied after it.
 */
export interface BackupSettings {
  /** JCOMS_BACKUP_DIR. */
  dir: string;
  /** restic.exe (JCOMS_RESTIC). */
  restic: string;
  /** The folder with pg_dump and pg_restore (JCOMS_PG_BIN). */
  pgBin: string;
  databaseUrl: string;
  /** The shop certificates (JCOMS_TLS_DIR), copied into each backup when set. */
  tlsDir?: string;
}

export const backupPaths = (s: Pick<BackupSettings, 'dir'>) => ({
  repo: join(s.dir, 'repo'),
  password: join(s.dir, 'password.txt'),
  work: join(s.dir, 'work'),
  restoreCheck: join(s.dir, 'restore-check'),
});

/** Set up: the repository and its password are there (`npm run backup -- init`). */
export const isSetUp = (s: BackupSettings) => existsSync(join(backupPaths(s).repo, 'config')) && existsSync(backupPaths(s).password);

/** The tables that hold the shop's records, counted in each backup and checked after a restore. */
const TABLES = ['staff', 'customers', 'karigars', 'orders', 'order_items', 'payments', 'order_history', 'photos', 'settings', 'metals', 'metal_rates'] as const;
export type Census = Record<(typeof TABLES)[number], number> & { paymentsTotal: string };

/** What a backup holds, saved beside the dump (`manifest.json`). */
export interface Manifest {
  madeAt: string;
  version: string;
  migrations: string[];
  census: Census;
}

export interface BackupResult {
  snapshot: string;
  census: Census;
  /** Bytes the repository grew by. */
  added: number;
}

export class BackupError extends Error {}

const DUMP = 'jcoms.dump';
const MANIFEST = 'manifest.json';

async function census(db: Kysely<Database> | Kysely<unknown>): Promise<Census> {
  const counts = TABLES.map((t) => `(SELECT count(*) FROM ${t})::int AS ${t}`).join(', ');
  const row = (await sql.raw<Census>(`SELECT ${counts}, (SELECT coalesce(sum(amount), 0) FROM payments)::text AS "paymentsTotal"`).execute(db)).rows[0]!;
  return row;
}

/** The PostgreSQL tools take the connection from the environment, so the password is not on their command line. */
function pgEnv(url: string): NodeJS.ProcessEnv {
  const u = new URL(url);
  return {
    ...process.env,
    PGHOST: u.hostname,
    PGPORT: u.port || '5432',
    PGUSER: decodeURIComponent(u.username),
    PGPASSWORD: decodeURIComponent(u.password),
    PGDATABASE: decodeURIComponent(u.pathname.slice(1)),
  };
}

/** A tool's own words for what went wrong: the last lines it wrote, not the whole command. */
function failure(what: string, error: unknown): BackupError {
  const e = error as { stderr?: string; code?: unknown; message?: string };
  const said = (e.stderr ?? '').trim().split(/\r?\n/).filter(Boolean).slice(-2).join(' ');
  const why = said || (e.code === 'ENOENT' ? 'the program was not found' : (e.message ?? String(error)));
  return new BackupError(`${what} failed: ${why}`.slice(0, 500));
}

async function tool(what: string, file: string, args: string[], env: NodeJS.ProcessEnv): Promise<string> {
  try {
    const { stdout } = await execFileAsync(file, args, { env, windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
    return stdout;
  } catch (error) {
    throw failure(what, error);
  }
}

const pgTool = (s: BackupSettings, name: 'pg_dump' | 'pg_restore') => join(s.pgBin, process.platform === 'win32' ? `${name}.exe` : name);

export function restic(s: BackupSettings, args: string[]): Promise<string> {
  const { repo, password } = backupPaths(s);
  return tool('restic', s.restic, [...args, '--no-cache'], { ...process.env, RESTIC_REPOSITORY: repo, RESTIC_PASSWORD_FILE: password });
}

/**
 * One backup: dump the database and count its records from the same moment (pg_dump uses the
 * snapshot of a read-only transaction held open meanwhile), then hand the dump, the counts and
 * the certificates to restic. The dump is uncompressed so restic only stores what changed.
 */
export async function runBackup(db: Kysely<Database>, s: BackupSettings, version: string): Promise<BackupResult> {
  if (!isSetUp(s)) throw new BackupError('Backups are not set up on this PC. Run: npm run backup -- init');
  const { work } = backupPaths(s);
  mkdirSync(work, { recursive: true });
  const part = join(work, `${DUMP}.part`);
  rmSync(part, { force: true });

  const manifest = await db
    .transaction()
    .setIsolationLevel('repeatable read')
    .setAccessMode('read only')
    .execute(async (tx) => {
      const snapshot = (await sql<{ id: string }>`SELECT pg_export_snapshot() AS id`.execute(tx)).rows[0]!.id;
      const counted = await census(tx as unknown as Kysely<Database>);
      const migrations = (await sql<{ name: string }>`SELECT name FROM kysely_migration ORDER BY name`.execute(tx)).rows.map((r) => r.name);
      await tool('pg_dump', pgTool(s, 'pg_dump'), ['--format=custom', '--compress=0', `--snapshot=${snapshot}`, `--file=${part}`], pgEnv(s.databaseUrl));
      return { madeAt: new Date().toISOString(), version, migrations, census: counted } satisfies Manifest;
    });

  // Only a finished dump replaces the last one.
  renameSync(part, join(work, DUMP));
  writeFileSync(join(work, MANIFEST), `${JSON.stringify(manifest, null, 2)}\n`);
  if (s.tlsDir && existsSync(s.tlsDir)) cpSync(s.tlsDir, join(work, 'tls'), { recursive: true, force: true });

  const out = await restic(s, ['backup', work, '--host', 'jcoms', '--tag', 'jcoms', '--json']);
  const summary = out
    .split(/\r?\n/)
    .filter((line) => line.startsWith('{'))
    .map((line) => JSON.parse(line) as { message_type?: string; snapshot_id?: string; data_added?: number })
    .find((m) => m.message_type === 'summary');
  if (!summary?.snapshot_id) throw new BackupError('restic finished without saying which copy it made');
  return { snapshot: summary.snapshot_id, census: manifest.census, added: summary.data_added ?? 0 };
}

/** The spare database the weekly test restores into: the shop's database name + `_restore_check`. */
export function spareDatabaseUrl(databaseUrl: string): string {
  const u = new URL(databaseUrl);
  u.pathname = `/${decodeURIComponent(u.pathname.slice(1))}_restore_check`;
  return u.toString();
}

/**
 * Deletes a folder, even one whose restored files kept Windows permissions from the PC they were
 * backed up on: as their owner we may reset those first.
 */
export function removeFolder(path: string): void {
  try {
    rmSync(path, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
  } catch (error) {
    if (process.platform !== 'win32') throw error;
    spawnSync('icacls', [path, '/reset', '/T', '/C', '/Q'], { windowsHide: true, stdio: 'ignore' });
    rmSync(path, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
  }
}

/** restic's name for a folder on Windows: C:\JCOMS\data → /C/JCOMS/data. */
const resticPath = (path: string) => path.replace(/^([A-Za-z]):/, '/$1').replace(/\\/g, '/');

/** Finds the folder a backup's files were restored into. */
function findRestored(root: string): string | undefined {
  for (const name of readdirSync(root)) {
    const path = join(root, name);
    if (name === MANIFEST && existsSync(join(root, DUMP))) return root;
    if (statSync(path).isDirectory()) {
      const found = findRestored(path);
      if (found) return found;
    }
  }
  return undefined;
}

/** Restores a copy's files (`latest` or a snapshot id) into `target`, and says where they landed. */
export async function restoreFiles(s: BackupSettings, snapshot: string, target: string): Promise<{ folder: string; manifest: Manifest }> {
  removeFolder(target);
  mkdirSync(target, { recursive: true });
  // Only the backed-up folder itself, not the folders above it on the PC it came from.
  const found = JSON.parse(await restic(s, ['snapshots', snapshot, ...(snapshot === 'latest' ? ['--host', 'jcoms'] : []), '--json'])) as { id: string; paths: string[] }[];
  const copy = found.at(-1);
  if (!copy?.paths[0]) throw new BackupError(`There is no copy called ${snapshot}`);
  await restic(s, ['restore', `${copy.id}:${resticPath(copy.paths[0])}`, '--target', target]);
  const folder = findRestored(target);
  if (!folder) throw new BackupError('The copy has no database dump in it');
  return { folder, manifest: JSON.parse(readFileSync(join(folder, MANIFEST), 'utf8')) as Manifest };
}

/** Loads a restored dump into an empty database (pg_restore), as the shop's own user. */
export function loadDump(s: BackupSettings, folder: string, databaseUrl: string): Promise<string> {
  return tool('pg_restore', pgTool(s, 'pg_restore'), ['--no-owner', '--no-acl', '--exit-on-error', `--dbname=${new URL(databaseUrl).pathname.slice(1)}`, join(folder, DUMP)], pgEnv(databaseUrl));
}

/** Counts the records in another database, e.g. one just restored. */
export async function censusOf(databaseUrl: string): Promise<{ census: Census; migrations: string[] }> {
  const other = createDb(databaseUrl);
  try {
    const migrations = (await sql<{ name: string }>`SELECT name FROM kysely_migration ORDER BY name`.execute(other)).rows.map((r) => r.name);
    return { census: await census(other), migrations };
  } finally {
    await other.destroy();
  }
}

/** The differences between what a backup held and what came back, in words; empty when they match. */
export function compareCensus(expected: Manifest, got: { census: Census; migrations: string[] }): string[] {
  const differences: string[] = [];
  for (const [key, value] of Object.entries(expected.census)) {
    const back = got.census[key as keyof Census];
    if (String(back) !== String(value)) differences.push(`${key}: ${value} in the copy, ${back} restored`);
  }
  if (expected.migrations.join() !== got.migrations.join()) differences.push('the database version differs');
  return differences;
}

/**
 * The weekly restore test (BAK-3): restic checks the repository, the latest copy is restored
 * into the spare database and its records are counted against what the backup held.
 * Old copies are thinned out first: every hour for 2 days, every day for 2 months, every week
 * for a year, then every month.
 */
export async function checkRestore(s: BackupSettings): Promise<{ snapshot: string; census: Census }> {
  if (!isSetUp(s)) throw new BackupError('Backups are not set up on this PC. Run: npm run backup -- init');
  await restic(s, ['forget', '--host', 'jcoms', '--keep-hourly', '48', '--keep-daily', '60', '--keep-weekly', '52', '--keep-monthly', '120', '--prune']);
  await restic(s, ['check']);
  const latest = JSON.parse(await restic(s, ['snapshots', 'latest', '--host', 'jcoms', '--json'])) as { short_id: string }[];
  if (!latest[0]) throw new BackupError('There is no copy to test yet');

  const spare = spareDatabaseUrl(s.databaseUrl);
  if (!new URL(spare).pathname.endsWith('_restore_check')) throw new BackupError('Refusing to use that database for the restore test');
  const { restoreCheck } = backupPaths(s);
  try {
    const { folder, manifest } = await restoreFiles(s, latest[0].short_id, restoreCheck);
    const db = createDb(spare);
    try {
      // The spare database is emptied each time; it never holds anything else.
      await sql`DROP SCHEMA IF EXISTS public CASCADE`.execute(db);
      await sql`CREATE SCHEMA public`.execute(db);
    } catch (error) {
      throw new BackupError(`Could not empty the spare database for the restore test: ${(error as Error).message}`);
    } finally {
      await db.destroy();
    }
    await loadDump(s, folder, spare);
    const differences = compareCensus(manifest, await censusOf(spare));
    if (differences.length) throw new BackupError(`The restored copy does not match: ${differences.join('; ')}`);
    return { snapshot: latest[0].short_id, census: manifest.census };
  } finally {
    // The restored files include the shop certificate's key: never leave them lying about.
    removeFolder(restoreCheck);
  }
}
