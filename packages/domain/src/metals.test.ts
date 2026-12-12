import { describe, expect, it } from 'vitest';
import { CATEGORIES, isCategory, isMetalId, METALS, metalLabel } from './metals';
import { isPaymentMethod, PAYMENT_METHODS, paymentMethodLabel } from './payments';

describe('metals and categories', () => {
  it('offers the four metals staff pick from', () => {
    expect(METALS.map((m) => m.label)).toEqual(['Gold 24K', 'Gold 22K', 'Gold 18K', 'Silver']);
    expect(metalLabel('g22')).toBe('Gold 22K');
  });

  it('recognises valid choices only', () => {
    expect(isMetalId('silver')).toBe(true);
    expect(isMetalId('g14')).toBe(false);
    expect(isCategory('Mangalsutra')).toBe(true);
    expect(isCategory('Watch')).toBe(false);
    expect(CATEGORIES).toContain('Other');
  });
});

describe('payment methods', () => {
  it('offers the five ways to pay, old gold included', () => {
    expect(PAYMENT_METHODS.map((m) => m.label)).toEqual(['Cash', 'UPI', 'Card', 'Bank', 'Old gold']);
    expect(paymentMethodLabel('old_gold')).toBe('Old gold');
    expect(isPaymentMethod('upi')).toBe(true);
    expect(isPaymentMethod('cheque')).toBe(false);
  });
});
