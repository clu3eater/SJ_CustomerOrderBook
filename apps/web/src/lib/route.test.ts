import { describe, expect, it } from 'vitest';
import { newOrderFor, ordersShowing, routeOf } from './route';

describe('which screen an address opens', () => {
  it('opens the menu screens, New order, an order and its edit page', () => {
    expect(routeOf('#orders')).toEqual({ screen: 'orders', show: 'open' });
    expect(routeOf('#karigars')).toEqual({ screen: 'karigars' });
    expect(routeOf('#new')).toEqual({ screen: 'new' });
    expect(routeOf('#orders/1001')).toEqual({ screen: 'order', orderNo: 1001 });
    expect(routeOf('#orders/1001/edit')).toEqual({ screen: 'edit', orderNo: 1001 });
  });
  it('opens a customer, and New order for them with their number', () => {
    expect(routeOf('#customers/12')).toEqual({ screen: 'customer', customerId: 12 });
    expect(routeOf(newOrderFor({ id: 12, mobile: '9820012345' }))).toEqual({ screen: 'new', for: { customerId: 12, mobile: '9820012345' } });
    expect(routeOf('#new?customer=12&mobile=123')).toEqual({ screen: 'new' });
  });
  it('opens the Orders screen with a filter, Open if it is not one (LIST-1)', () => {
    expect(routeOf(ordersShowing('late'))).toEqual({ screen: 'orders', show: 'late' });
    expect(ordersShowing('open')).toBe('#orders');
    expect(routeOf('#orders?show=everything')).toEqual({ screen: 'orders', show: 'open' });
  });
  it('opens a karigar (KAR-2)', () => {
    expect(routeOf('#karigars/3')).toEqual({ screen: 'karigar', karigarId: 3 });
    expect(routeOf('#karigars/x')).toEqual({ screen: 'karigars' });
  });
  it('goes to Today for anything else', () => {
    expect(routeOf('')).toEqual({ screen: 'today' });
    expect(routeOf('#orders/abc')).toEqual({ screen: 'orders', show: 'open' });
    expect(routeOf('#nowhere')).toEqual({ screen: 'today' });
  });
});
