import { createHash, randomBytes } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Kysely } from 'kysely';
import type { Role } from '@jcoms/domain';
import type { Database } from '../db/schema';

/**
 * A device stays signed in (AUTH-2): the browser keeps a random token in a cookie,
 * and the database keeps only its SHA-256, so a copy of the database or a backup
 * can't be used to sign in. Switching staff ends the old session and starts a new one.
 */
export const COOKIE = 'jcoms_session';
/** About 400 days, the longest browsers keep a cookie. Each visit sends a fresh one. */
const MAX_AGE_S = 400 * 24 * 60 * 60;

export interface SignedIn {
  id: number;
  name: string;
  role: Role;
}

export const hashToken = (token: string) => createHash('sha256').update(token).digest('base64url');

export function tokenFrom(request: FastifyRequest): string | undefined {
  const header = request.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const [name, ...value] = part.trim().split('=');
    if (name === COOKIE) return value.join('=') || undefined;
  }
  return undefined;
}

function cookie(request: FastifyRequest, value: string, maxAge: number): string {
  // Secure over HTTPS (the shop). In development Vite passes plain HTTP from localhost.
  const secure = request.protocol === 'https' ? '; Secure' : '';
  return `${COOKIE}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Strict${secure}`;
}

export async function startSession(db: Kysely<Database>, request: FastifyRequest, reply: FastifyReply, staffId: number): Promise<void> {
  const token = randomBytes(32).toString('base64url');
  await db.insertInto('sessions').values({ token_hash: hashToken(token), staff_id: staffId }).execute();
  void reply.header('set-cookie', cookie(request, token, MAX_AGE_S));
}

/** Sends the same token again with a fresh expiry, so a device in daily use never gets signed out. */
export function refreshCookie(request: FastifyRequest, reply: FastifyReply): void {
  const token = tokenFrom(request);
  if (token) void reply.header('set-cookie', cookie(request, token, MAX_AGE_S));
}

/** Ends this device's session in the database. Signing out also clears the cookie (clearCookie). */
export async function endSession(db: Kysely<Database>, request: FastifyRequest, now: Date): Promise<void> {
  const token = tokenFrom(request);
  if (token) {
    await db.updateTable('sessions').set({ ended_at: now }).where('token_hash', '=', hashToken(token)).where('ended_at', 'is', null).execute();
  }
}

export function clearCookie(request: FastifyRequest, reply: FastifyReply): void {
  void reply.header('set-cookie', cookie(request, '', 0));
}

/** Who this request comes from, or undefined. Marks the session as seen at most once a minute. */
export async function currentStaff(db: Kysely<Database>, request: FastifyRequest, now: Date): Promise<SignedIn | undefined> {
  const token = tokenFrom(request);
  if (!token) return undefined;
  const tokenHash = hashToken(token);
  const row = await db
    .selectFrom('sessions')
    .innerJoin('staff', 'staff.id', 'sessions.staff_id')
    .select(['staff.id', 'staff.name', 'staff.role', 'sessions.last_seen_at'])
    .where('sessions.token_hash', '=', tokenHash)
    .where('sessions.ended_at', 'is', null)
    .where('staff.active', '=', true)
    .executeTakeFirst();
  if (!row) return undefined;
  if (now.getTime() - row.last_seen_at.getTime() > 60_000) {
    await db.updateTable('sessions').set({ last_seen_at: now }).where('token_hash', '=', tokenHash).execute();
  }
  return { id: row.id, name: row.name, role: row.role };
}
