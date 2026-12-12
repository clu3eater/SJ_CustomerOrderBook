import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { sql, type Kysely } from 'kysely';
import type { z } from 'zod';
import { afterWrongPin, newStaffSchema, PIN_TRIES, setPinSchema, setupSchema, signInSchema } from '@jcoms/domain';
import type { Database } from '../db/schema';
import { Refused } from '../saves';
import { hashPin, verifyPin } from './pins';
import { clearCookie, currentStaff, endSession, refreshCookie, startSession, type SignedIn } from './sessions';

declare module 'fastify' {
  interface FastifyRequest {
    /** Set by requireStaff for routes that need someone signed in. */
    staff: SignedIn | null;
  }
}

export interface AuthOptions {
  db: Kysely<Database>;
  now: () => Date;
}

/** Every error the screens get: a code to act on and a sentence to show. */
export const problem = (reply: FastifyReply, status: number, error: string, message: string, extra: object = {}) =>
  reply.code(status).send({ error, message, ...extra });

function parse<T extends z.ZodType>(schema: T, body: unknown, reply: FastifyReply): z.infer<T> | undefined {
  const result = schema.safeParse(body);
  if (result.success) return result.data;
  void problem(reply, 400, 'invalid', result.error.issues[0]?.message ?? 'Check what you entered');
  return undefined;
}

const UNIQUE_VIOLATION = '23505';
const isLoopback = (ip: string) => ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';

/**
 * Signing in, switching staff and the owner's staff list (PRD §3, AUTH-1…3).
 * Owner-only checks live here in the server, never only in the screens.
 */
