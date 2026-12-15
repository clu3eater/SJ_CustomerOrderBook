import { sql, type Kysely } from 'kysely';

/**
 * Notes on an order (STA-7, D44): what the customer said when called, and the day they said
 * they'd come. Kept as order history lines of their own kind, so they are insert-only like the
 * rest of the history, with who and when.
 */
const statements = [
  `ALTER TABLE order_history DROP CONSTRAINT order_history_kind_check`,
  `ALTER TABLE order_history ADD CONSTRAINT order_history_kind_check
    CHECK (kind IN ('created', 'step', 'edited', 'payment', 'payment_undone', 'note'))`,
];

export async function up(db: Kysely<unknown>): Promise<void> {
  for (const statement of statements) await sql.raw(statement).execute(db);
}
