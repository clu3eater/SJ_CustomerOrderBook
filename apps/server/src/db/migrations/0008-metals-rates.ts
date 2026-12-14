import { sql, type Kysely } from 'kysely';
import { RATE_UNITS, STARTING_METALS } from '@jcoms/domain';

/**
 * Metal types and daily rates (D39, RATE-1…4).
 *
 * - `metals`: the owner's list of metal types, each with the unit its rate is written in. It starts
 *   with the four of the first fixed list, under the same ids, so saved items keep their metal.
 *   Metal types are hidden, never deleted, because orders keep them.
 * - `metal_rates`: today's rate, typed in by staff each morning. Insert-only (`JC001`): a
 *   correction is a new entry, and the latest one for the day counts. Each keeps its unit, so
 *   a unit changed later never changes what an old rate meant.
 * - `order_items.rate` and `rate_unit`: the rate an item was booked at, only recorded.
 */
const list = (values: readonly string[]) => values.map((v) => `'${v}'`).join(', ');
const UNITS = list(RATE_UNITS.map((u) => u.id));
// The first metals, as they were when this ran.
const SEED = STARTING_METALS.map((m, i) => `('${m.id}', '${m.name}', '${m.unit}', ${i + 1})`).join(', ');

const statements = [
  `CREATE SEQUENCE metal_ids START WITH ${STARTING_METALS.length + 1}`,
  `CREATE TABLE metals (
    id text PRIMARY KEY DEFAULT ('m' || nextval('metal_ids')),
    name text NOT NULL CHECK (btrim(name) <> '' AND length(name) <= 30),
    unit text NOT NULL CHECK (unit IN (${UNITS})),
    position smallint NOT NULL,
    hidden boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  // Staff pick by name, so two metal types can't share one, hidden or not.
  `CREATE UNIQUE INDEX metals_name_key ON metals (lower(name))`,
  `INSERT INTO metals (id, name, unit, position) VALUES ${SEED}`,

  `ALTER TABLE order_items DROP CONSTRAINT order_items_metal_check`,
  `ALTER TABLE order_items ADD CONSTRAINT order_items_metal_fkey FOREIGN KEY (metal) REFERENCES metals (id)`,
  `ALTER TABLE order_items
    ADD COLUMN rate numeric(12, 2) CHECK (rate > 0),
    ADD COLUMN rate_unit text CHECK (rate_unit IN (${UNITS})),
    ADD CONSTRAINT order_items_rate_with_unit CHECK ((rate IS NULL) = (rate_unit IS NULL))`,

  `CREATE TABLE metal_rates (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    metal text NOT NULL REFERENCES metals (id),
    rate numeric(12, 2) NOT NULL CHECK (rate > 0),
    unit text NOT NULL CHECK (unit IN (${UNITS})),
    rate_date date NOT NULL,
    set_by integer NOT NULL REFERENCES staff (id),
    set_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX metal_rates_latest_idx ON metal_rates (metal, rate_date DESC, id DESC)`,
  `CREATE TRIGGER metal_rates_insert_only BEFORE UPDATE OR DELETE ON metal_rates
    FOR EACH ROW EXECUTE FUNCTION jcoms_insert_only()`,
  `CREATE TRIGGER metal_rates_no_truncate BEFORE TRUNCATE ON metal_rates
    FOR EACH STATEMENT EXECUTE FUNCTION jcoms_insert_only()`,
];

export async function up(db: Kysely<unknown>): Promise<void> {
  for (const statement of statements) await sql.raw(statement).execute(db);
}
