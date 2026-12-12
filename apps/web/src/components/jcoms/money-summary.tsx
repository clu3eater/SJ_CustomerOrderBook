import { subtractPaise, type Paise } from '@jcoms/domain';
import { cn } from '@/lib/cn';
import { Money } from './money';

/**
 * Estimate (or final amount), paid, and what is left: Due, Refund due or Fully paid
 * (on a cancelled order with nothing left to give back: Nothing owed).
 * The word changes, not only the colour.
 */
export function MoneySummary({
  total,
  paid,
  totalLabel = 'Estimate',
  cancelled = false,
}: {
  total: Paise;
  paid: Paise;
  /** "Estimate", "Final amount" or "Cancelled order". */
  totalLabel?: string;
  cancelled?: boolean;
}) {
  const due = subtractPaise(total, paid);
  const [label, tone] =
    due > 0 ? ['Due', 'text-ink'] : due < 0 ? ['Refund due', 'text-danger'] : [cancelled ? 'Nothing owed' : 'Fully paid', cancelled ? 'text-ink' : 'text-success'];
  const shown = (due < 0 ? subtractPaise(paid, total) : due) as Paise;

  return (
    <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-y-1.5">
      <dt className="text-ink-2">{totalLabel}</dt>
      <dd className="pl-4 text-right">
        <Money value={total} />
      </dd>
      <dt className="text-ink-2">Paid</dt>
      <dd className="pl-4 text-right">
        <Money value={paid} />
      </dd>
      <dt className={cn('flex items-end border-t border-rule pt-2 font-semibold', tone)}>{label}</dt>
      <dd className={cn('border-t border-rule pt-2 pl-4 text-right text-figure', tone)}>
        <Money value={shown} />
      </dd>
    </dl>
  );
}
