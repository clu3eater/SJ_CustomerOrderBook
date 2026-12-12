/**
 * Calls to the shop PC's server. Every error comes back as an ApiError holding the
 * server's code (e.g. "wrong_pin") and a sentence to show the person.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/**
 * A save sends its save key (useSaveKey): the same key when it repeats a save, so the server
 * never saves twice (apps/server/src/saves.ts).
 */
export async function api<T>(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  body?: unknown,
  { saveKey }: { saveKey?: string } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (saveKey) headers['idempotency-key'] = saveKey;
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      credentials: 'same-origin',
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(
      0,
      'offline',
      method === 'GET' ? "Can't reach the shop PC. Check it's on and the order book is started." : "Can't reach the shop PC. Nothing was saved; try again when it's back.",
    );
  }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const { error, message, ...details } = data as { error?: string; message?: string };
    throw new ApiError(response.status, error ?? 'error', message ?? 'Something went wrong. Try again.', details);
  }
  return data as T;
}
