import { sql, type Kysely } from 'kysely';

/**
 * Every backup and weekly restore test (BAK-1…4), so the owner's Today can say "Backups OK"
 * with the time of the last copy, or warn. The copies themselves are in the restic
 * repository on the shop PC (D34), not here.
 */
const statements = [
  `CREATE TABLE backup_runs (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    kind text NOT NULL CHECK (kind IN ('backup', 'restore_check')),
    reason text NOT NULL CHECK (reason IN ('start', 'hourly', 'stop', 'owner', 'weekly', 'command')),
    started_at timestamptz NOT NULL,
    finished_at timestamptz NOT NULL,
    ok boolean NOT NULL,
    message text NOT NULL DEFAULT '',
    snapshot text,
    details jsonb NOT NULL DEFAULT '{}'
  )`,
  `CREATE INDEX backup_runs_latest_idx ON backup_runs (kind, finished_at DESC)`,
];

export async function up(db: Kysely<unknown>): Promise<void> {
  for (const statement of statements) await sql.raw(statement).execute(db);
}
