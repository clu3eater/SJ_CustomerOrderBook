import { ORDER_FILTERS, type OrderFilter } from '@jcoms/domain';
import { EmptyState, FilterChips, PageHeader, Section } from '@/components/jcoms/layout';
import { OrderTable } from '@/components/jcoms/order-table';
import { useOrderList } from '@/lib/orders';
import { ordersShowing } from '@/lib/route';

const EMPTY: Record<OrderFilter, string> = {
  open: 'No open orders. Tap New order to enter one from its slip.',
  late: 'Nothing late.',
  ready: 'Nothing waiting to be collected.',
  week: 'Nothing due in the next 7 days.',
  on_hold: 'Nothing on hold.',
  delivered: 'Nothing delivered yet.',
  cancelled: 'Nothing cancelled.',
  all: 'No orders yet. Tap New order to enter the first one from its slip.',
};

/**
 * Orders (LIST-1): one filter at a time, each chip with its count, sorted by delivery date. The filter
 * is in the address (#orders?show=late), so Today's figures open it and Back returns to it.
 */
export function OrdersScreen({ show }: { show: OrderFilter }) {
  const list = useOrderList(show);
  const counts = list.data?.counts;
  const label = ORDER_FILTERS.find((f) => f.id === show)!.label;
  const shown = list.data?.orders.length ?? 0;
  const total = counts?.[show] ?? 0;

  return (
    <>
      <PageHeader title="Orders" />
      <FilterChips
        label="Show orders"
        value={show}
        onValueChange={(next) => (window.location.hash = ordersShowing(next))}
        filters={ORDER_FILTERS.map((f) => ({ value: f.id, label: f.label, count: counts?.[f.id] }))}
      />
      <Section title={label} hint={show === 'delivered' || show === 'cancelled' || show === 'all' ? 'Latest delivery date first' : 'Nearest delivery date first'}>
        {list.isError ? (
          <EmptyState>{list.error.message}</EmptyState>
        ) : list.data && shown === 0 ? (
          <EmptyState>{EMPTY[show]}</EmptyState>
        ) : (
          list.data && <OrderTable orders={list.data.orders} today={list.data.today} showKarigar />
        )}
        {total > shown && shown > 0 && (
          <p className="pt-3 text-small text-ink-2">
            Showing {shown} of {total}. Search by name, mobile or order number to find the others.
          </p>
        )}
      </Section>
    </>
  );
}
