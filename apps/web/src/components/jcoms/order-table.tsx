import { formatMobile } from '@jcoms/domain';
import { Money } from '@/components/jcoms/money';
import { LateFlag, StepChip } from '@/components/jcoms/steps';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { shortDate } from '@/lib/format';
import type { OrderListRow } from '@/lib/orders';

/**
 * Orders as rows (OrderRow, docs/DESIGN_SYSTEM.md §9): number, customer and items, delivery date with
 * Late and Urgent, the step, and what is due. Ready orders show the mobile to call. A row opens its order.
 * `showKarigar`: a column for who has it (the Orders screen).
 */
export function OrderTable({
  orders,
  today,
  showCustomer = true,
  showKarigar = false,
}: {
  orders: OrderListRow[];
  today: string;
  showCustomer?: boolean;
  showKarigar?: boolean;
}) {
  const open = (orderNo: number) => (window.location.hash = `#orders/${orderNo}`);
  return (
    <Table>
      <thead>
        <tr>
          <Th>Order</Th>
          <Th>{showCustomer ? 'Customer' : 'Items'}</Th>
          <Th>Delivery</Th>
          {showKarigar && <Th>Karigar</Th>}
          <Th>Step</Th>
          <Th numeric>Due</Th>
        </tr>
      </thead>
      <tbody>
        {orders.map((o) => {
          const open_ = o.status !== 'delivered' && o.status !== 'cancelled';
          return (
            <Tr key={o.orderNo} tabIndex={0} className="cursor-pointer" onClick={() => open(o.orderNo)} onKeyDown={(e) => e.key === 'Enter' && open(o.orderNo)}>
              <Td className="tabular-nums">
                <a href={`#orders/${o.orderNo}`} className="font-semibold text-ink" tabIndex={-1}>
                  {o.orderNo}
                </a>
              </Td>
              <Td>
                {showCustomer ? (
                  <>
                    <b>{o.customer}</b>
                    <span className="block text-small text-ink-2">
                      {o.items}
                      {o.status === 'ready' && ` · ${formatMobile(o.mobile)}`}
                    </span>
                  </>
                ) : (
                  o.items
                )}
              </Td>
              <Td className="whitespace-nowrap">
                {shortDate(o.deliveryDate, today)}
                {o.urgent && open_ && <span className="block text-small font-semibold text-brand">Urgent</span>}
                <span className="block">
                  <LateFlag status={o.status} deliveryDate={o.deliveryDate} today={today} />
                </span>
              </Td>
              {showKarigar && <Td>{o.karigar ?? <span className="text-ink-2">Not yet</span>}</Td>}
              <Td>
                <StepChip status={o.status} />
              </Td>
              <Td numeric>{o.due !== 0 ? <Money value={o.due} /> : <span className="text-ink-2">—</span>}</Td>
            </Tr>
          );
        })}
      </tbody>
    </Table>
  );
}
