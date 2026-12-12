import { describe, expect, it } from 'vitest';
import { routeOf } from './route';

describe('which screen an address opens', () => {
  it('opens the menu screens, New order, an order and its edit page', () => {
    expect(routeOf('#orders')).toEqual({ screen: 'orders' });
    expect(routeOf('#new')).toEqual({ screen: 'new' });
    expect(routeOf('#orders/1001')).toEqual({ screen: 'order', orderNo: 1001 });
    expect(routeOf('#orders/1001/edit')).toEqual({ screen: 'edit', orderNo: 1001 });
  });
  it('goes to Today for anything else', () => {
    expect(routeOf('')).toEqual({ screen: 'today' });
    expect(routeOf('#orders/abc')).toEqual({ screen: 'orders' });
    expect(routeOf('#nowhere')).toEqual({ screen: 'today' });
  });
});
