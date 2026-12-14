import { X509Certificate } from 'node:crypto';
import { sep } from 'node:path';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyInstance } from 'fastify';
import type { Kysely } from 'kysely';
import { businessDate } from '@jcoms/domain';
import { registerAuth } from './auth/routes';
import type { Backups } from './backup/backups';
import { registerBackups } from './backup/routes';
import { registerOrders } from './orders/routes';
import type { Database } from './db/schema';
import { LiveUpdates } from './live';
import { registerSaves } from './saves';
import { registerRates } from './rates';
import { registerSettings } from './settings';

export interface AppOptions {
  logger?: boolean;
  version?: string;
  /** Injected so tests can fix the time. Only the server's clock is used (PRD §6.4). */
  now?: () => Date;
  /** PEM key and certificate: serve HTTPS (tls/certificates.ts). */
  https?: { key: string; cert: string };
  /** PEM of the shop CA, offered at /shop-certificate.crt so a new device can trust it. */
  caCert?: string;
  /** The built screens to serve (apps/web/dist). */
  webDir?: string;
  /** How often live updates send a heartbeat. */
  heartbeatMs?: number;
  /** The database. Without it only the health check, live updates and the screens are served. */
  db?: Kysely<Database>;
  /** Backups on this PC (BAK-1…4), shown to the owner. Needs `db`. */
  backups?: Backups;
}

export function buildApp(options: AppOptions = {}): FastifyInstance {
  // With `https` Fastify's types describe an HTTPS server; the routes are the same, so one type is used.
  const app = Fastify({ logger: options.logger ?? false, ...(options.https ? { https: options.https } : {}) }) as unknown as FastifyInstance;
  const now = options.now ?? (() => new Date());

  app.addHook('onSend', async (_request, reply) => {
    reply.header('x-content-type-options', 'nosniff');
    reply.header('referrer-policy', 'no-referrer');
  });

  // Saves come only from the app's own pages: a page on another site can't make a signed-in browser
  // send one (the session cookie is also SameSite=Strict).
  app.addHook('onRequest', async (request, reply) => {
    if (request.method !== 'GET' && request.method !== 'HEAD' && request.headers['sec-fetch-site'] === 'cross-site') {
      return reply.code(403).send({ error: 'cross_site', message: 'Refused: this came from another website.' });
    }
  });

  app.get('/api/v1/health', async () => {
    const at = now();
    return {
      status: 'ok' as const,
      version: options.version ?? '0.0.0',
      serverTime: at.toISOString(),
      businessDate: businessDate(at),
    };
  });

  // Devices keep this open to see changes straight away and to show "Can't reach the shop PC".
  const live = new LiveUpdates({
    heartbeatMs: options.heartbeatMs ?? 15_000,
    status: () => ({ businessDate: businessDate(now()) }),
  });
  live.register(app, '/api/v1/live');

  if (options.db) {
    registerSaves(app, { db: options.db, live, now });
    registerAuth(app, { db: options.db, now });
    registerOrders(app, { db: options.db, now });
    registerSettings(app, { db: options.db });
    registerRates(app, { db: options.db, now });
    if (options.backups) {
      options.backups.onChange = () => live.publish('changed', { topics: ['backups'] });
      registerBackups(app, options.backups);
    }
  }

  if (options.caCert) {
    const der = new X509Certificate(options.caCert).raw;
    app.get('/shop-certificate.crt', async (_request, reply) =>
      reply
        .type('application/x-x509-ca-cert')
        .header('content-disposition', 'attachment; filename="jcoms-shop-certificate.crt"')
        .send(der),
    );
  }

  if (options.webDir) {
    const assets = `${sep}assets${sep}`;
    void app.register(fastifyStatic, {
      root: options.webDir,
      cacheControl: false,
      // Vite puts a content hash in every file name under assets/, so those never change.
      // Everything else (index.html, the manifest, icons) is checked on every load, so an update shows at once.
      setHeaders: (reply, filePath) =>
        reply.header('cache-control', filePath.includes(assets) ? 'public, max-age=31536000, immutable' : 'no-cache'),
    });
  }

  return app;
}
