import { formatMobile, isOverdue } from '@jcoms/domain';
import { ChevronLeft } from 'lucide-react';
import { EmptyState, PageHeader, Section, StatFigure, StatRow } from '@/components/jcoms/layout';
import { OrderRows } from '@/components/jcoms/order-rows';
import { useKarigar } from '@/lib/orders';

/**
 * A karigar's page (KAR-2): the orders they have now (with them, or on hold while with them), late
 * ones first and marked. For a karigar's visit: what to chase, and what is due back when.
 */
export function KarigarScreen({ karigarId }: { karigarId: number }) {
  const query = useKarigar(karigarId);
  const back = (
    <a href="#karigars" className="-mb-4 inline-flex items-center gap-1 justify-self-start text-ink-2 hover:text-ink">
      <ChevronLeft aria-hidden className="size-[18px]" strokeWidth={1.5} />
      Karigars
    </a>
  );
  if (query.isPending) return back;
  if (query.isError) {
    return (
      <>
        {back}
        <EmptyState>{query.error.message}</EmptyState>
      </>
    );
  }
  const { today, karigar, orders } = query.data;
  const late = orders.filter((o) => isOverdue(o.status, o.deliveryDate, today));
  const onTime = orders.filter((o) => !isOverdue(o.status, o.deliveryDate, today));
  const sub = [karigar.phone && formatMobile(karigar.phone), !karigar.active && 'Removed from the list'].filter(Boolean).join(' · ');

  return (
    <>
      {back}
      <PageHeader title={karigar.name} sub={sub || undefined} />
      <StatRow>
        <StatFigure label="With them now" value={orders.length} />
        <StatFigure label="Late" value={late.length} tone={late.length > 0 ? 'danger' : 'normal'} />
      </StatRow>
      {late.length > 0 && (
        <Section title="Late" hint="Delivery date passed">
          <OrderRows orders={late} today={today} karigar={false} empty="Nothing late." />
        </Section>
      )}
      <Section title={late.length > 0 ? 'Not late yet' : 'With them now'} hint="Nearest delivery date first">
        <OrderRows orders={onTime} today={today} karigar={false} empty={late.length > 0 ? 'Nothing else.' : `${karigar.name} has no orders right now.`} />
      </Section>
    </>
  );
}
