import type { z } from 'zod';

/**
 * A form's problems by field ("amount", "method"), from a Zod check or a refusal from the server,
 * for the small forms that don't use React Hook Form. The first problem for a field wins.
 */
export type Issues = Partial<Record<string, string>>;

export function issuesOf(error: z.ZodError): Issues {
  const out: Issues = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || 'root';
    out[key] ??= issue.message;
  }
  return out;
}
