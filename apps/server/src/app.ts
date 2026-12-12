import Fastify, { type FastifyInstance } from 'fastify';
import { businessDate } from '@jcoms/domain';

export interface AppOptions {
  logger?: boolean;
  version?: string;
  /** Injected so tests can fix the time. Only the server's clock is used (PRD §7.9). */
  now?: () => Date;
}

export function buildApp(options: AppOptions = {}): FastifyInstance {
  const app = Fastify({ logger: options.logger ?? false });
  const now = options.now ?? (() => new Date());

  // Devices poll this to show "Connected" / "Can't reach the shop PC".
  app.get('/api/v1/health', async () => {
    const at = now();
    return {
      status: 'ok' as const,
      version: options.version ?? '0.0.0',
      serverTime: at.toISOString(),
      businessDate: businessDate(at),
    };
  });

  return app;
}
