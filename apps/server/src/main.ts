import { setTimeout as delay } from 'node:timers/promises';
import { sql, type Kysely } from 'kysely';
import { buildApp } from './app';
import { Backups } from './backup/backups';
import { loadConfig } from './config';
import { createDb } from './db/connect';
import { pendingMigrations } from './db/migrate';
import { forgetUnusedPhotos } from './orders/photos';
import { forgetOldSaveKeys } from './saves';
import type { Database } from './db/schema';
import { ensureCertificates, localServerNames } from './tls/certificates';

const config = loadConfig(process.env);

// HTTPS with the shop's own certificate, made or renewed here if needed.
const certificates = config.tlsDir
  ? await ensureCertificates(config.tlsDir, localServerNames(config.tlsIps))
  : undefined;

/**
 * The database, once it answers. At the shop the server may start a moment before PostgreSQL
 * is ready, so it waits up to a minute; after that it stops and the service restarts it.
 */
async function openDatabase(url: string): Promise<Kysely<Database>> {
  const db = createDb(url);
  for (let attempt = 1; ; attempt++) {
    try {
      await sql`SELECT 1`.execute(db);
      break;
    } catch (error) {
      if (attempt >= 30) {
        await db.destroy();
        throw new Error('Cannot reach the database. On the laptop: npm run db:start', { cause: error });
      }
      await delay(2000);
    }
  }
  const pending = await pendingMigrations(db);
  if (pending.length) {
    await db.destroy();
    throw new Error(`The database needs updating (${pending.join(', ')}). On the laptop: npm run db:migrate`);
  }
  return db;
}

const db = config.databaseUrl ? await openDatabase(config.databaseUrl) : undefined;

// Backups (BAK-1…4): off on a PC without JCOMS_BACKUP_DIR, JCOMS_RESTIC and JCOMS_PG_BIN.
const backups =
  db &&
  new Backups(db, config.backup && config.databaseUrl ? { ...config.backup, databaseUrl: config.databaseUrl, tlsDir: config.tlsDir } : undefined, {
    version: config.version,
    log: { info: (o, m) => app.log.info(o, m), error: (o, m) => app.log.error(o, m) },
    // Serving the built screens means running like the shop, where backups must be set up.
    expected: Boolean(config.webDir),
  });

const app = buildApp({
  logger: true,
  version: config.version,
  https: certificates && { key: certificates.key, cert: certificates.cert },
  caCert: certificates?.caCert,
  webDir: config.webDir,
  db,
  backups,
});
if (!db) app.log.warn('No JCOMS_DATABASE_URL: signing in and saving are switched off');
if (db) {
  // Save keys are only needed for a few seconds, and photos never saved with an order aren't needed
  // at all; both are cleared at start and once a day.
  const tidy = () => {
    forgetOldSaveKeys(db, new Date()).catch((error) => app.log.error(error, 'Could not clear old save keys'));
    forgetUnusedPhotos(db, new Date()).catch((error) => app.log.error(error, 'Could not clear unused photos'));
  };
  void tidy();
  setInterval(tidy, 24 * 60 * 60_000).unref();
}
app.addHook('onClose', async () => {
  await db?.destroy();
});

if (certificates) {
  const { created, caFingerprint } = certificates;
  if (created.ca) app.log.warn('Made a new shop certificate authority. Every device has to trust it once (see docs/DEVELOPMENT_PLAN.md).');
  if (created.server) app.log.info('Issued a new server certificate from the shop certificate authority');
  app.log.info({ caFingerprint }, 'HTTPS with the shop certificate');
}

const shutdown = async (signal: string) => {
  app.log.info(`${signal} received, closing`);
  // One last copy as the app stops (BAK-1); Windows gives a stopping service little time, so it is capped.
  await backups?.stop();
  await app.close();
  process.exit(0);
};
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

try {
  await app.listen({ host: config.host, port: config.port });
  if (config.backup) backups?.start();
  else if (db && config.webDir) app.log.warn('Backups are off: JCOMS_BACKUP_DIR, JCOMS_RESTIC and JCOMS_PG_BIN are not all set');
  if (config.webDir) {
    const scheme = certificates ? 'https' : 'http';
    const host = config.host === '0.0.0.0' || config.host === '127.0.0.1' ? 'localhost' : config.host;
    app.log.info(`Open ${scheme}://${host}:${config.port}/`);
  }
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
