import { BackupNote } from '@/components/jcoms/backup-note';
import { EmptyState, PageHeader, Section, StatFigure, StatRow } from '@/components/jcoms/layout';
import { Money } from '@/components/jcoms/money';
import { OrderRows } from '@/components/jcoms/order-rows';
import { backupLine, useBackups } from '@/lib/backups';
import { dayInWords } from '@/lib/format';
import { useToday } from '@/lib/orders';
import { ordersShowing } from '@/lib/route';

/**
 * Today (TOD-1): what needs doing now. Late, due today or tomorrow, ready to collect, and who owes
 * money, each a list whose rows open the order. The figures on top open the matching filter.
 */
export function TodayScreen({ who, isOwner }: { who: string; isOwner: boolean }) {
  const query = useToday();
  const backups = useBackups(isOwner);
  if (query.isPending) return <PageHeader title="Today" />;
  if (query.isError) {
    return (
      <>
        <PageHeader title="Today" />
        <EmptyState>{query.error.message}</EmptyState>
      </>
    );
  }
  const { today, late, soon, ready, owing } = query.data;
  // A backup problem goes on top, where the owner sees it; "Backups OK" sits quietly at the bottom.
  const backup = isOwner && backups.data ? backupLine(backups.data, today) : null;

  return (
    <>
      <PageHeader title="Today" sub={`${dayInWords(today)} · signed in as ${who}`} />
      {backup && !backup.ok && <BackupNote line={backup} />}
      <StatRow>
        <StatFigure label="Late" value={late.length} tone={late.length > 0 ? 'danger' : 'normal'} href={ordersShowing('late')} />
        <StatFigure label="Due today or tomorrow" value={soon.length} />
        <StatFigure label="Ready to collect" value={ready.length} href={ordersShowing('ready')} />
        <StatFigure label={owing.count === 1 ? 'Money due on 1 order' : `Money due on ${owing.count} orders`} value={<Money value={owing.total} />} />
      </StatRow>
      <div className="grid items-start gap-7 pc:grid-cols-2">
        <div className="grid gap-7">
          <Section title="Late" hint="Delivery date passed">
            <OrderRows orders={late} today={today} empty="Nothing late." />
          </Section>
          <Section title="Due today or tomorrow" hint="Not ready yet">
            <OrderRows orders={soon} today={today} empty="Nothing else due today or tomorrow." />
          </Section>
        </div>
        <div className="grid gap-7">
          <Section title="Ready to collect" hint="Call the customer">
            <OrderRows orders={ready} today={today} mode="ready" empty="Nothing waiting to be collected." />
          </Section>
          <Section title="Money due" hint={owing.count > owing.orders.length ? `The ${owing.orders.length} who owe most` : undefined}>
            <OrderRows orders={owing.orders} today={today} mode="due" empty="Nobody owes money." />
          </Section>
        </div>
      </div>
      {backup?.ok && <BackupNote line={backup} />}
    </>
  );
}
