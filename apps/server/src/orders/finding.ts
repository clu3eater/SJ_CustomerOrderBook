import type { FastifyInstance } from 'fastify';
import { sql, type Kysely, type RawBuilder } from 'kysely';
import { addDays, businessDate, isOrderFilter, ORDER_FILTERS, paiseFromDecimal, searchFor, soonestFirst, type OrderFilter } from '@jcoms/domain';
import type { Database } from '../db/schema';
import { problem } from '../http';
import { customerRows, DUE, orderRows } from './queries';

/**
 * Finding orders (M4): the order list with its filters and counts (LIST-1), the Today screen
 * (TOD-1), the search box (SRCH-1) and a karigar's page (KAR-2). Reads only; nothing is saved here.
 */

/** How many orders one filter lists; older ones are found with search. */
export const LIST_LIMIT = 200;

const OPEN = sql`o.status NOT IN ('delivered', 'cancelled')`;

/** Each filter as a condition on `o` (orders). "Late" is isOverdue() in @jcoms/domain. */
function filterSql(filter: OrderFilter, today: string): RawBuilder<unknown> {
  switch (filter) {
    case 'open':
      return OPEN;
    case 'late':
      return sql`${OPEN} AND o.delivery_date < ${today}`;
    case 'ready':
      return sql`o.status = 'ready'`;
    case 'week':
      return sql`${OPEN} AND o.delivery_date BETWEEN ${today} AND ${addDays(today, 7)}`;
    case 'on_hold':
      return sql`o.status = 'on_hold'`;
    case 'delivered':
      return sql`o.status = 'delivered'`;
    case 'cancelled':
      return sql`o.status = 'cancelled'`;
    case 'all':
      return sql`true`;
  }
}

/** Orders a karigar has now: with them, or on hold while with them. */
const WITH_KARIGAR = sql`(o.status = 'with_karigar' OR (o.status = 'on_hold' AND o.previous_step = 'with_karigar'))`;

export function registerFinding(app: FastifyInstance, { db, now }: { db: Kysely<Database>; now: () => Date }): void {
  // ---- The order list (LIST-1): one filter, sorted by delivery date, with every filter's count for the chips.

  app.get<{ Querystring: { show?: string } }>('/api/v1/orders', { preHandler: app.requireStaff }, async (request) => {
    const today = businessDate(now());
    const show: OrderFilter = isOrderFilter(request.query.show) ? request.query.show : 'open';
    const counted = await sql<Record<OrderFilter, string>>`
      SELECT ${sql.join(
        ORDER_FILTERS.map((f) => sql`count(*) FILTER (WHERE ${filterSql(f.id, today)}) AS ${sql.ref(f.id)}`),
        sql`, `,
      )}
      FROM orders o`.execute(db);
    const row = counted.rows[0]!;
    const counts = Object.fromEntries(ORDER_FILTERS.map((f) => [f.id, Number(row[f.id])])) as Record<OrderFilter, number>;
    const orders = await orderRows(db, filterSql(show, today), { orderBy: soonestFirst(show) ? 'soonest' : 'latest', limit: LIST_LIMIT });
    return { today, show, counts, orders };
  });

  // ---- Today (TOD-1): late, due today or tomorrow, ready to collect, and money due.

  app.get('/api/v1/today', { preHandler: app.requireStaff }, async () => {
    const today = businessDate(now());
    const [late, soon, ready, owing, owed] = await Promise.all([
      orderRows(db, filterSql('late', today), { orderBy: 'soonest', limit: LIST_LIMIT }),
      // Ready ones are under Ready to collect, so here only the work still to finish.
      orderRows(db, sql`${OPEN} AND o.status <> 'ready' AND o.delivery_date BETWEEN ${today} AND ${addDays(today, 1)}`, { orderBy: 'soonest', limit: LIST_LIMIT }),
      orderRows(db, filterSql('ready', today), { orderBy: 'soonest', limit: LIST_LIMIT }),
      orderRows(db, sql`o.status <> 'cancelled' AND ${DUE} > 0`, { orderBy: 'due', limit: 5 }),
      sql<{ total: string; count: string }>`
        SELECT coalesce(sum(due), 0)::numeric(14, 2)::text AS total, count(*) AS count
        FROM (SELECT ${DUE} AS due FROM orders o WHERE o.status <> 'cancelled') d
        WHERE due > 0`.execute(db),
    ]);
    const { total, count } = owed.rows[0]!;
    return { today, late, soon, ready, owing: { total: paiseFromDecimal(total), count: Number(count), orders: owing } };
  });

  // ---- Search (SRCH-1): an order number, part of a mobile, or part of a name.

  app.get<{ Querystring: { q?: string } }>('/api/v1/search', { preHandler: app.requireStaff }, async (request) => {
    const wanted = searchFor(String(request.query.q ?? ''));
    if (!wanted) return { orders: [], customers: [] };
    if ('digits' in wanted) {
      const { digits } = wanted;
      const [orders, customers] = await Promise.all([
        // Order numbers have a handful of digits; a mobile has ten.
        digits.length <= 7 ? orderRows(db, sql`o.order_no::text LIKE ${`${digits}%`}`, { limit: 5 }) : [],
        digits.length >= 3 ? customerRows(db, sql`c.mobile LIKE ${`%${digits}%`}`, 'recent', 8) : [],
      ]);
      // The exact number first: 1004 before 10041.
      orders.sort((a, b) => Number(String(b.orderNo) === digits) - Number(String(a.orderNo) === digits));
      return { orders, customers };
    }
    const like = `%${wanted.name.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    return { orders: [], customers: await customerRows(db, sql`c.name ILIKE ${like}`, 'recent', 8) };
  });

  // ---- A karigar's page (KAR-2): the orders they have now, nearest delivery date first.

  app.get<{ Params: { id: string } }>('/api/v1/karigars/:id', { preHandler: app.requireStaff }, async (request, reply) => {
    const id = Number(request.params.id);
    const karigar = Number.isInteger(id)
      ? await db.selectFrom('karigars').select(['id', 'name', 'phone', 'active']).where('id', '=', id).executeTakeFirst()
      : undefined;
    if (!karigar) return problem(reply, 404, 'not_found', 'That karigar is not on the list.');
    const orders = await orderRows(db, sql`o.karigar_id = ${id} AND ${WITH_KARIGAR}`, { orderBy: 'soonest', limit: 500 });
    return { today: businessDate(now()), karigar, orders };
  });
}
