import type { FastifyInstance } from 'fastify';
import type { Kysely, Transaction } from 'kysely';
import { PHOTO_MAX_BYTES } from '@jcoms/domain';
import type { Database } from '../db/schema';
import { problem } from '../http';
import { Refused } from '../saves';

/**
 * Item photos (ORD-2, D32). The screen shrinks a photo and sends it as soon as it is taken, while
 * the rest of the order is typed; the order's save then joins it to its item. A photo never changes
 * once sent, so devices may keep it.
 *
 * Sending a photo is not a save (saves.ts): it changes nothing anyone sees, and a repeat only leaves
 * a spare photo, which is cleared with the ones never used.
 */
export function registerPhotos(app: FastifyInstance, { db }: { db: Kysely<Database> }): void {
  app.addContentTypeParser('image/jpeg', { parseAs: 'buffer', bodyLimit: PHOTO_MAX_BYTES }, (_request, body, done) => done(null, body));

  app.post('/api/v1/photos', { preHandler: app.requireStaff }, async (request, reply) => {
    const bytes = request.body;
    // A JPEG starts FF D8 FF, whatever the request says it is.
    if (!Buffer.isBuffer(bytes) || bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
      return problem(reply, 415, 'not_a_photo', "That isn't a photo. Take it again.");
    }
    const photo = await db
      .insertInto('photos')
      .values({ content_type: 'image/jpeg', bytes, created_by: request.staff!.id })
      .returning('id')
      .executeTakeFirstOrThrow();
    return reply.code(201).send({ photo });
  });

  app.get<{ Params: { id: string } }>('/api/v1/photos/:id', { preHandler: app.requireStaff }, async (request, reply) => {
    const id = Number(request.params.id);
    const photo = Number.isInteger(id) ? await db.selectFrom('photos').select(['content_type', 'bytes']).where('id', '=', id).executeTakeFirst() : undefined;
    if (!photo) return problem(reply, 404, 'not_found', 'That photo is gone.');
    return reply.type(photo.content_type).header('cache-control', 'private, max-age=31536000, immutable').send(photo.bytes);
  });
}

/** Joins a photo sent earlier to its item, in the order's save. Refused if it is gone or used already. */
export async function attachPhoto(tx: Transaction<Database>, photoId: number, itemId: number, path: (string | number)[]): Promise<void> {
  const result = await tx.updateTable('photos').set({ order_item_id: itemId }).where('id', '=', photoId).where('order_item_id', 'is', null).executeTakeFirst();
  if (result.numUpdatedRows === 0n) throw new Refused(409, 'photo_gone', 'That photo was lost. Add it again.', { path });
}

/** Photos sent but never saved with an order (the order was left, or the photo changed) go after a day. */
export async function forgetUnusedPhotos(db: Kysely<Database>, now: Date): Promise<number> {
  const before = new Date(now.getTime() - 24 * 60 * 60_000);
  const result = await db.deleteFrom('photos').where('order_item_id', 'is', null).where('created_at', '<', before).executeTakeFirst();
  return Number(result.numDeletedRows);
}
