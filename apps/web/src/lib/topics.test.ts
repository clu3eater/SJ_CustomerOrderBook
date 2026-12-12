import { describe, expect, it } from 'vitest';
import { queriesFor } from './topics';

describe('what to reload after a change', () => {
  it('reloads the sign-in names, the staff list and who is signed in when staff change', () => {
    expect(queriesFor(['staff'])).toEqual([['sign-in'], ['staff'], ['me']]);
  });
  it('ignores topics no screen shows yet', () => {
    expect(queriesFor(['orders'])).toEqual([]);
  });
});
