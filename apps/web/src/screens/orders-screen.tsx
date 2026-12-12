import { EmptyState, PageHeader, Section } from '@/components/jcoms/layout';
import { OrderTable } from '@/components/jcoms/order-table';
import { useOrderList } from '@/lib/orders';

/** The latest 50 orders, newest first. Filters (Open, Late, Ready…) and search come in M4 (LIST-1, SRCH-1). */
export function OrdersScreen() {
  const list = useOrderList();
  return (
    <>
      <PageHeader title="Orders" />
      <Section title="Latest orders" hint="Newest first">
        {list.isError ? (
          <EmptyState>{list.error.message}</EmptyState>
        ) : list.data?.orders.length === 0 ? (
          <EmptyState>No orders yet. Tap New order to enter the first one from its slip.</EmptyState>
        ) : (
          list.data && <OrderTable orders={list.data.orders} today={list.data.today} />
        )}
      </Section>
    </>
  );
}
