import { X509Certificate } from 'node:crypto';
import { sep } from 'node:path';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyInstance } from 'fastify';
import { businessDate } from '@jcoms/domain';
import { LiveUpdates } from './live';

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
}

export function buildApp(options: AppOptions = {}): FastifyInstance {
  // With `https` Fastify's types describe an HTTPS server; the routes are the same, so one type is used.
  const app = Fastify({ logger: options.logger ?? false, ...(options.https ? { https: options.https } : {}) }) as unknown as FastifyInstance;
  const now = options.now ?? (() => new Date());

  app.addHook('onSend', async (_request, reply) => {
    reply.header('x-content-type-options', 'nosniff');
    reply.header('referrer-policy', 'no-referrer');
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
  new LiveUpdates({
    heartbeatMs: options.heartbeatMs ?? 15_000,
    status: () => ({ businessDate: businessDate(now()) }),
  }).register(app, '/api/v1/live');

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
