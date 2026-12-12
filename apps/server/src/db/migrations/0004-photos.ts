import { sql, type Kysely } from 'kysely';

/**
 * Item photos (ORD-2, D32): one per item, kept in the database so the one backup holds them.
 * The iPad shrinks a photo before sending it, so each is about 300 KB; 3 MB is the most allowed.
 *
 * A photo is sent while the order is being typed and joins its item when the order is saved.
 * Until then it has no item; ones never used are cleared after a day. Removing an item removes its photo.
 */
const statements = [
  `CREATE TABLE photos (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_item_id integer UNIQUE REFERENCES order_items (id) ON DELETE CASCADE,
    content_type text NOT NULL CHECK (content_type = 'image/jpeg'),
    bytes bytea NOT NULL CHECK (octet_length(bytes) BETWEEN 1 AND 3145728),
    created_by integer NOT NULL REFERENCES staff (id),
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX photos_unused_idx ON photos (created_at) WHERE order_item_id IS NULL`,
];

export async function up(db: Kysely<unknown>): Promise<void> {
  for (const statement of statements) await sql.raw(statement).execute(db);
}
