import type { FastifyInstance } from 'fastify';
import { problem } from '../http';
import type { Backups } from './backups';

/** The owner's backup status (BAK-4) and Back up now. */
export function registerBackups(app: FastifyInstance, backups: Backups): void {
  app.get('/api/v1/backups', { preHandler: app.requireOwner }, () => backups.status());

  // Not a save: a repeated tap only makes another copy.
  app.post('/api/v1/backups', { preHandler: app.requireOwner }, async (_request, reply) => {
    if (!backups.configured) return problem(reply, 409, 'not_set_up', 'Backups are not set up on this PC.');
    const ok = await backups.backup('owner');
    return { ok, status: await backups.status() };
  });
}
