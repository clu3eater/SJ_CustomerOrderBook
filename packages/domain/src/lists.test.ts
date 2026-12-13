import { describe, expect, it } from 'vitest';
import { isOrderFilter, ORDER_FILTERS, searchFor, soonestFirst } from './lists';

describe('the order list filters (LIST-1)', () => {
  it('has the eight filters the shop asked for, Open first', () => {
    expect(ORDER_FILTERS.map((f) => f.label)).toEqual(['Open', 'Late', 'Ready', 'Due this week', 'On hold', 'Delivered', 'Cancelled', 'All']);
    expect(isOrderFilter('late')).toBe(true);
    expect(isOrderFilter('Late')).toBe(false);
    expect(isOrderFilter(undefined)).toBe(false);
  });

  it('lists work in hand by the nearest delivery date, finished work by the latest', () => {
    expect(soonestFirst('open')).toBe(true);
    expect(soonestFirst('late')).toBe(true);
    expect(soonestFirst('delivered')).toBe(false);
    expect(soonestFirst('all')).toBe(false);
  });
});

describe('the search box (SRCH-1)', () => {
  it('reads digits as an order number or part of a mobile, spaces and dashes ignored', () => {
    expect(searchFor('1004')).toEqual({ digits: '1004' });
    expect(searchFor(' 98200 12345 ')).toEqual({ digits: '9820012345' });
    expect(searchFor('98200-123')).toEqual({ digits: '98200123' });
  });

  it('reads anything else as part of a name, from two letters', () => {
    expect(searchFor('  priya   shah ')).toEqual({ name: 'priya shah' });
    expect(searchFor('p')).toBeNull();
    expect(searchFor('   ')).toBeNull();
  });
});
