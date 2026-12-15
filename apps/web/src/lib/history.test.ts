import { describe, expect, it } from 'vitest';
import { describeHistory } from './history';
import type { HistoryLine } from './orders';

const line = (kind: HistoryLine['kind'], details: Record<string, unknown>, from: HistoryLine['from'] = null, to: HistoryLine['to'] = null): HistoryLine => ({
  id: '1',
  kind,
  from,
  to,
  details,
  at: '2026-12-12T05:00:00Z',
  by: 'Asha',
});
const words = (l: HistoryLine) => describeHistory(l, { today: '2026-12-12', karigarName: (id) => (id === 3 ? 'Ramesh' : undefined) });

describe('an order\'s history in shop words', () => {
  it('says what happened to the order', () => {
    expect(words(line('created', { items: 1 }, null, 'booked'))).toBe('Order entered');
    expect(words(line('created', { items: 3 }, null, 'booked'))).toBe('Order entered, 3 items');
    expect(words(line('created', { items: 1, paperBook: true }, null, 'booked'))).toBe('Entered as an old order');
    expect(words(line('created', { items: 2, paperBook: true }, null, 'with_karigar'))).toBe('Entered as an old order, at With karigar');
    expect(words(line('step', { action: 'advance', karigarId: 3 }, 'booked', 'with_karigar'))).toBe('Sent to Ramesh');
    expect(words(line('step', { action: 'advance', karigarId: 9 }, 'booked', 'with_karigar'))).toBe('Sent to the karigar');
    expect(words(line('step', { action: 'advance' }, 'with_karigar', 'ready'))).toBe('Marked Ready');
    expect(words(line('step', { action: 'back' }, 'ready', 'with_karigar'))).toBe('Moved back to With karigar');
    expect(words(line('step', { action: 'hold' }, 'ready', 'on_hold'))).toBe('Put on hold');
    expect(words(line('step', { action: 'resume' }, 'on_hold', 'ready'))).toBe('Taken off hold, at Ready');
    expect(words(line('step', { action: 'cancel' }, 'booked', 'cancelled'))).toBe('Cancelled');
    expect(words(line('step', { action: 'advance' }, 'ready', 'delivered'))).toBe('Handed over');
    expect(words(line('step', { action: 'advance', finalAmount: 3_450_000 }, 'ready', 'delivered'))).toBe('Handed over, final amount ₹34,500');
  });

  it('says how much was paid and how', () => {
    expect(words(line('payment', { amount: 1_000_000, method: 'upi', advance: true }))).toBe('Advance ₹10,000, UPI');
    expect(words(line('payment', { amount: 1_000_000, method: 'cash', advance: true, beforeGoLive: true }))).toBe('Advance ₹10,000, Cash, paid before go-live');
    expect(words(line('payment', { amount: 450_050, method: 'cash' }))).toBe('Payment ₹4,500.50, Cash');
    expect(words(line('payment', { amount: -1_000_000, method: 'cash' }))).toBe('Money back ₹10,000, Cash');
    expect(words(line('payment_undone', { amount: 500_000, method: 'cash' }))).toBe('Payment of ₹5,000 undone');
    expect(words(line('payment_undone', { amount: -500_000, method: 'cash' }))).toBe('Money back of ₹5,000 undone');
    // URD, old metal taken in (PAY-8), with the advance or later.
    expect(words(line('payment', { amount: 2_000_000, method: 'old_gold', advance: true }))).toBe('URD ₹20,000');
    expect(words(line('payment', { amount: 2_000_000, method: 'old_gold', advance: true, beforeGoLive: true }))).toBe('URD ₹20,000, paid before go-live');
    expect(words(line('payment', { amount: 300_000, method: 'old_gold' }))).toBe('URD ₹3,000');
    expect(words(line('payment', { amount: -300_000, method: 'old_gold' }))).toBe('Money back ₹3,000, URD');
  });

  it('says what an edit changed, from what to what', () => {
    expect(
      words(
        line('edited', {
          changes: {
            items: { from: [], to: [] },
            estimate: { from: 3_200_000, to: 3_500_000 },
            deliveryDate: { from: '2026-12-20', to: '2026-12-24' },
            urgent: { from: false, to: true },
          },
        }),
      ),
    ).toBe('Delivery date Sun 20 Dec → Thu 24 Dec; Marked urgent; Estimate ₹32,000 → ₹35,000; Items changed');
    expect(words(line('edited', { changes: { karigarId: { from: null, to: 3 } } }))).toBe('Karigar: Ramesh');
    expect(words(line('edited', { changes: { karigarId: { from: 3, to: null } } }))).toBe('Karigar taken off');
    expect(words(line('edited', { changes: { salesperson: { from: 'Asha', to: 'Kiran' } } }))).toBe('Salesperson: Kiran');
    expect(words(line('edited', { changes: { finalAmount: { from: 3_000_000, to: 3_100_000 } } }))).toBe('Final amount ₹30,000 → ₹31,000');
    expect(words(line('edited', { changes: { finalAmount: { from: null, to: 3_100_000 } } }))).toBe('Final amount set to ₹31,000');
    expect(words(line('edited', { changes: { finalAmount: { from: 3_100_000, to: null } } }))).toBe('Final amount taken off');
  });

  it('says what the customer said when called, and the day they will come (STA-7)', () => {
    expect(words(line('note', { text: 'No answer', comingOn: null }))).toBe('Note: No answer');
    expect(words(line('note', { text: 'Will bring the old chain', comingOn: '2026-12-14' }))).toBe('Note: Will bring the old chain · coming Mon 14 Dec');
    expect(words(line('note', { text: '', comingOn: '2026-12-14' }))).toBe('Note: coming Mon 14 Dec');
  });
});
