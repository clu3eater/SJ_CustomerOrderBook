import { describe, expect, it } from 'vitest';
import { paise } from './money';
import { CATEGORIES, isRateUnit, metalSchema, rateChange, rateUnitLabel, STARTING_METALS, todayRatesSchema } from './metals';
import { isPaymentMethod, PAYMENT_METHODS, paymentMethodLabel } from './payments';

describe('metal types and rates', () => {
  it('starts with the four metals, gold per 10 g and silver per kg', () => {
    expect(STARTING_METALS.map((m) => `${m.name} ${rateUnitLabel(m.unit)}`)).toEqual([
      'Gold 24K per 10 g',
      'Gold 22K per 10 g',
      'Gold 18K per 10 g',
      'Silver per kg',
    ]);
    expect(STARTING_METALS.map((m) => m.id)).toEqual(['g24', 'g22', 'g18', 'silver']); // the first fixed list's ids
    expect(rateUnitLabel('1g', true)).toBe('/g');
    expect(isRateUnit('10g')).toBe(true);
    expect(isRateUnit('tola')).toBe(false);
  });

  it('takes a tidied name and a unit for a new metal type', () => {
    expect(metalSchema.parse({ name: '  Platinum   950 ', unit: '1g' })).toEqual({ name: 'Platinum 950', unit: '1g', hidden: false });
    expect(metalSchema.safeParse({ name: ' ', unit: '1g' }).success).toBe(false);
    expect(metalSchema.safeParse({ name: 'Platinum', unit: 'tola' }).success).toBe(false);
  });

  it("takes today's rates, each metal once, never zero", () => {
    expect(todayRatesSchema.parse({ rates: [{ metal: 'g22', rate: 7_190_000 }] }).rates).toHaveLength(1);
    expect(todayRatesSchema.safeParse({ rates: [] }).success).toBe(false);
    expect(todayRatesSchema.safeParse({ rates: [{ metal: 'g22', rate: 0 }] }).success).toBe(false);
    expect(todayRatesSchema.safeParse({ rates: [{ metal: 'g22', rate: 1 }, { metal: 'g22', rate: 2 }] }).success).toBe(false);
  });

  it('works out the change since the last rate only in the same unit', () => {
    const r = (rupees: number, unit: '10g' | '1g' = '10g') => ({ rate: paise(rupees * 100), unit });
    expect(rateChange(r(71_900), r(71_580))).toBe(32_000);
    expect(rateChange(r(71_000), r(71_580))).toBe(-58_000);
    expect(rateChange(r(7_190, '1g'), r(71_580))).toBeNull();
    expect(rateChange(r(71_900), null)).toBeNull();
  });
});

describe('the usual items', () => {
  it('lists the usual items, with no "Other"', () => {
    expect(CATEGORIES).toContain('Mangalsutra');
    expect(CATEGORIES).not.toContain('Other'); // any other name is typed (D38)
  });
});

describe('payment methods', () => {
  it('offers the five ways to pay, URD (old metal taken in) included', () => {
    expect(PAYMENT_METHODS.map((m) => m.label)).toEqual(['Cash', 'UPI', 'Card', 'Bank', 'URD']);
    expect(paymentMethodLabel('old_gold')).toBe('URD'); // the id saved on payments stays as it was
    expect(isPaymentMethod('upi')).toBe(true);
    expect(isPaymentMethod('cheque')).toBe(false);
  });
});
