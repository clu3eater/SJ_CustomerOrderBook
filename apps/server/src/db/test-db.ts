import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { sql, type Kysely } from 'kysely';
import { createDb } from './connect';
import { migrateToLatest } from './migrate';
import type { Database } from './schema';

const DEV_ENV = resolve(import.meta.dirname, '../../../../data/dev.env');

/**
 * The test database URL, or undefined when this PC has no development database
 * (then database tests are skipped, not failed). On the laptop it comes from
 * data/dev.env, written by `npm run db:setup`.
 */
export function testDatabaseUrl(): string | undefined {
  if (!process.env.JCOMS_TEST_DATABASE_URL && existsSync(DEV_ENV)) process.loadEnvFile(DEV_ENV);
  return process.env.JCOMS_TEST_DATABASE_URL;
}

/** A fresh, fully migrated test database. Refuses any database not named *_test. */
export async function freshTestDb(url: string): Promise<Kysely<Database>> {
  const name = new URL(url).pathname.slice(1);
  if (!name.endsWith('_test')) throw new Error(`Refusing to wipe "${name}": test databases must end in _test`);
  const db = createDb(url, 2);
  try {
    await sql`SELECT 1`.execute(db);
  } catch (error) {
    await db.destroy();
    throw new Error('Cannot reach the development database. Start it with: npm run db:start', { cause: error });
  }
  await sql`DROP SCHEMA public CASCADE`.execute(db);
  await sql`CREATE SCHEMA public`.execute(db);
  await migrateToLatest(db);
  return db;
}
