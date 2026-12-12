/**
 * How a payment was made (PRD PAY-1). Old gold is just a way of paying with an
 * amount; the app does not value it (D24).
 */
export const PAYMENT_METHODS = [
  { id: 'cash', label: 'Cash' },
  { id: 'upi', label: 'UPI' },
  { id: 'card', label: 'Card' },
  { id: 'bank', label: 'Bank' },
  { id: 'old_gold', label: 'Old gold' },
] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number]['id'];

export function isPaymentMethod(value: string): value is PaymentMethod {
  return PAYMENT_METHODS.some((m) => m.id === value);
}

export function paymentMethodLabel(id: PaymentMethod): string {
  const found = PAYMENT_METHODS.find((m) => m.id === id);
  if (!found) throw new RangeError(`Unknown payment method: ${id}`);
  return found.label;
}
