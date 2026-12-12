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
    expect(words(line('step', { action: 'advance', karigarId: 3 }, 'booked', 'with_karigar'))).toBe('Sent to Ramesh');
    expect(words(line('step', { action: 'advance', karigarId: 9 }, 'booked', 'with_karigar'))).toBe('Sent to the karigar');
    expect(words(line('step', { action: 'advance' }, 'with_karigar', 'ready'))).toBe('Marked Ready');
    expect(words(line('step', { action: 'back' }, 'ready', 'with_karigar'))).toBe('Moved back to With karigar');
    expect(words(line('step', { action: 'hold' }, 'ready', 'on_hold'))).toBe('Put on hold');
    expect(words(line('step', { action: 'resume' }, 'on_hold', 'ready'))).toBe('Taken off hold, at Ready');
    expect(words(line('step', { action: 'cancel' }, 'booked', 'cancelled'))).toBe('Cancelled');
  });

  it('says how much was paid and how', () => {
    expect(words(line('payment', { amount: 1_000_000, method: 'upi', advance: true }))).toBe('Advance ₹10,000, UPI');
    expect(words(line('payment', { amount: 450_050, method: 'cash' }))).toBe('Payment ₹4,500.50, Cash');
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
  });
});
