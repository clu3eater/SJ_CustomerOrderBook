import type { FastifyReply } from 'fastify';
import type { z } from 'zod';

/** Every error the screens get: a code to act on and a sentence to show. */
export const problem = (reply: FastifyReply, status: number, error: string, message: string, extra: object = {}) =>
  reply.code(status).send({ error, message, ...extra });

/** Checks input against a rule from @jcoms/domain; on failure answers 400 with the first problem and returns undefined. */
export function parse<T extends z.ZodType>(schema: T, body: unknown, reply: FastifyReply): z.infer<T> | undefined {
  const result = schema.safeParse(body);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  void problem(reply, 400, 'invalid', issue?.message ?? 'Check what you entered', issue ? { path: issue.path } : {});
  return undefined;
}

/** PostgreSQL's code for a broken unique rule. */
export const UNIQUE_VIOLATION = '23505';
