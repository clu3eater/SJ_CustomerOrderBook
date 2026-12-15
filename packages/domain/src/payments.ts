/**
 * How a payment was made (PRD PAY-1). URD is old gold or silver the customer gives in exchange
 * (PAY-8, D43): a way of paying with the amount agreed for it; the app does not value it (D24).
 * Its id stays `old_gold`, as saved on payments since the start; only the shop's word changed.
 */
export const PAYMENT_METHODS = [
  { id: 'cash', label: 'Cash' },
  { id: 'upi', label: 'UPI' },
  { id: 'card', label: 'Card' },
  { id: 'bank', label: 'Bank' },
  { id: 'old_gold', label: 'URD' },
] as const;

/** URD: old metal taken in exchange (PAY-8). New order takes it apart from the advance. */
export const URD_METHOD = 'old_gold' satisfies (typeof PAYMENT_METHODS)[number]['id'];

export type PaymentMethod = (typeof PAYMENT_METHODS)[number]['id'];

export function isPaymentMethod(value: string): value is PaymentMethod {
  return PAYMENT_METHODS.some((m) => m.id === value);
}

export function paymentMethodLabel(id: PaymentMethod): string {
  const found = PAYMENT_METHODS.find((m) => m.id === id);
  if (!found) throw new RangeError(`Unknown payment method: ${id}`);
  return found.label;
}
