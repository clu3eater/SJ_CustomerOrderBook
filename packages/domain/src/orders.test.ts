import { describe, expect, it } from 'vitest';
import { editOrderSchema, handOverSchema, karigarSchema, MAX_PAISE, newOrderSchema, paymentSchema, stepSchema, type NewOrderInput } from './orders';

const order = (change: Partial<NewOrderInput> = {}): NewOrderInput => ({
  customerId: null,
  mobile: '98201 44310',
  name: '  Rakesh   Mehta ',
  items: [{ category: 'Ring', metal: 'g22', weightMg: 4500, size: '12', notes: 'Plain band' }],
  deliveryDate: '2026-12-18',
  urgent: false,
  karigarId: null,
  notes: '',
  estimate: 2_800_000,
  advance: 1_000_000,
  advanceMethod: 'upi',
  advanceReference: '4417',
  ...change,
});

const firstError = (input: unknown) => {
  const r = newOrderSchema.safeParse(input);
  return r.success ? null : r.error.issues[0];
};

describe('a new order', () => {
  it('takes what is on the slip and tidies it', () => {
    const parsed = newOrderSchema.parse(order());
    expect(parsed.mobile).toBe('9820144310');
    expect(parsed.name).toBe('Rakesh Mehta');
    expect(parsed.items[0]).toEqual({ category: 'Ring', metal: 'g22', weightMg: 4500, size: '12', notes: 'Plain band', photoId: null }); // no photo taken
  });

  it('needs only the mobile, name, one item and the delivery date', () => {
    const bare = order({ estimate: 0, advance: 0, advanceMethod: null, advanceReference: '', items: [{ category: 'Chain', metal: 'silver', weightMg: null, size: '', notes: '' }] });
    expect(newOrderSchema.safeParse(bare).success).toBe(true);
  });

  it('says what is wrong, in shop words', () => {
    expect(firstError(order({ mobile: '12345' }))?.message).toBe('Enter the 10-digit mobile number.');
    expect(firstError(order({ name: '  ' }))?.message).toBe('Enter the name');
    expect(firstError(order({ items: [] }))?.message).toBe('Add at least one item');
    expect(firstError(order({ deliveryDate: '2026-02-30' }))?.message).toBe('Pick a date');
    expect(firstError(order({ advanceMethod: null }))).toMatchObject({ path: ['advanceMethod'], message: 'Pick how the advance was paid' });
  });

  it('refuses floats, negatives and amounts too large for the database', () => {
    expect(newOrderSchema.safeParse(order({ estimate: 100.5 })).success).toBe(false);
    expect(newOrderSchema.safeParse(order({ advance: -1 })).success).toBe(false);
    expect(newOrderSchema.safeParse(order({ estimate: MAX_PAISE + 1 })).success).toBe(false);
    expect(newOrderSchema.safeParse(order({ items: [{ category: 'Ring', metal: 'g22', weightMg: 0, size: '', notes: '' }] })).success).toBe(false);
  });

  it('refuses a metal or item type that is not on the list', () => {
    expect(newOrderSchema.safeParse(order({ items: [{ category: 'Crown' as 'Ring', metal: 'g22', weightMg: null, size: '', notes: '' }] })).success).toBe(false);
    expect(newOrderSchema.safeParse(order({ items: [{ category: 'Ring', metal: 'platinum' as 'g22', weightMg: null, size: '', notes: '' }] })).success).toBe(false);
  });
});

describe('a karigar', () => {
  it('needs a name; the phone is optional but must be a mobile when given', () => {
    expect(karigarSchema.parse({ name: ' Ramesh  Sonar ', phone: '' })).toEqual({ name: 'Ramesh Sonar', phone: '' });
    expect(karigarSchema.parse({ name: 'Ramesh', phone: '98923 40117' })).toEqual({ name: 'Ramesh', phone: '9892340117' });
    expect(karigarSchema.safeParse({ name: 'Ramesh', phone: '4011' }).success).toBe(false);
    expect(karigarSchema.safeParse({ name: '', phone: '' }).success).toBe(false);
  });
});

describe('editing an order and tapping a step (ORD-6, STA-1…4)', () => {
  const details = { deliveryDate: '2026-12-22', urgent: true, karigarId: 3, notes: '', estimate: 0 };
  const item = { category: 'Chain', metal: 'g22', weightMg: null, size: '', notes: '' } as const;

  it('keeps each item\'s id, so a photo stays with its item; new items have none', () => {
    const edit = editOrderSchema.parse({ ...details, items: [{ ...item, id: 7 }, { ...item, id: null }] });
    expect(edit.items.map((i) => i.id)).toEqual([7, null]);
    expect(editOrderSchema.safeParse({ ...details, items: [] }).success).toBe(false);
    expect(editOrderSchema.safeParse({ ...details, items: [item] }).success).toBe(false); // id must be said, even if null
  });

  it('a step tap names the step the screen showed; the karigar is only asked for when needed', () => {
    expect(stepSchema.parse({ action: 'advance', from: 'booked' })).toEqual({ action: 'advance', from: 'booked', karigarId: null });
    expect(stepSchema.parse({ action: 'advance', from: 'booked', karigarId: 4 }).karigarId).toBe(4);
    expect(stepSchema.safeParse({ action: 'advance' }).success).toBe(false);
    expect(stepSchema.safeParse({ action: 'late', from: 'booked' }).success).toBe(false); // Late is a flag, not a step
  });
});

describe('payments and the hand-over (PAY-1, PAY-3, PAY-6)', () => {
  it('takes a payment as a positive amount, Money in or Money back', () => {
    expect(paymentSchema.parse({ direction: 'back', amount: 500_000, method: 'cash', reference: ' ' })).toEqual({ direction: 'back', amount: 500_000, method: 'cash', reference: '' });
    expect(paymentSchema.safeParse({ direction: 'in', amount: 0, method: 'cash', reference: '' }).error?.issues[0]?.message).toBe('Enter the amount');
    expect(paymentSchema.safeParse({ direction: 'in', amount: -500, method: 'cash', reference: '' }).success).toBe(false); // never a minus: Money back instead
    expect(paymentSchema.safeParse({ direction: 'in', amount: 10.5, method: 'cash', reference: '' }).success).toBe(false); // whole paise
  });

  it('needs to know how money taken at the hand-over was paid', () => {
    const hand = { from: 'ready', finalAmount: null, takingNow: 2_200_000, method: null, reference: '' } as const;
    expect(handOverSchema.safeParse(hand).error?.issues[0]).toMatchObject({ path: ['method'], message: 'Pick how it was paid' });
    expect(handOverSchema.safeParse({ ...hand, method: 'upi' }).success).toBe(true);
    expect(handOverSchema.safeParse({ ...hand, takingNow: 0 }).success).toBe(true); // they pay later
    expect(handOverSchema.safeParse({ ...hand, finalAmount: 3_400_000, method: 'cash' }).success).toBe(true);
  });
});
