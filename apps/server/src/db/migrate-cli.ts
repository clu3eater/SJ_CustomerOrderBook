// npm run db:migrate — brings the database named in JCOMS_DATABASE_URL up to date.
import { createDb } from './connect';
import { migrateToLatest } from './migrate';

const url = process.env.JCOMS_DATABASE_URL;
if (!url) {
  console.error('JCOMS_DATABASE_URL is not set. On the laptop, run `npm run db:setup` first.');
  process.exit(1);
}

const db = createDb(url, 1);
try {
  const results = await migrateToLatest(db);
  if (results.length === 0) console.log('✓ Database already up to date');
  for (const r of results) console.log(`✓ ${r.migrationName}`);
} catch (error) {
  console.error(`✗ ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  await db.destroy();
}
