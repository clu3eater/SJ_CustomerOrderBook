import { sql, type Kysely } from 'kysely';
import { PAYMENT_METHODS, STEPS } from '@jcoms/domain';

/**
 * The first schema (PRD §10). Kept plain on purpose: one row per thing the shop
 * talks about, plus two insert-only tables (payments, order history) whose rules
 * PostgreSQL itself enforces, so no bug in the app can break them.
 *
 * Never edit a migration that has run at the shop; add a new one instead.
 */
const list = (values: readonly string[]) => values.map((v) => `'${v}'`).join(', ');
// The item list as it was when this ran; 0007 replaced the check with any name (D38).
const FIRST_CATEGORIES = ['Ring', 'Chain', 'Necklace', 'Bangles', 'Earrings', 'Mangalsutra', 'Bracelet', 'Pendant', 'Anklet', 'Other'];
// The metal list as it was when this ran; 0008 made it the owner's list of metal types (D39).
const FIRST_METALS = ['g24', 'g22', 'g18', 'silver'];
const STATUSES = list([...STEPS, 'on_hold', 'cancelled']);
const OPEN_STEPS = list(STEPS.filter((s) => s !== 'delivered'));

const statements = [
  `CREATE TABLE staff (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name text NOT NULL CHECK (btrim(name) <> ''),
    role text NOT NULL CHECK (role IN ('owner', 'staff')),
    pin_hash text NOT NULL,
    failed_pins smallint NOT NULL DEFAULT 0,
    locked_until timestamptz,
    active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  // Names are what people tap to sign in, so two active staff can't share one.
  `CREATE UNIQUE INDEX staff_active_name_key ON staff (lower(name)) WHERE active`,

  `CREATE TABLE sessions (
    token_hash text PRIMARY KEY,
    staff_id integer NOT NULL REFERENCES staff (id),
    created_at timestamptz NOT NULL DEFAULT now(),
    last_seen_at timestamptz NOT NULL DEFAULT now(),
    ended_at timestamptz
  )`,
  `CREATE INDEX sessions_staff_idx ON sessions (staff_id)`,

  `CREATE TABLE customers (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name text NOT NULL CHECK (btrim(name) <> ''),
    mobile text NOT NULL CHECK (mobile ~ '^[6-9][0-9]{9}$'), -- as normaliseMobile() in @jcoms/domain
    notes text NOT NULL DEFAULT '',
    created_by integer NOT NULL REFERENCES staff (id),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  // Not unique: families share a number (CUS-3).
  `CREATE INDEX customers_mobile_idx ON customers (mobile)`,

  `CREATE TABLE karigars (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name text NOT NULL CHECK (btrim(name) <> ''),
    phone text NOT NULL DEFAULT '',
    active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,

  // Order numbers start at 1001 so they never look like a paper-book page number.
  `CREATE SEQUENCE order_no_seq START 1001`,
  `CREATE TABLE orders (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_no integer NOT NULL UNIQUE DEFAULT nextval('order_no_seq'),
    customer_id integer NOT NULL REFERENCES customers (id),
    karigar_id integer REFERENCES karigars (id),
    status text NOT NULL DEFAULT 'booked' CHECK (status IN (${STATUSES})),
    previous_step text CHECK (previous_step IN (${OPEN_STEPS})),
    booked_on date NOT NULL,
    delivery_date date NOT NULL,
    urgent boolean NOT NULL DEFAULT false,
    notes text NOT NULL DEFAULT '',
    estimate numeric(12, 2) NOT NULL DEFAULT 0 CHECK (estimate >= 0),
    final_amount numeric(12, 2) CHECK (final_amount >= 0),
    from_paper_book boolean NOT NULL DEFAULT false,
    created_by integer NOT NULL REFERENCES staff (id),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT orders_previous_step_when_paused
      CHECK ((status IN ('on_hold', 'cancelled')) = (previous_step IS NOT NULL)),
    CONSTRAINT orders_karigar_when_with_karigar
      CHECK (status <> 'with_karigar' OR karigar_id IS NOT NULL)
  )`,
  `ALTER SEQUENCE order_no_seq OWNED BY orders.order_no`,
  `CREATE INDEX orders_open_delivery_idx ON orders (delivery_date) WHERE status NOT IN ('delivered', 'cancelled')`,
  `CREATE INDEX orders_customer_idx ON orders (customer_id)`,
  `CREATE INDEX orders_karigar_idx ON orders (karigar_id) WHERE karigar_id IS NOT NULL`,

  `CREATE TABLE order_items (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id integer NOT NULL REFERENCES orders (id),
    position smallint NOT NULL CHECK (position >= 1),
    category text NOT NULL CHECK (category IN (${list(FIRST_CATEGORIES)})),
    metal text NOT NULL CHECK (metal IN (${list(FIRST_METALS)})),
    weight_g numeric(9, 3) CHECK (weight_g > 0),
    size text NOT NULL DEFAULT '',
    notes text NOT NULL DEFAULT '',
    UNIQUE (order_id, position)
  )`,

  // Insert-only. Money given back and undo entries are negative amounts.
  `CREATE TABLE payments (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id integer NOT NULL REFERENCES orders (id),
    amount numeric(12, 2) NOT NULL CHECK (amount <> 0),
    method text NOT NULL CHECK (method IN (${list(PAYMENT_METHODS.map((m) => m.id))})),
    reference text NOT NULL DEFAULT '',
    received_on date NOT NULL,
    before_go_live boolean NOT NULL DEFAULT false,
    reverses_payment_id integer UNIQUE REFERENCES payments (id),
    created_by integer NOT NULL REFERENCES staff (id),
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX payments_order_idx ON payments (order_id)`,

  // Insert-only. Step changes are rows with kind 'step'.
  `CREATE TABLE order_history (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id integer NOT NULL REFERENCES orders (id),
    kind text NOT NULL CHECK (kind IN ('created', 'step', 'edited', 'payment', 'payment_undone')),
    from_status text CHECK (from_status IN (${STATUSES})),
    to_status text CHECK (to_status IN (${STATUSES})),
    details jsonb NOT NULL DEFAULT '{}',
    staff_id integer NOT NULL REFERENCES staff (id),
    at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT order_history_step_has_statuses
      CHECK (kind <> 'step' OR (from_status IS NOT NULL AND to_status IS NOT NULL))
  )`,
  `CREATE INDEX order_history_order_idx ON order_history (order_id, id)`,

  // A save sent twice (double tap, slow Wi-Fi) carries the same key and gets the first answer back.
  `CREATE TABLE idempotency_keys (
    key uuid PRIMARY KEY,
    staff_id integer NOT NULL REFERENCES staff (id),
    request_hash text NOT NULL,
    status_code smallint NOT NULL,
    response jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,

  `CREATE FUNCTION jcoms_insert_only() RETURNS trigger LANGUAGE plpgsql AS $$
  BEGIN
    RAISE EXCEPTION 'Rows in % are never changed or deleted', TG_TABLE_NAME USING ERRCODE = 'JC001';
  END
  $$`,
  `CREATE TRIGGER payments_insert_only BEFORE UPDATE OR DELETE ON payments
    FOR EACH ROW EXECUTE FUNCTION jcoms_insert_only()`,
  `CREATE TRIGGER payments_no_truncate BEFORE TRUNCATE ON payments
    FOR EACH STATEMENT EXECUTE FUNCTION jcoms_insert_only()`,
  `CREATE TRIGGER order_history_insert_only BEFORE UPDATE OR DELETE ON order_history
    FOR EACH ROW EXECUTE FUNCTION jcoms_insert_only()`,
  `CREATE TRIGGER order_history_no_truncate BEFORE TRUNCATE ON order_history
    FOR EACH STATEMENT EXECUTE FUNCTION jcoms_insert_only()`,

  // An undo must reverse the original exactly, on the same order. UNIQUE above stops a second undo.
  `CREATE FUNCTION jcoms_check_payment_undo() RETURNS trigger LANGUAGE plpgsql AS $$
  DECLARE
    original payments%ROWTYPE;
  BEGIN
    IF NEW.reverses_payment_id IS NULL THEN
      RETURN NEW;
    END IF;
    SELECT * INTO original FROM payments WHERE id = NEW.reverses_payment_id;
    IF NOT FOUND THEN
      RETURN NEW; -- the foreign key reports it
    END IF;
    IF original.reverses_payment_id IS NOT NULL THEN
      RAISE EXCEPTION 'An undo can''t itself be undone; enter the payment again instead' USING ERRCODE = 'JC002';
    END IF;
    IF original.order_id <> NEW.order_id OR NEW.amount <> -original.amount OR NEW.method <> original.method THEN
      RAISE EXCEPTION 'An undo must reverse the original payment exactly' USING ERRCODE = 'JC002';
    END IF;
    RETURN NEW;
  END
  $$`,
  `CREATE TRIGGER payments_check_undo BEFORE INSERT ON payments
    FOR EACH ROW EXECUTE FUNCTION jcoms_check_payment_undo()`,
];

export async function up(db: Kysely<unknown>): Promise<void> {
  // One statement at a time: the driver's prepared statements take only one each.
  for (const statement of statements) await sql.raw(statement).execute(db);
}
