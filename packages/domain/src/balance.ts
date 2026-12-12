import { subtractPaise, sumPaise, ZERO_PAISE, type Paise } from './money';
import type { OrderStatus } from './status';

/**
 * Money due (PRD PAY-2).
 *
 * Payments are signed: refunds and reversing entries are negative, so the
 * history is never edited and the sum is always the money actually held.
 */
export interface OrderAmounts {
  status: OrderStatus;
  estimate: Paise;
  /** Entered at hand-over when it differs from the estimate (PAY-3); until then the estimate counts. */
  finalAmount: Paise | null;
}

export interface PaymentAmount {
  amount: Paise;
}

/** What the customer owes in total. A cancelled order owes nothing. */
export function orderTotal(order: OrderAmounts): Paise {
  if (order.status === 'cancelled') return ZERO_PAISE;
  return order.finalAmount ?? order.estimate;
}

export function totalPaid(payments: readonly PaymentAmount[]): Paise {
  return sumPaise(payments.map((p) => p.amount));
}

/** Positive: the customer still owes this. Negative: the shop owes a refund (PAY-6). */
export function balanceDue(order: OrderAmounts, payments: readonly PaymentAmount[]): Paise {
  return subtractPaise(orderTotal(order), totalPaid(payments));
}
