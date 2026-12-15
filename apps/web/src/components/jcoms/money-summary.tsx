import { paise, subtractPaise, type Paise } from '@jcoms/domain';
import { cn } from '@/lib/cn';
import { Money } from './money';

/**
 * Estimate (or final amount), URD and paid, and what is left (PAY-2, PAY-6, PAY-8). The word changes, not only the colour:
 * - Due, or Fully paid;
 * - Refund due, only once the amount is settled (cancelled, or a final amount set);
 * - before that, with no estimate: Due "Set at hand-over"; paid beyond the estimate: Paid over the estimate;
 * - on a cancelled order with nothing left to give back: Nothing owed.
 * URD (old metal taken in) has its own line when there is any; Paid is then the rest.
 */
export function MoneySummary({
  total,
  paid,
  urd = paise(0),
  totalLabel = 'Estimate',
  cancelled = false,
  settled = cancelled,
}: {
  total: Paise;
  /** Everything paid, URD included. */
  paid: Paise;
  /** The part of `paid` given as URD. */
  urd?: Paise;
  /** "Estimate", "Final amount" or "Cancelled order". */
  totalLabel?: string;
  cancelled?: boolean;
  /** Cancelled, or a final amount set: see orderMoney(). */
  settled?: boolean;
}) {
  const due = subtractPaise(total, paid);
  const noEstimate = !settled && total === 0;
  const [label, tone] = noEstimate
    ? ['Due', 'text-ink']
    : due > 0
      ? ['Due', 'text-ink']
      : due < 0
        ? settled
          ? ['Refund due', 'text-danger']
          : ['Paid over the estimate', 'text-ink']
        : [cancelled ? 'Nothing owed' : 'Fully paid', cancelled ? 'text-ink' : 'text-success'];
  const shown = (due < 0 ? subtractPaise(paid, total) : due) as Paise;

  return (
    <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-y-1.5">
      <dt className="text-ink-2">{totalLabel}</dt>
      <dd className="pl-4 text-right">{noEstimate ? <span className="text-ink-2">Not given</span> : <Money value={total} />}</dd>
      {urd !== 0 && (
        <>
          <dt className="text-ink-2">URD</dt>
          <dd className="pl-4 text-right">
            <Money value={urd} />
          </dd>
        </>
      )}
      <dt className="text-ink-2">Paid</dt>
      <dd className="pl-4 text-right">
        <Money value={subtractPaise(paid, urd)} />
      </dd>
      <dt className={cn('flex items-end border-t border-rule pt-2 font-semibold', tone)}>{label}</dt>
      <dd className={cn('border-t border-rule pt-2 pl-4 text-right', noEstimate ? 'self-end text-ink-2' : 'text-figure', tone)}>
        {noEstimate ? 'Set at hand-over' : <Money value={shown} />}
      </dd>
    </dl>
  );
}
