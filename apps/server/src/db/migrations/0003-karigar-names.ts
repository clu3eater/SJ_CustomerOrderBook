import { sql, type Kysely } from 'kysely';

/**
 * Two karigars on the list with the same name would be confused on every order (KAR-1),
 * like staff names in 0001. Removed karigars don't count: their name can be used again.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql.raw(`CREATE UNIQUE INDEX karigars_active_name_key ON karigars (lower(name)) WHERE active`).execute(db);
}
