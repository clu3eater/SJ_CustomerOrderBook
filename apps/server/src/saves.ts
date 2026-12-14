import { createHash } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { sql, type Kysely, type Transaction } from 'kysely';
import type { OrderStatus } from '@jcoms/domain';
import type { SignedIn } from './auth/sessions';
import type { Database, HistoryKind } from './db/schema';
import type { LiveUpdates } from './live';

/**
 * Every save goes through save(), which gives it three things:
 *
 * 1. **A save key** (PRD §6.3, PAY-5): the screen sends a fresh key with each new save and the same
 *    key when it repeats one (a double tap, a retry after the Wi-Fi dropped). The first save's answer
 *    is kept with its key, and a repeat gets that answer back instead of saving twice.
 * 2. **One transaction:** the change, its history entries and the key are saved together or not at all.
 * 3. **Live updates:** once it's saved, every device is told which kinds of things changed
 *    (`changed` with topics), and reloads just those.
 */

/** What a save changed, so devices know what to reload. The screens map each to their queries. */
export type Topic = 'staff' | 'orders' | 'customers' | 'karigars' | 'settings' | 'metals' | 'rates';

export interface HistoryEntry {
  orderId: number;
  kind: HistoryKind;
  fromStatus?: OrderStatus | null;
  toStatus?: OrderStatus | null;
  details?: Record<string, unknown>;
}

export interface SaveContext {
  tx: Transaction<Database>;
  /** Who is saving: every history entry records them (AUD-1). */
  staff: SignedIn;
  now: Date;
  /** Adds a line to an order's history, in the same transaction. */
  history(entry: HistoryEntry): Promise<void>;
  /** Marks what changed; devices are told once the save is in. */
  changed(...topics: Topic[]): void;
}

export interface SaveAnswer {
  status: number;
  body?: unknown;
}

/** Throw inside a save to refuse it with a reason: nothing is saved and the key stays unused. */
export class Refused extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export const SAVE_KEY_HEADER = 'idempotency-key';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Keys are kept this long; a repeat comes within seconds, so this is plenty. */
const KEEP_KEYS_DAYS = 30;

export type Save = (request: FastifyRequest, reply: FastifyReply, work: (ctx: SaveContext) => Promise<SaveAnswer>) => Promise<FastifyReply>;

declare module 'fastify' {
  interface FastifyInstance {
    /** Runs a save (see saves.ts). The route needs requireStaff first. */
    save: Save;
  }
}

export function registerSaves(app: FastifyInstance, { db, live, now }: { db: Kysely<Database>; live: LiveUpdates; now: () => Date }): void {
  const save: Save = async (request, reply, work) => {
    const staff = request.staff;
    if (!staff) return reply.code(401).send({ error: 'signed_out', message: 'Sign in first.' });
    const key = request.headers[SAVE_KEY_HEADER];
    if (typeof key !== 'string' || !UUID.test(key)) {
      return reply.code(400).send({ error: 'save_key_missing', message: 'This screen is out of date. Reload the page and try again.' });
    }
    const requestHash = createHash('sha256')
      .update(`${request.method} ${request.url}\n${JSON.stringify(request.body ?? null)}`)
      .digest('base64url');
    const at = now();
    const topics = new Set<Topic>();

    let outcome: { answer: SaveAnswer; replay: boolean };
    try {
      outcome = await db.transaction().execute(async (tx) => {
        // The same key sent twice at once: the second waits here until the first is saved, then replays it.
        await sql`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`.execute(tx);
        const earlier = await tx
          .selectFrom('idempotency_keys')
          .select(['staff_id', 'request_hash', 'status_code', 'response'])
          .where('key', '=', key)
          .executeTakeFirst();
        if (earlier) {
          if (earlier.staff_id !== staff.id || earlier.request_hash !== requestHash) {
            throw new Refused(422, 'save_key_reused', 'This screen is out of date. Reload the page and try again.');
          }
          return { answer: { status: earlier.status_code, body: earlier.response ?? undefined }, replay: true };
        }

        const answer = await work({
          tx,
          staff,
          now: at,
          changed: (...t) => t.forEach((topic) => topics.add(topic)),
          history: async (entry) => {
            await tx
              .insertInto('order_history')
              .values({
                order_id: entry.orderId,
                kind: entry.kind,
                from_status: entry.fromStatus ?? null,
                to_status: entry.toStatus ?? null,
                details: entry.details ?? {},
                staff_id: staff.id,
                at,
              })
              .execute();
          },
        });
        await tx
          .insertInto('idempotency_keys')
          .values({ key, staff_id: staff.id, request_hash: requestHash, status_code: answer.status, response: JSON.stringify(answer.body ?? null), created_at: at })
          .execute();
        return { answer, replay: false };
      });
    } catch (error) {
      if (error instanceof Refused) return reply.code(error.status).send({ error: error.code, message: error.message, ...error.extra });
      throw error;
    }

    if (!outcome.replay && topics.size) live.publish('changed', { topics: [...topics] });
    if (outcome.replay) void reply.header('idempotent-replay', 'true');
    const { status, body } = outcome.answer;
    return status === 204 || body === undefined ? reply.code(status).send() : reply.code(status).send(body);
  };
  app.decorate('save', save);
}

/** Forgets save keys older than KEEP_KEYS_DAYS. Run at start-up and once a day. */
export async function forgetOldSaveKeys(db: Kysely<Database>, now: Date): Promise<number> {
  const before = new Date(now.getTime() - KEEP_KEYS_DAYS * 24 * 60 * 60_000);
  const result = await db.deleteFrom('idempotency_keys').where('created_at', '<', before).executeTakeFirst();
  return Number(result.numDeletedRows);
}