export function registerAuth(app: FastifyInstance, { db, now }: AuthOptions): void {
  app.decorateRequest('staff', null);

  /** preHandler: 401 unless someone is signed in on this device. */
  const requireStaff = async (request: FastifyRequest, reply: FastifyReply) => {
    request.staff = (await currentStaff(db, request, now())) ?? null;
    if (!request.staff) return problem(reply, 401, 'signed_out', 'Sign in first.');
  };
  /** preHandler: 403 unless the owner is signed in. */
  const requireOwner = async (request: FastifyRequest, reply: FastifyReply) => {
    await requireStaff(request, reply);
    if (reply.sent) return reply;
    if (request.staff?.role !== 'owner') return problem(reply, 403, 'owner_only', 'Only the owner can do this.');
  };
  app.decorate('requireStaff', requireStaff);
  app.decorate('requireOwner', requireOwner);

  // The sign-in screen: the names to tap. A brand-new shop PC has nobody yet and asks for the owner.
  app.get('/api/v1/sign-in', async (request) => {
    const staff = await db
      .selectFrom('staff')
      .select(['id', 'name', 'role', 'locked_until'])
      .where('active', '=', true)
      .orderBy(sql`role = 'owner'`, 'desc')
      .orderBy(sql`lower(name)`)
      .execute();
    const anyone = staff.length > 0 || (await db.selectFrom('staff').select('id').limit(1).executeTakeFirst()) !== undefined;
    const at = now();
    return {
      needsSetup: !anyone,
      // Only someone at the shop PC itself may make the owner (not another device on the network).
      canSetUpHere: !anyone && isLoopback(request.ip),
      staff: staff.map((s) => ({
        id: s.id,
        name: s.name,
        role: s.role,
        lockedUntil: s.locked_until && s.locked_until > at ? s.locked_until.toISOString() : null,
      })),
    };
  });

  app.post('/api/v1/sign-in', async (request, reply) => {
    const input = parse(signInSchema, request.body, reply);
    if (!input) return;
    const at = now();
    const outcome = await db.transaction().execute(async (tx) => {
      const person = await tx
        .selectFrom('staff')
        .select(['id', 'name', 'role', 'pin_hash', 'failed_pins', 'locked_until'])
        .where('id', '=', input.staffId)
        .where('active', '=', true)
        .forUpdate()
        .executeTakeFirst();
      if (!person) return { kind: 'missing' as const };
      if (person.locked_until && person.locked_until > at) return { kind: 'locked' as const, until: person.locked_until };
      if (await verifyPin(input.pin, person.pin_hash)) {
        if (person.failed_pins > 0 || person.locked_until) {
          await tx.updateTable('staff').set({ failed_pins: 0, locked_until: null }).where('id', '=', person.id).execute();
        }
        return { kind: 'ok' as const, staff: { id: person.id, name: person.name, role: person.role } };
      }
      const next = afterWrongPin(person.failed_pins, at);
      await tx.updateTable('staff').set({ failed_pins: next.failed, locked_until: next.lockedUntil }).where('id', '=', person.id).execute();
      return next.lockedUntil ? { kind: 'locked' as const, until: next.lockedUntil } : { kind: 'wrong' as const, failed: next.failed };
    });

    switch (outcome.kind) {
      case 'missing':
        return problem(reply, 404, 'not_found', 'That name is no longer on the staff list.');
      case 'locked':
        return problem(reply, 423, 'locked', 'Too many wrong PINs. Wait a few minutes, or ask the owner to set a new PIN.', {
          until: outcome.until.toISOString(),
        });
      case 'wrong':
        return problem(reply, 401, 'wrong_pin', 'Wrong PIN. Try again.', { triesLeft: PIN_TRIES - outcome.failed });
      case 'ok':
        // Switching staff: the person signed in before on this device is signed out.
        await endSession(db, request, at);
        await startSession(db, request, reply, outcome.staff.id);
        return { staff: outcome.staff };
    }
  });

  app.post('/api/v1/sign-out', async (request, reply) => {
    await endSession(db, request, now());
    clearCookie(request, reply);
    return reply.code(204).send();
  });

  app.get('/api/v1/me', { preHandler: requireStaff }, async (request, reply) => {
    refreshCookie(request, reply);
    return { staff: request.staff };
  });

  // A new shop PC: the first person becomes the owner. Never again once anyone exists.
  app.post('/api/v1/setup', async (request, reply) => {
    if (!isLoopback(request.ip)) return problem(reply, 403, 'shop_pc_only', 'Set up the owner on the shop PC itself.');
    const input = parse(setupSchema, request.body, reply);
    if (!input) return;
    const pinHash = await hashPin(input.pin);
    const owner = await db.transaction().execute(async (tx) => {
      await sql`LOCK TABLE staff IN SHARE ROW EXCLUSIVE MODE`.execute(tx);
      if (await tx.selectFrom('staff').select('id').limit(1).executeTakeFirst()) return undefined;
      return tx
        .insertInto('staff')
        .values({ name: input.name, role: 'owner', pin_hash: pinHash })
        .returning(['id', 'name', 'role'])
        .executeTakeFirstOrThrow();
    });
    if (!owner) return problem(reply, 409, 'already_set_up', 'The owner is already set up. Sign in instead.');
    await startSession(db, request, reply, owner.id);
    app.live.publish('changed', { topics: ['staff'] }); // devices waiting for set-up show the names
    return reply.code(201).send({ staff: owner });
  });

  // ---- The owner's staff list (AUTH-1)

  app.get('/api/v1/staff', { preHandler: requireOwner }, async () => {
    const at = now();
    const rows = await db
      .selectFrom('staff')
      .select(['id', 'name', 'role', 'locked_until'])
      .where('active', '=', true)
      .orderBy(sql`role = 'owner'`, 'desc')
      .orderBy(sql`lower(name)`)
      .execute();
    return {
      staff: rows.map((s) => ({ id: s.id, name: s.name, role: s.role, locked: !!s.locked_until && s.locked_until > at })),
    };
  });

  // Saves go through app.save (saves.ts): a save key against double taps, one transaction,
  // and every device told that the staff list changed (their sign-in tiles and Settings reload).

  app.post('/api/v1/staff', { preHandler: requireOwner }, async (request, reply) => {
    const input = parse(newStaffSchema, request.body, reply);
    if (!input) return;
    const pinHash = await hashPin(input.pin);
    return app.save(request, reply, async ({ tx, changed }) => {
      try {
        const person = await tx
          .insertInto('staff')
          .values({ name: input.name, role: 'staff', pin_hash: pinHash })
          .returning(['id', 'name', 'role'])
          .executeTakeFirstOrThrow();
        changed('staff');
        return { status: 201, body: { staff: person } };
      } catch (error) {
        if ((error as { code?: string }).code === UNIQUE_VIOLATION) {
          throw new Refused(409, 'name_taken', `There is already someone called ${input.name}. Add a surname or initial.`);
        }
        throw error;
      }
    });
  });

  /** A new PIN for anyone, the owner included. It also unlocks them. */
  app.put<{ Params: { id: string } }>('/api/v1/staff/:id/pin', { preHandler: requireOwner }, async (request, reply) => {
    const input = parse(setPinSchema, request.body, reply);
    if (!input) return;
    const pinHash = await hashPin(input.pin);
    return app.save(request, reply, async ({ tx, changed }) => {
      const result = await tx
        .updateTable('staff')
        .set({ pin_hash: pinHash, failed_pins: 0, locked_until: null })
        .where('id', '=', Number(request.params.id))
        .where('active', '=', true)
        .executeTakeFirst();
      if (result.numUpdatedRows === 0n) throw new Refused(404, 'not_found', 'That name is no longer on the staff list.');
      changed('staff');
      return { status: 204 };
    });
  });

  /** Removed staff keep their name in the history; they just can't sign in, and are signed out everywhere. */
  app.delete<{ Params: { id: string } }>('/api/v1/staff/:id', { preHandler: requireOwner }, async (request, reply) => {
    const id = Number(request.params.id);
    return app.save(request, reply, async ({ tx, now: at, changed }) => {
      const person = await tx.selectFrom('staff').select(['role']).where('id', '=', id).where('active', '=', true).forUpdate().executeTakeFirst();
      if (!person) throw new Refused(404, 'not_found', 'That name is no longer on the staff list.');
      if (person.role === 'owner') throw new Refused(409, 'owner', "The owner can't be removed.");
      await tx.updateTable('staff').set({ active: false }).where('id', '=', id).execute();
      await tx.updateTable('sessions').set({ ended_at: at }).where('staff_id', '=', id).where('ended_at', 'is', null).execute();
      changed('staff');
      return { status: 204 };
    });
  });
}

declare module 'fastify' {
  interface FastifyInstance {
    requireStaff: (request: FastifyRequest, reply: FastifyReply) => Promise<unknown>;
    requireOwner: (request: FastifyRequest, reply: FastifyReply) => Promise<unknown>;
  }
}
