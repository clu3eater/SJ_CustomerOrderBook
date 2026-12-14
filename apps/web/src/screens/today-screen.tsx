import { daysBetween, sumPaise } from '@jcoms/domain';
import { ArrowRight, CircleCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { BackupNote } from '@/components/jcoms/backup-note';
import { EmptyState, PageHeader, Section, StatFigure, StatRow } from '@/components/jcoms/layout';
import { Money } from '@/components/jcoms/money';
import { OrderRows } from '@/components/jcoms/order-rows';
import { RateStrip } from '@/components/jcoms/rate-strip';
import { backupLine, useBackups } from '@/lib/backups';
import { dayInWords } from '@/lib/format';
import { useToday } from '@/lib/orders';
import { useRateBoard } from '@/lib/rates';
import { ordersShowing } from '@/lib/route';

/**
 * Today (TOD-1): what needs doing now. Today's metal rates on top (RATE-2), then four figures in a
 * strip (each says one more thing and opens its list), then Late and Due today or tomorrow on the left, Ready to collect (with the number
 * to call) and who owes most on the right. Every row opens its order.
 */
export function TodayScreen({ isOwner, offline = false }: { who: string; isOwner: boolean; offline?: boolean }) {
  const query = useToday();
  const rates = useRateBoard();
  const backups = useBackups(isOwner);
  const title = 'Today';
  if (query.isPending) return <PageHeader title={title} />;
  if (query.isError) {
    return (
      <>
        <PageHeader title={title} />
        <EmptyState>{query.error.message}</EmptyState>
      </>
    );
  }
  const { today, late, soon, ready, owing } = query.data;
  // A backup problem goes on top, where the owner sees it; "Backups OK" sits quietly at the bottom.
  const backup = isOwner && backups.data ? backupLine(backups.data, today) : null;

  const oldest = late.length > 0 ? Math.max(...late.map((o) => daysBetween(o.deliveryDate, today))) : 0;
  const dueToday = soon.filter((o) => o.deliveryDate === today).length;
  const toTake = sumPaise(ready.map((o) => o.due));

  return (
    <>
      {/* Today's rate beside the title on a PC, under it on the iPad and phone (RATE-2). */}
      <div className="grid items-start gap-5 pc:grid-cols-[auto_minmax(0,1fr)]">
        <PageHeader title={title} sub={dayInWords(today)} />
        {rates.data && <RateStrip board={rates.data} offline={offline} />}
      </div>
      {backup && !backup.ok && <BackupNote line={backup} />}

      <StatRow>
        <StatFigure
          label="Late"
          value={late.length}
          tone={late.length > 0 ? 'danger' : 'normal'}
          detail={late.length === 0 ? 'Nothing late' : oldest === 1 ? 'Oldest 1 day late' : `Oldest ${oldest} days late`}
          href={ordersShowing('late')}
        />
        <StatFigure
          label="Due today or tomorrow"
          value={soon.length}
          detail={soon.length === 0 ? 'Nothing due' : `${dueToday} today, ${soon.length - dueToday} tomorrow`}
          href={ordersShowing('week')}
        />
        <StatFigure
          label="Ready to collect"
          value={ready.length}
          detail={ready.length === 0 ? 'Nothing waiting' : toTake > 0 ? <><Money value={toTake} /> to take</> : 'All paid'}
          href={ordersShowing('ready')}
        />
        <StatFigure
          label="Money due"
          value={<Money value={owing.total} />}
          tone="strong"
          detail={owing.count === 1 ? 'On 1 order' : `On ${owing.count} orders`}
        />
      </StatRow>

      <div className="grid items-start gap-5 pc:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="grid gap-5">
          <Section title="Late" hint="Most late first" action={late.length > 0 && <SeeAll href={ordersShowing('late')} />}>
            <OrderRows orders={late} today={today} mode="late" empty={<AllClear>Nothing late.</AllClear>} />
          </Section>
          <Section title="Due today or tomorrow" hint="Not ready yet">
            <OrderRows orders={soon} today={today} mode="soon" empty={<AllClear>Nothing else due today or tomorrow.</AllClear>} />
          </Section>
        </div>
        <div className="grid gap-5">
          <Section title="Ready to collect" hint="Call the customer" action={ready.length > 0 && <SeeAll href={ordersShowing('ready')} />}>
            <OrderRows orders={ready} today={today} mode="ready" empty="Nothing waiting to be collected." />
          </Section>
          <Section title="Money due" hint={owing.count > owing.orders.length ? `The ${owing.orders.length} who owe most` : undefined}>
            <OrderRows orders={owing.orders} today={today} mode="due" empty={<AllClear>Nobody owes money.</AllClear>} />
            {owing.count > 0 && (
              <p className="mt-1 flex items-baseline justify-between border-t-2 border-ink pt-3 pb-1">
                <span className="text-small font-semibold text-ink-2">{owing.count === 1 ? 'In all, on 1 order' : `In all, on ${owing.count} orders`}</span>
                <Money value={owing.total} className="text-[17px] font-bold text-brand-ink" />
              </p>
            )}
          </Section>
        </div>
      </div>

      {backup?.ok && <BackupNote line={backup} />}
    </>
  );
}

function SeeAll({ href }: { href: string }) {
  return (
    <a href={href} className="inline-flex items-center gap-1 text-small font-medium text-brand-ink hover:underline">
      See all
      <ArrowRight aria-hidden className="size-4" strokeWidth={1.75} />
    </a>
  );
}

/** An empty list that is good news. */
function AllClear({ children }: { children: ReactNode }) {
  return (
    <span className="flex items-center gap-2">
      <CircleCheck aria-hidden className="size-[18px] shrink-0 text-success" strokeWidth={1.75} />
      {children}
    </span>
  );
}
