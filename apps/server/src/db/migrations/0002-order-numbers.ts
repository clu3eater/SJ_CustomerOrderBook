import { sql, type Kysely } from 'kysely';

/**
 * Order numbers with no gaps (ORD-7, D30).
 *
 * 0001 numbered orders from a PostgreSQL sequence, which skips numbers after a failed
 * save and jumps up to 32 after a power cut (seen in the M0 laptop checks). An owner could
 * read a gap as deleted orders. Now a counter row is moved on inside the same transaction
 * as the new order: if the save fails or the power goes, the counter goes back with it.
 * Saves of new orders wait for each other for a moment, which is nothing at ~10 a day.
 */
const statements = [
  `CREATE TABLE counters (
    name text PRIMARY KEY,
    value integer NOT NULL
  )`,
  // Carry on from any orders already there (development databases); the shop starts at 1001.
  `INSERT INTO counters (name, value) SELECT 'order_no', greatest(1000, coalesce(max(order_no), 1000)) FROM orders`,

  `CREATE FUNCTION jcoms_next_order_no() RETURNS trigger LANGUAGE plpgsql AS $$
  BEGIN
    UPDATE counters SET value = value + 1 WHERE name = 'order_no' RETURNING value INTO NEW.order_no;
    IF NEW.order_no IS NULL THEN
      RAISE EXCEPTION 'The order number counter is missing';
    END IF;
    RETURN NEW;
  END
  $$`,
  // Whatever the insert says, the number comes from the counter.
  `CREATE TRIGGER orders_number BEFORE INSERT ON orders
    FOR EACH ROW EXECUTE FUNCTION jcoms_next_order_no()`,

  `CREATE FUNCTION jcoms_order_no_fixed() RETURNS trigger LANGUAGE plpgsql AS $$
  BEGIN
    RAISE EXCEPTION 'An order keeps its number' USING ERRCODE = 'JC003';
  END
  $$`,
  `CREATE TRIGGER orders_number_fixed BEFORE UPDATE OF order_no ON orders
    FOR EACH ROW WHEN (NEW.order_no IS DISTINCT FROM OLD.order_no) EXECUTE FUNCTION jcoms_order_no_fixed()`,

  `ALTER TABLE orders ALTER COLUMN order_no DROP DEFAULT`,
  `DROP SEQUENCE order_no_seq`,
];

export async function up(db: Kysely<unknown>): Promise<void> {
  for (const statement of statements) await sql.raw(statement).execute(db);
}
