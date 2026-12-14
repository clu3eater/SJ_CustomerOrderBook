import { describe, expect, it } from 'vitest';
import { queriesFor } from './topics';

describe('what to reload after a change', () => {
  it('reloads the sign-in names, the staff list and who is signed in when staff change', () => {
    expect(queriesFor(['staff'])).toEqual([['sign-in'], ['staff'], ['me']]);
  });
  it('reloads the order list and open order pages, and what is known about customers, after an order is saved', () => {
    expect(queriesFor(['orders', 'customers'])).toEqual([['orders'], ['customers']]);
  });
  it('shows a renamed karigar on their orders too', () => {
    expect(queriesFor(['karigars'])).toEqual([['karigars'], ['orders']]);
  });
  it('reloads the shop settings when the owner changes one', () => {
    expect(queriesFor(['settings'])).toEqual([['settings']]);
  });
  it("reloads the owner's backup line after a backup", () => {
    expect(queriesFor(['backups'])).toEqual([['backups']]);
  });
  it("reloads the metal pickers, today's rates and the orders when the owner changes the metal types", () => {
    expect(queriesFor(['metals'])).toEqual([['metals'], ['rates'], ['orders']]);
    expect(queriesFor(['rates'])).toEqual([['rates']]);
  });
  it('ignores topics no screen shows', () => {
    expect(queriesFor(['payments'])).toEqual([]);
  });
});
