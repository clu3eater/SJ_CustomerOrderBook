import { negatePaise, paymentMethodLabel } from '@jcoms/domain';
import { dateTime } from '@/lib/format';
import type { OrderPayment } from '@/lib/orders';
import { cn } from '@/lib/cn';
import { Money } from './money';

/**
 * The payments on an order (PaymentList, PAY-1…6), oldest first. An undone payment stays,
 * struck through and labelled "undone"; the entry that undid it is not listed, as it only
 * cancels that one out. Undo is a text button for the owner only (PAY-4).
 */
export function PaymentList({
  payments,
  today,
  onUndo,
}: {
  payments: OrderPayment[];
  today: string;
  /** Given for the owner only. */
  onUndo?: (payment: OrderPayment) => void;
}) {
  const undoneBy = new Map(payments.filter((p) => p.reverses !== null).map((p) => [p.reverses!, p.by]));
  const shown = payments.filter((p) => p.reverses === null);
  if (shown.length === 0) return null;

  return (
    <ul className="mt-4">
      {shown.map((p) => {
        const back = p.amount < 0;
        return (
          <li key={p.id} className="flex items-start justify-between gap-4 border-b border-rule py-2 last:border-b-0">
            <span className={cn(p.undone && 'text-ink-2')}>
              <span className={cn(p.undone && 'line-through')}>
                {back && 'Money back '}
                <Money value={back ? negatePaise(p.amount) : p.amount} className="font-semibold" /> {paymentMethodLabel(p.method)}
                {p.reference && ` · ref ${p.reference}`}
              </span>
              <span className="block text-small text-ink-2">
                {dateTime(p.at, today)} · {p.by}
                {p.beforeGoLive && ' · paid before go-live'}
                {p.undone && ` · undone by ${undoneBy.get(p.id) ?? 'the owner'}`}
              </span>
            </span>
            {onUndo && !p.undone && (
              <button type="button" onClick={() => onUndo(p)} className="shrink-0 text-danger underline underline-offset-2 hover:text-ink">
                Undo<span className="sr-only"> this payment</span>
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
