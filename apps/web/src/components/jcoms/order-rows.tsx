import { formatMobile } from '@jcoms/domain';
import { Phone } from 'lucide-react';
import { Money } from '@/components/jcoms/money';
import { LateFlag, StepChip } from '@/components/jcoms/steps';
import { shortDate } from '@/lib/format';
import type { OrderListRow } from '@/lib/orders';
import { EmptyState } from './layout';

/**
 * Orders as short rows (OrderRow, docs/DESIGN_SYSTEM.md §9), for the narrow lists on Today and a
 * karigar's page: the customer and order number, what it is and who has it, the step and Late,
 * then the delivery date and what is due. The whole row opens the order.
 *
 * `ready`: the mobile to call instead of the karigar. `due`: the amount owed first.
 * `karigar={false}`: the karigar's own page, where their name would only repeat.
 */
export function OrderRows({
  orders,
  today,
  mode = 'default',
  karigar = true,
  empty,
}: {
  orders: OrderListRow[];
  today: string;
  mode?: 'default' | 'ready' | 'due';
  karigar?: boolean;
  /** What to say when there are none: "Nothing late." */
  empty: string;
}) {
  if (orders.length === 0) return <EmptyState>{empty}</EmptyState>;
  return (
    <ul>
      {orders.map((o) => (
        <li key={o.orderNo} className="border-b border-rule last:border-b-0">
          <a href={`#orders/${o.orderNo}`} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-0.5 py-2.5 text-ink hover:bg-surface-2">
            <span className="min-w-0">
              <b>{o.customer}</b>
              <span className="ml-1.5 text-small text-ink-2 tabular-nums">#{o.orderNo}</span>
              <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-small text-ink-2">
                <span>
                  {o.items}
                  {karigar && mode !== 'ready' && o.karigar && ` · ${o.karigar}`}
                </span>
                {mode === 'ready' && (
                  <span className="inline-flex items-center gap-1 text-ink tabular-nums">
                    <Phone aria-hidden className="size-4" strokeWidth={1.5} />
                    {formatMobile(o.mobile)}
                  </span>
                )}
                <StepChip status={o.status} />
                <LateFlag status={o.status} deliveryDate={o.deliveryDate} today={today} />
                {o.urgent && o.status !== 'delivered' && o.status !== 'cancelled' && <span className="font-semibold text-brand">Urgent</span>}
              </span>
            </span>
            <span className="flex flex-col items-end gap-0.5 text-right">
              {mode === 'due' ? (
                <>
                  <Money value={o.due} className="font-semibold" />
                  <span className="text-small text-ink-2">{shortDate(o.deliveryDate, today)}</span>
                </>
              ) : (
                <>
                  <span className="whitespace-nowrap">{shortDate(o.deliveryDate, today)}</span>
                  {o.due > 0 && (
                    <span className="text-small text-ink-2">
                      <Money value={o.due} className="font-semibold text-ink" /> due
                    </span>
                  )}
                </>
              )}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
