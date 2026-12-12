import { Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import type { Database } from './schema';

const DATE_OID = 1082;

/**
 * Keep DATE as the plain 'YYYY-MM-DD' text. The default turns it into a JS Date at
 * local midnight, which can shift the shop's date by a day. NUMERIC already stays a
 * string by default, so money and weights never pass through a float.
 */
const types = {
  getTypeParser: ((oid: number, format?: 'text' | 'binary') =>
    oid === DATE_OID ? (value: string) => value : pg.types.getTypeParser(oid, format)) as typeof pg.types.getTypeParser,
};

export function createDb(connectionString: string, maxConnections = 10): Kysely<Database> {
  const pool = new pg.Pool({ connectionString, max: maxConnections, types });
  return new Kysely<Database>({ dialect: new PostgresDialect({ pool }) });
}
