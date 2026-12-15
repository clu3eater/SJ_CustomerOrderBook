import { paiseFromDecimal, type OrderStatus } from '@jcoms/domain';
import { sql, type Kysely, type RawBuilder } from 'kysely';
import type { Database } from '../db/schema';

/**
 * Reads shared by the order list, the customer page and the mobile lookup.
 *
 * What an order still owes (PAY rules in @jcoms/domain balanceDue): the final amount once set, else the
 * estimate, less everything paid; a cancelled order owes nothing, so its payments show as money to give back.
 */
export const DUE = sql`((CASE WHEN o.status = 'cancelled' THEN 0 ELSE coalesce(o.final_amount, o.estimate) END)
  - coalesce((SELECT sum(p.amount) FROM payments p WHERE p.order_id = o.id), 0))`;

export interface OrderRow {
  orderNo: number;
  status: OrderStatus;
  deliveryDate: string;
  urgent: boolean;
  customer: string;
  mobile: string;
  /** "Ring", or "Ring + 2 more". */
  items: string;
  /** Who it is with or for; null until one is picked. */
  karigar: string | null;
  due: ReturnType<typeof paiseFromDecimal>;
  /** The newest note (STA-7): what the customer said when called, and the day they'll come. */
  lastNote: LastNote | null;
}

export interface LastNote {
  text: string;
  comingOn: string | null;
  at: string;
}

const ORDER_BY = {
  newest: sql`o.order_no DESC`,
  /** Work in hand: the nearest delivery date first. */
  soonest: sql`o.delivery_date, o.order_no`,
  /** Finished work: the latest delivery date first. */
  latest: sql`o.delivery_date DESC, o.order_no DESC`,
  /** Who owes most first. */
  due: sql`${DUE} DESC, o.delivery_date, o.order_no`,
};

/** One line per order. `where` filters `o` (orders), `c` (customers) or `k` (karigars). */
export async function orderRows(
  db: Kysely<Database>,
  where: RawBuilder<unknown> = sql`true`,
  { orderBy = 'newest', limit = 50 }: { orderBy?: keyof typeof ORDER_BY; limit?: number } = {},
): Promise<OrderRow[]> {
  const rows = await sql<{
    order_no: number;
    status: OrderStatus;
    delivery_date: string;
    urgent: boolean;
    customer: string;
    mobile: string;
    karigar: string | null;
    first_item: string;
    item_count: string;
    due: string;
    note: { text?: string; comingOn?: string | null } | null;
    note_at: Date | null;
  }>`
    SELECT o.order_no, o.status, o.delivery_date, o.urgent, c.name AS customer, c.mobile, k.name AS karigar,
           (SELECT i.category FROM order_items i WHERE i.order_id = o.id ORDER BY i.position LIMIT 1) AS first_item,
           (SELECT count(*) FROM order_items i WHERE i.order_id = o.id) AS item_count,
           ${DUE}::numeric(14, 2)::text AS due,
           n.details AS note, n.at AS note_at
    FROM orders o JOIN customers c ON c.id = o.customer_id LEFT JOIN karigars k ON k.id = o.karigar_id
    LEFT JOIN LATERAL (
      SELECT h.details, h.at FROM order_history h WHERE h.order_id = o.id AND h.kind = 'note' ORDER BY h.id DESC LIMIT 1
    ) n ON true
    WHERE ${where}
    ORDER BY ${ORDER_BY[orderBy]}
    LIMIT ${limit}`.execute(db);
  return rows.rows.map((r) => ({
    orderNo: r.order_no,
    status: r.status,
    deliveryDate: r.delivery_date,
    urgent: r.urgent,
    customer: r.customer,
    mobile: r.mobile,
    items: Number(r.item_count) > 1 ? `${r.first_item} + ${Number(r.item_count) - 1} more` : r.first_item,
    karigar: r.karigar,
    due: paiseFromDecimal(r.due),
    lastNote: r.note && r.note_at ? { text: r.note.text ?? '', comingOn: r.note.comingOn ?? null, at: r.note_at.toISOString() } : null,
  }));
}

export interface CustomerRow {
  id: number;
  name: string;
  mobile: string;
  notes: string;
  openOrders: number;
  /** What they owe across their orders; money to give back on one order doesn't cancel what another owes. */
  owes: ReturnType<typeof paiseFromDecimal>;
  orders: number;
}

/**
 * Customers with their open orders and what they owe: `recent` puts the latest order (or the latest
 * added) first; `oldest` keeps the order they were added in, for the names on one mobile number.
 */
export async function customerRows(db: Kysely<Database>, where: RawBuilder<unknown>, order: 'recent' | 'oldest' = 'recent', limit = 50): Promise<CustomerRow[]> {
  const rows = await sql<{ id: number; name: string; mobile: string; notes: string; open_orders: string; owes: string; orders: string }>`
    SELECT c.id, c.name, c.mobile, c.notes,
           count(o.id) FILTER (WHERE o.status NOT IN ('delivered', 'cancelled')) AS open_orders,
           coalesce(sum(greatest(o.due, 0)), 0)::numeric(14, 2)::text AS owes,
           count(o.id) AS orders
    FROM customers c
    LEFT JOIN LATERAL (SELECT o.id, o.status, o.created_at, ${DUE} AS due FROM orders o WHERE o.customer_id = c.id) o ON true
    WHERE ${where}
    GROUP BY c.id
    ORDER BY ${order === 'recent' ? sql`greatest(c.created_at, max(o.created_at)) DESC, c.id` : sql`c.id`}
    LIMIT ${limit}`.execute(db);
  return rows.rows.map((r) => ({
    id: r.id,
    name: r.name,
    mobile: r.mobile,
    notes: r.notes,
    openOrders: Number(r.open_orders),
    owes: paiseFromDecimal(r.owes),
    orders: Number(r.orders),
  }));
}
