import { daysBetween, formatMobile, isOverdue, type Paise } from '@jcoms/domain';
import { Phone } from 'lucide-react';
import type { ReactNode } from 'react';
import { Money } from '@/components/jcoms/money';
import { cn } from '@/lib/cn';
import { shortDate } from '@/lib/format';
import type { OrderListRow } from '@/lib/orders';
import { EmptyState } from './layout';
import { NoteLine } from './order-note';
import { UrgentTag } from './steps';

type Mode = 'default' | 'late' | 'soon' | 'ready' | 'due';

/**
 * Orders as short rows (OrderRow, docs/DESIGN_SYSTEM.md §9), for the lists on Today and a karigar's
 * page. Each row: the customer's name, what it is and where it is now, and one thing on the right
 * that matters for this list. The whole row opens the order.
 *
 * - `late`: how many days late (red), and the delivery date.
 * - `soon`: Today or Tomorrow.
 * - `ready`: the mobile to call (a link of its own) and what's still to take.
 * - `due`: what is owed.
 * - `default`: Late or the delivery date, and what is due.
 *
 * An open order with a note (STA-7) shows the newest one under it, "Today: Coming Thu 17 Dec · Will bring
 * the chain", except in `due`, which is about money.
 *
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
  mode?: Mode;
  karigar?: boolean;
  /** What to say when there are none: "Nothing late." */
  empty: ReactNode;
}) {
  if (orders.length === 0) return <EmptyState>{empty}</EmptyState>;
  return (
    <ul className="-mx-2">
      {orders.map((o) => (
        <li
          key={o.orderNo}
          className="relative rounded-control px-2 transition-colors hover:bg-surface-2 [&+&]:before:absolute [&+&]:before:inset-x-2 [&+&]:before:top-0 [&+&]:before:h-px [&+&]:before:bg-rule"
        >
          <div className="flex items-center gap-3 py-3">
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-2">
                {/* The order link covers the whole row; the phone link sits above it. */}
                <a href={`#orders/${o.orderNo}`} className="min-w-0 truncate font-semibold text-ink after:absolute after:inset-0 after:rounded-control">
                  {o.customer}
                </a>
                {o.urgent && o.status !== 'delivered' && o.status !== 'cancelled' && (
                  <UrgentTag />
                )}
              </div>
              <div className="mt-0.5 truncate text-small text-ink-2">
                {o.items}
                {mode !== 'ready' && mode !== 'due' && where(o, karigar) && ` · ${where(o, karigar)}`}
                {mode === 'due' && ` · ${shortDate(o.deliveryDate, today)}`}
              </div>
              {o.lastNote && mode !== 'due' && o.status !== 'delivered' && o.status !== 'cancelled' && <NoteLine note={o.lastNote} today={today} className="mt-0.5" />}
            </div>
            <Right order={o} today={today} mode={mode} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Where the order is now, in words: "with Ramesh Soni", "not sent yet", "on hold". */
function where(o: OrderListRow, karigar: boolean): string {
  switch (o.status) {
    case 'booked':
      return karigar && o.karigar ? `for ${o.karigar}, not sent yet` : 'not sent yet';
    case 'with_karigar':
      return karigar && o.karigar ? `with ${o.karigar}` : '';
    case 'on_hold':
      return 'on hold';
    case 'ready':
      return 'ready';
    case 'delivered':
      return 'delivered';
    case 'cancelled':
      return 'cancelled';
  }
}

function Right({ order: o, today, mode }: { order: OrderListRow; today: string; mode: Mode }) {
  const late = isOverdue(o.status, o.deliveryDate, today);
  const days = late ? daysBetween(o.deliveryDate, today) : 0;
  const date = <span className="text-small text-ink-2 whitespace-nowrap">{shortDate(o.deliveryDate, today)}</span>;

  switch (mode) {
    case 'due':
      return <Money value={o.due} className="shrink-0 text-[17px] font-semibold" />;
    case 'soon':
      return (
        <span className="flex shrink-0 flex-col items-end gap-0.5">
          <span className={cn('text-small font-semibold', o.deliveryDate === today ? 'text-warning' : 'text-ink-2')}>
            {o.deliveryDate === today ? 'Today' : 'Tomorrow'}
          </span>
          <DueLine due={o.due} />
        </span>
      );
    case 'ready':
      return (
        <span className="flex shrink-0 flex-col items-end gap-0.5">
          <a
            href={`tel:+91${o.mobile}`}
            className="relative z-10 -mr-1 inline-flex h-8 items-center gap-1.5 rounded-full px-1 font-semibold text-ink tabular-nums hover:text-brand-ink hover:underline"
          >
            <Phone aria-hidden className="size-3.5 text-success" strokeWidth={2} />
            {formatMobile(o.mobile)}
          </a>
          {o.due > 0 ? <DueLine due={o.due} /> : <span className="text-small text-success">Fully paid</span>}
        </span>
      );
    case 'late':
    case 'default':
      return (
        <span className="flex shrink-0 flex-col items-end gap-0.5">
          {late ? <span className="text-small font-semibold whitespace-nowrap text-danger">{days === 1 ? '1 day late' : `${days} days late`}</span> : date}
          {mode === 'late' ? date : <DueLine due={o.due} />}
        </span>
      );
  }
}

function DueLine({ due }: { due: Paise }) {
  if (due <= 0) return null;
  return (
    <span className="text-small whitespace-nowrap text-ink-2">
      <Money value={due} className="font-semibold text-ink" /> due
    </span>
  );
}
