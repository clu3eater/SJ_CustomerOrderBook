import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

/**
 * PINs are stored scrambled with scrypt and a random salt, never as typed.
 * A 4-digit PIN has only 10,000 possibilities, so the real protection is the lock
 * after a few wrong tries (PIN_TRIES); the scrambling keeps PINs out of sight in
 * backups and the database itself.
 *
 * Stored as "scrypt$N$r$p$salt$hash" (base64url), so the settings can change later
 * without breaking PINs set before.
 */
const N = 16_384;
const R = 8;
const P = 1;
const KEY_LENGTH = 32;

function derive(pin: string, salt: Buffer, n: number, r: number, p: number, length: number): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(pin, salt, length, { N: n, r, p, maxmem: 64 * 1024 * 1024 }, (error, key) => (error ? reject(error) : resolve(key))),
  );
}

export async function hashPin(pin: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(pin, salt, N, R, P, KEY_LENGTH);
  return ['scrypt', N, R, P, salt.toString('base64url'), key.toString('base64url')].join('$');
}

export async function verifyPin(pin: string, stored: string): Promise<boolean> {
  const [scheme, n, r, p, salt, hash] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64url');
  const key = await derive(pin, Buffer.from(salt, 'base64url'), Number(n), Number(r), Number(p), expected.length);
  return timingSafeEqual(key, expected);
}
