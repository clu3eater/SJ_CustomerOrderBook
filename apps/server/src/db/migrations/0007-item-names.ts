import { sql, type Kysely } from 'kysely';

/**
 * What an item is (ORD-2) is no longer a fixed list (D38): staff pick from the list or type a
 * new name, and every name used on an order joins the list. Only an empty or too long name is
 * refused (the same 30 letters as `orderItemSchema` in @jcoms/domain).
 */
const statements = [
  `ALTER TABLE order_items DROP CONSTRAINT order_items_category_check`,
  `ALTER TABLE order_items ADD CONSTRAINT order_items_category_check CHECK (btrim(category) <> '' AND length(category) <= 30)`,
];

export async function up(db: Kysely<unknown>): Promise<void> {
  for (const statement of statements) await sql.raw(statement).execute(db);
}
