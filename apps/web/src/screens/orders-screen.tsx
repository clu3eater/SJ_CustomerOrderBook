import { formatMobile } from '@jcoms/domain';
import { EmptyState, PageHeader, Section } from '@/components/jcoms/layout';
import { Money } from '@/components/jcoms/money';
import { LateFlag, StepChip } from '@/components/jcoms/steps';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { shortDate } from '@/lib/format';
import { useOrderList } from '@/lib/orders';

/**
 * The latest 50 orders, newest first. Filters (Open, Late, Ready…) and search come in M4 (LIST-1, SRCH-1).
 * The whole row opens the order.
 */
export function OrdersScreen() {
  const list = useOrderList();
  const open = (orderNo: number) => (window.location.hash = `#orders/${orderNo}`);

  return (
    <>
      <PageHeader title="Orders" />
      <Section title="Latest orders" hint="Newest first">
        {list.isError ? (
          <EmptyState>{list.error.message}</EmptyState>
        ) : list.data?.orders.length === 0 ? (
          <EmptyState>No orders yet. Tap New order to enter the first one from its slip.</EmptyState>
        ) : (
          list.data && (
            <Table>
              <thead>
                <tr>
                  <Th>Order</Th>
                  <Th>Customer</Th>
                  <Th>Delivery</Th>
                  <Th>Step</Th>
                  <Th numeric>Due</Th>
                </tr>
              </thead>
              <tbody>
                {list.data.orders.map((o) => (
                  <Tr
                    key={o.orderNo}
                    tabIndex={0}
                    className="cursor-pointer"
                    onClick={() => open(o.orderNo)}
                    onKeyDown={(e) => e.key === 'Enter' && open(o.orderNo)}
                  >
                    <Td className="tabular-nums">
                      <a href={`#orders/${o.orderNo}`} className="font-semibold text-ink" tabIndex={-1}>
                        {o.orderNo}
                      </a>
                    </Td>
                    <Td>
                      <b>{o.customer}</b>
                      <span className="block text-small text-ink-2">
                        {o.items}
                        {o.status === 'ready' && ` · ${formatMobile(o.mobile)}`}
                      </span>
                    </Td>
                    <Td className="whitespace-nowrap">
                      {shortDate(o.deliveryDate, list.data.today)}
                      {o.urgent && o.status !== 'delivered' && o.status !== 'cancelled' && <span className="block text-small font-semibold text-brand">Urgent</span>}
                      <span className="block">
                        <LateFlag status={o.status} deliveryDate={o.deliveryDate} today={list.data.today} />
                      </span>
                    </Td>
                    <Td>
                      <StepChip status={o.status} />
                    </Td>
                    <Td numeric>{o.due > 0 ? <Money value={o.due} /> : <span className="text-ink-2">—</span>}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )
        )}
      </Section>
    </>
  );
}
