import { afterEach, describe, expect, it } from 'vitest';
import { newSaveKey } from './random-id';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const original = Object.getOwnPropertyDescriptor(crypto, 'randomUUID');

describe('save keys', () => {
  afterEach(() => {
    if (original) Object.defineProperty(crypto, 'randomUUID', original);
    else delete (crypto as { randomUUID?: unknown }).randomUUID;
  });

  it('are random version 4 UUIDs', () => {
    const a = newSaveKey();
    expect(a).toMatch(UUID_V4);
    expect(newSaveKey()).not.toBe(a);
  });

  it('are made the same way over plain http, where the browser has no randomUUID', () => {
    Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true });
    const keys = new Set(Array.from({ length: 50 }, () => newSaveKey()));
    expect(keys.size).toBe(50);
    for (const key of keys) expect(key).toMatch(UUID_V4);
  });
});
