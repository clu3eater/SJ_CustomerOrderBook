import { describe, expect, it } from 'vitest';
import { balanceDue, orderTotal, totalPaid } from './balance';
import { addDays, businessDate, daysBetween, isIsoDate } from './dates';
import { paise } from './money';
import { applyStatus, isOverdue, STEPS, type StatusState } from './status';

const at = (status: StatusState['status'], previousStep: StatusState['previousStep'] = null): StatusState => ({
  status,
  previousStep,
});

describe('order steps', () => {
  it('moves one tap at a time from Booked to Delivered', () => {
    let state = at('booked');
    const seen: string[] = [state.status];
    for (let i = 0; i < 3; i++) {
      const result = applyStatus(state, { type: 'advance' });
      if (!result.ok) throw new Error(result.error);
      state = result.state;
      seen.push(state.status);
    }
    expect(seen).toEqual([...STEPS]);
    expect(applyStatus(state, { type: 'advance' })).toEqual({ ok: false, error: 'order_closed' });
  });

  it('goes back one step to correct a mistake', () => {
    expect(applyStatus(at('ready'), { type: 'back' })).toMatchObject({ ok: true, from: 'ready', to: 'with_karigar' });
    expect(applyStatus(at('with_karigar'), { type: 'back' })).toMatchObject({ ok: true, to: 'booked' });
    expect(applyStatus(at('delivered'), { type: 'back' })).toMatchObject({ ok: true, to: 'ready' });
    expect(applyStatus(at('booked'), { type: 'back' })).toEqual({ ok: false, error: 'at_first_step' });
  });

  it('puts on hold and resumes at the same step', () => {
    const held = applyStatus(at('with_karigar'), { type: 'hold' });
    expect(held).toMatchObject({ ok: true, state: { status: 'on_hold', previousStep: 'with_karigar' } });
    if (!held.ok) return;
    expect(applyStatus(held.state, { type: 'advance' })).toEqual({ ok: false, error: 'on_hold' });
    expect(applyStatus(held.state, { type: 'back' })).toEqual({ ok: false, error: 'on_hold' });
    expect(applyStatus(held.state, { type: 'hold' })).toEqual({ ok: false, error: 'already_on_hold' });
    expect(applyStatus(held.state, { type: 'resume' })).toMatchObject({
      ok: true,
      state: { status: 'with_karigar', previousStep: null },
    });
    expect(applyStatus(at('booked'), { type: 'resume' })).toEqual({ ok: false, error: 'not_on_hold' });
    expect(applyStatus(at('delivered'), { type: 'hold' })).toEqual({ ok: false, error: 'order_closed' });
  });

  it('cancels from any open state and can reopen at the same step', () => {
    const cancelled = applyStatus(at('on_hold', 'ready'), { type: 'cancel' });
    expect(cancelled).toMatchObject({ ok: true, state: { status: 'cancelled', previousStep: 'ready' } });
    if (!cancelled.ok) return;
    expect(applyStatus(cancelled.state, { type: 'back' })).toEqual({ ok: false, error: 'use_reopen' });
    expect(applyStatus(cancelled.state, { type: 'reopen' })).toMatchObject({ ok: true, to: 'ready' });
    expect(applyStatus(at('booked'), { type: 'reopen' })).toEqual({ ok: false, error: 'not_cancelled' });
  });

  it('does not cancel a delivered or cancelled order', () => {
    expect(applyStatus(at('delivered'), { type: 'cancel' })).toEqual({ ok: false, error: 'order_closed' });
    expect(applyStatus(at('cancelled'), { type: 'cancel' })).toEqual({ ok: false, error: 'order_closed' });
    expect(applyStatus(at('cancelled'), { type: 'advance' })).toEqual({ ok: false, error: 'order_closed' });
  });

  it('flags late from the date, for open orders only', () => {
    expect(isOverdue('with_karigar', '2026-12-10', '2026-12-11')).toBe(true);
    expect(isOverdue('on_hold', '2026-12-10', '2026-12-11')).toBe(true);
    expect(isOverdue('ready', '2026-12-11', '2026-12-11')).toBe(false);
    expect(isOverdue('delivered', '2026-12-01', '2026-12-11')).toBe(false);
    expect(isOverdue('cancelled', '2026-12-01', '2026-12-11')).toBe(false);
  });
});

describe('money due', () => {
  const order = { status: 'with_karigar' as const, estimate: paise(11_330_000), finalAmount: null };

  it('matches the worked example in the requirements PDF', () => {
    // ₹1,13,300 total − ₹25,000 advance = ₹88,300 due
    expect(balanceDue(order, [{ amount: paise(2_500_000) }])).toBe(8_830_000);
  });

  it('uses the final amount once it is entered', () => {
    expect(orderTotal({ ...order, finalAmount: paise(11_000_000) })).toBe(11_000_000);
  });

  it('counts undone payments and refunds as negative entries', () => {
    const payments = [{ amount: paise(2_500_000) }, { amount: paise(2_500_000) }, { amount: paise(-2_500_000) }];
    expect(totalPaid(payments)).toBe(2_500_000);
  });

  it('shows a refund due on a cancelled order', () => {
    const cancelled = { ...order, status: 'cancelled' as const };
    expect(balanceDue(cancelled, [{ amount: paise(2_000_000) }])).toBe(-2_000_000);
  });
});

describe('business dates (Indian time)', () => {
  it('rolls over at midnight in India, not UTC', () => {
    expect(businessDate(new Date('2026-12-10T18:29:59Z'))).toBe('2026-12-10');
    expect(businessDate(new Date('2026-12-10T18:30:00Z'))).toBe('2026-12-11');
  });

  it('checks dates and counts days', () => {
    expect(isIsoDate('2026-02-29')).toBe(false);
    expect(isIsoDate('2028-02-29')).toBe(true);
    expect(daysBetween('2026-12-11', '2026-12-25')).toBe(14);
    expect(daysBetween('2026-12-11', '2026-12-01')).toBe(-10);
  });
});

describe('addDays', () => {
  it('counts on across months and years', () => {
    expect(addDays('2026-12-12', 7)).toBe('2026-12-19');
    expect(addDays('2026-12-25', 14)).toBe('2027-01-08');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-12-12', -12)).toBe('2026-11-30');
  });
});
