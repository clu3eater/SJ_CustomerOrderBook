import { sql, type Kysely } from 'kysely';

/**
 * The salesperson on each order (ORD-8, D42): the staff member who sold it, picked on New order
 * and changeable in Edit details. Orders saved before this were sold by whoever entered them.
 * An order inserted without one gets whoever entered it, so the column is always filled.
 */
const statements = [
  `ALTER TABLE orders ADD COLUMN salesperson_id integer REFERENCES staff (id)`,
  `UPDATE orders SET salesperson_id = created_by`,
  `CREATE FUNCTION jcoms_default_salesperson() RETURNS trigger LANGUAGE plpgsql AS $$
  BEGIN
    IF NEW.salesperson_id IS NULL THEN
      NEW.salesperson_id := NEW.created_by;
    END IF;
    RETURN NEW;
  END
  $$`,
  `CREATE TRIGGER orders_default_salesperson BEFORE INSERT ON orders
    FOR EACH ROW EXECUTE FUNCTION jcoms_default_salesperson()`,
  // Checked after the trigger has filled it in.
  `ALTER TABLE orders ALTER COLUMN salesperson_id SET NOT NULL`,
];

export async function up(db: Kysely<unknown>): Promise<void> {
  for (const statement of statements) await sql.raw(statement).execute(db);
}
