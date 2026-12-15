import type { Kysely } from 'kysely';
import { Migrator, type Migration, type MigrationResult } from 'kysely/migration';
import * as initial from './migrations/0001-initial';
import * as orderNumbers from './migrations/0002-order-numbers';
import * as karigarNames from './migrations/0003-karigar-names';
import * as photos from './migrations/0004-photos';
import * as settings from './migrations/0005-settings';
import * as backupRuns from './migrations/0006-backup-runs';
import * as itemNames from './migrations/0007-item-names';
import * as metalsRates from './migrations/0008-metals-rates';
import * as salesperson from './migrations/0009-salesperson';
import * as orderNotes from './migrations/0010-order-notes';

/**
 * Every migration, in order. Listed here rather than read from a folder so the
 * shop build has nothing to find on disk. Names sort in run order.
 */
const migrations: Record<string, Migration> = {
  '0001-initial': initial,
  '0002-order-numbers': orderNumbers,
  '0003-karigar-names': karigarNames,
  '0004-photos': photos,
  '0005-settings': settings,
  '0006-backup-runs': backupRuns,
  '0007-item-names': itemNames,
  '0008-metals-rates': metalsRates,
  '0009-salesperson': salesperson,
  '0010-order-notes': orderNotes,
};

/** Brings the database up to date. Each migration runs in its own transaction. */
export async function migrateToLatest(db: Kysely<any>): Promise<MigrationResult[]> {
  const migrator = new Migrator({ db, provider: { getMigrations: async () => migrations } });
  const { error, results = [] } = await migrator.migrateToLatest();
  if (error) {
    const failed = results.find((r) => r.status === 'Error')?.migrationName ?? 'a migration';
    throw new Error(`Database update failed at ${failed}: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
  return results;
}

/** Names of migrations not yet run on this database. The server refuses to start while any are left. */
export async function pendingMigrations(db: Kysely<any>): Promise<string[]> {
  const migrator = new Migrator({ db, provider: { getMigrations: async () => migrations } });
  return (await migrator.getMigrations()).filter((m) => !m.executedAt).map((m) => m.name);
}
