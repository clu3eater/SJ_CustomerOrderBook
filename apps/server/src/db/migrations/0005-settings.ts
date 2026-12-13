import { sql, type Kysely } from 'kysely';

/**
 * Shop settings the owner changes in Settings, one row per setting. The first is
 * `paper_book` (MIG-1): while it is on, New order is used to enter the open orders
 * from the paper book before go-live.
 */
const statements = [
  `CREATE TABLE settings (
    key text PRIMARY KEY,
    value jsonb NOT NULL,
    updated_by integer NOT NULL REFERENCES staff (id),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
];

export async function up(db: Kysely<unknown>): Promise<void> {
  for (const statement of statements) await sql.raw(statement).execute(db);
}
