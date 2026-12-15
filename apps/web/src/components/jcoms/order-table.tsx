import { formatMobile } from '@jcoms/domain';
import { Money } from '@/components/jcoms/money';
import { NoteLine } from '@/components/jcoms/order-note';
import { LateFlag, StepChip, UrgentTag } from '@/components/jcoms/steps';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { shortDate } from '@/lib/format';
import type { OrderListRow } from '@/lib/orders';

/**
 * Orders as rows (OrderRow, docs/DESIGN_SYSTEM.md §9): customer (with Urgent) and items, delivery
 * date with Late, the step, and what is due. Ready orders show the mobile to call, and open ones their
 * newest note (STA-7). A row opens its order.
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
              <Td>
                {showCustomer ? (
                  <>
                    <span className="flex flex-wrap items-center gap-x-2">
                      <b>{o.customer}</b>
                      {o.urgent && open_ && <UrgentTag />}
                    </span>
                    <span className="block text-small text-ink-2">
                      {o.items}
                      {o.status === 'ready' && ` · ${formatMobile(o.mobile)}`}
                    </span>
                  </>
                ) : (
                  <span className="flex flex-wrap items-center gap-x-2">
                    <b>{o.items}</b>
                    {o.urgent && open_ && <UrgentTag />}
                  </span>
                )}
                {/* The newest note on an open order (STA-7). It takes the column's width without widening it. */}
                {o.lastNote && open_ && <NoteLine note={o.lastNote} today={today} className="mt-0.5 w-0 min-w-full" />}
              </Td>
              <Td className="whitespace-nowrap">
                {shortDate(o.deliveryDate, today)}
                <span className="block">
                  <LateFlag status={o.status} deliveryDate={o.deliveryDate} today={today} />
                </span>
              </Td>
              {showKarigar && <Td>{o.karigar ?? <span className="text-ink-2">Not yet</span>}</Td>}
              <Td>
                <StepChip status={o.status} />
              </Td>
              <Td numeric>{o.due !== 0 ? <Money value={o.due} className="font-semibold" /> : <span className="text-ink-2">Nil</span>}</Td>
            </Tr>
          );
        })}
      </tbody>
    </Table>
  );
}

