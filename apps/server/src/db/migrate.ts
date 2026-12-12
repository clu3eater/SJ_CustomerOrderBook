import type { Kysely } from 'kysely';
import { Migrator, type Migration, type MigrationResult } from 'kysely/migration';
import * as initial from './migrations/0001-initial';

/**
 * Every migration, in order. Listed here rather than read from a folder so the
 * shop build has nothing to find on disk. Names sort in run order.
 */
const migrations: Record<string, Migration> = {
  '0001-initial': initial,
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
