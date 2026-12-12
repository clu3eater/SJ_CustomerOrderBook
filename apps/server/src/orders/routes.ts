import type { FastifyInstance } from 'fastify';
import { sql, type Kysely, type Transaction } from 'kysely';
import {
  applyStatus,
  businessDate,
  daysBetween,
  editOrderSchema,
  gramsFromDecimal,
  gramsToDecimal,
  isOpen,
  karigarSchema,
  mg,
  newOrderSchema,
  normaliseMobile,
  paiseFromDecimal,
  paiseToDecimal,
  paise,
  STATUS_LABEL,
  stepSchema,
  type OrderStatus,
  type StatusError,
} from '@jcoms/domain';
import type { Database } from '../db/schema';
import { parse, problem, UNIQUE_VIOLATION } from '../http';
import { Refused } from '../saves';

/**
 * Karigars (KAR-1), finding a customer by mobile (ORD-4, CUS-3), saving a new order
 * (ORD-1…3, ORD-7), its steps (STA-1…4), editing it (ORD-6) and reading it for the order page.
 *
 * Money and weights leave and arrive as whole paise and milligrams.
 */
const STEP_REFUSALS: Record<StatusError, string> = {
  order_closed: 'This order is closed: it was delivered or cancelled.',
  on_hold: 'This order is on hold. Resume it first.',
  already_on_hold: 'This order is already on hold.',
  not_on_hold: 'This order is not on hold.',
  at_first_step: 'This order is at its first step already.',
  use_reopen: 'This order is cancelled. The owner can reopen it.',
  not_cancelled: 'This order is not cancelled.',
};

const notFound = (orderNo: number) => new Refused(404, 'not_found', `There is no order ${orderNo}.`);

/** Old paper-book orders may be late already, but a date years off is a typing mistake. */
function checkDeliveryDate(deliveryDate: string, at: Date): void {
  const away = daysBetween(businessDate(at), deliveryDate);
  if (away < -366 || away > 731) throw new Refused(400, 'invalid', 'Check the delivery date: it is more than a year away from today.', { path: ['deliveryDate'] });
}

async function checkKarigar(tx: Transaction<Database>, karigarId: number): Promise<void> {
  const karigar = await tx.selectFrom('karigars').select('id').where('id', '=', karigarId).where('active', '=', true).executeTakeFirst();
  if (!karigar) throw new Refused(409, 'karigar_gone', 'That karigar was just removed from the list. Pick another, or leave it for later.', { path: ['karigarId'] });
}

export function registerOrders(app: FastifyInstance, { db, now }: { db: Kysely<Database>; now: () => Date }): void {
  // ---- Karigars: everyone sees the list (to pick one); only the owner changes it.

  app.get('/api/v1/karigars', { preHandler: app.requireStaff }, async () => ({
    karigars: await db.selectFrom('karigars').select(['id', 'name', 'phone']).where('active', '=', true).orderBy(sql`lower(name)`).execute(),
  }));

  /** Two karigars with the same name would be confused on every order (unique in 0003). */
  const nameTaken = (name: string) => new Refused(409, 'name_taken', `There is already a karigar called ${name}. Add a surname or place.`, { path: ['name'] });
  const sameName = (error: unknown) => (error as { code?: string }).code === UNIQUE_VIOLATION;

  app.post('/api/v1/karigars', { preHandler: app.requireOwner }, async (request, reply) => {
    const input = parse(karigarSchema, request.body, reply);
    if (!input) return;
    return app.save(request, reply, async ({ tx, changed }) => {
      const karigar = await tx
        .insertInto('karigars')
        .values(input)
        .returning(['id', 'name', 'phone'])
        .executeTakeFirstOrThrow()
        .catch((error: unknown) => {
          throw sameName(error) ? nameTaken(input.name) : error;
        });
      changed('karigars');
      return { status: 201, body: { karigar } };
    });
  });

  app.put<{ Params: { id: string } }>('/api/v1/karigars/:id', { preHandler: app.requireOwner }, async (request, reply) => {
    const input = parse(karigarSchema, request.body, reply);
    if (!input) return;
    const id = Number(request.params.id);
    return app.save(request, reply, async ({ tx, changed }) => {
      const karigar = await tx
        .updateTable('karigars')
        .set(input)
        .where('id', '=', id)
        .where('active', '=', true)
        .returning(['id', 'name', 'phone'])
        .executeTakeFirst()
        .catch((error: unknown) => {
          throw sameName(error) ? nameTaken(input.name) : error;
        });
      if (!karigar) throw new Refused(404, 'not_found', 'That karigar is no longer on the list.');
      changed('karigars', 'orders');
      return { status: 200, body: { karigar } };
    });
  });

  /** Removed karigars stay on the orders they had; they just can't be picked any more. */
  app.delete<{ Params: { id: string } }>('/api/v1/karigars/:id', { preHandler: app.requireOwner }, async (request, reply) =>
    app.save(request, reply, async ({ tx, changed }) => {
      const result = await tx.updateTable('karigars').set({ active: false }).where('id', '=', Number(request.params.id)).where('active', '=', true).executeTakeFirst();
      if (result.numUpdatedRows === 0n) throw new Refused(404, 'not_found', 'That karigar is no longer on the list.');
      changed('karigars');
      return { status: 204 };
    }),
  );

  // ---- Customers with a mobile number: the New order screen asks as soon as 10 digits are in (ORD-4).
  // Families share numbers, so there may be more than one (CUS-3).

  app.get<{ Querystring: { mobile?: string } }>('/api/v1/customers', { preHandler: app.requireStaff }, async (request, reply) => {
    const mobile = normaliseMobile(request.query.mobile ?? '');
    if (!mobile) return problem(reply, 400, 'invalid', 'Enter the 10-digit mobile number.');
    const rows = await sql<{ id: number; name: string; notes: string; open_orders: string; owes: string }>`
      SELECT c.id, c.name, c.notes,
             count(o.id) FILTER (WHERE o.status NOT IN ('delivered', 'cancelled')) AS open_orders,
             coalesce(sum(greatest(o.due, 0)), 0)::numeric(14, 2)::text AS owes
      FROM customers c
      LEFT JOIN LATERAL (
        SELECT o.id, o.status,
               (CASE WHEN o.status = 'cancelled' THEN 0 ELSE coalesce(o.final_amount, o.estimate) END)
                 - coalesce((SELECT sum(p.amount) FROM payments p WHERE p.order_id = o.id), 0) AS due
        FROM orders o WHERE o.customer_id = c.id
      ) o ON true
      WHERE c.mobile = ${mobile}
      GROUP BY c.id
      ORDER BY c.id`.execute(db);
    return {
      customers: rows.rows.map((r) => ({ id: r.id, name: r.name, notes: r.notes, openOrders: Number(r.open_orders), owes: paiseFromDecimal(r.owes) })),
    };
  });

  // ---- A new order from the slip (ORD-1…3). One save: the customer if new, the order, its items,
  // the advance as a payment, and the history lines. The number comes from PostgreSQL (ORD-7).

  app.post('/api/v1/orders', { preHandler: app.requireStaff }, async (request, reply) => {
    const input = parse(newOrderSchema, request.body, reply);
    if (!input) return;
    return app.save(request, reply, async ({ tx, staff, now: at, history, changed }) => {
      const today = businessDate(at);
      checkDeliveryDate(input.deliveryDate, at);
      if (input.karigarId !== null) await checkKarigar(tx, input.karigarId);

      let customerId: number;
      if (input.customerId !== null) {
        // A known customer keeps their name here: families share a number (CUS-3), so a name typed
        // on this screen must never rename someone else. Names are corrected on the customer page.
        const known = await tx
          .selectFrom('customers')
          .select('id')
          .where('id', '=', input.customerId)
          .where('mobile', '=', input.mobile)
          .executeTakeFirst();
        if (!known) throw new Refused(409, 'customer_changed', 'That customer has changed. Type the mobile number again.', { path: ['mobile'] });
        customerId = known.id;
      } else {
        customerId = (await tx.insertInto('customers').values({ name: input.name, mobile: input.mobile, created_by: staff.id }).returning('id').executeTakeFirstOrThrow()).id;
      }

      const order = await tx
        .insertInto('orders')
        .values({
          customer_id: customerId,
          karigar_id: input.karigarId,
          booked_on: today,
          delivery_date: input.deliveryDate,
          urgent: input.urgent,
          notes: input.notes,
          estimate: paiseToDecimal(paise(input.estimate)),
          created_by: staff.id,
        })
        .returning(['id', 'order_no'])
        .executeTakeFirstOrThrow();

      await tx
        .insertInto('order_items')
        .values(
          input.items.map((item, i) => ({
            order_id: order.id,
            position: i + 1,
            category: item.category,
            metal: item.metal,
            weight_g: item.weightMg === null ? null : gramsToDecimal(mg(item.weightMg)),
            size: item.size,
            notes: item.notes,
          })),
        )
        .execute();
      await history({ orderId: order.id, kind: 'created', toStatus: 'booked', details: { items: input.items.length } });

      if (input.advance > 0) {
        await tx
          .insertInto('payments')
          .values({
            order_id: order.id,
            amount: paiseToDecimal(paise(input.advance)),
            method: input.advanceMethod!,
            reference: input.advanceReference,
            received_on: today,
            created_by: staff.id,
          })
          .execute();
        await history({ orderId: order.id, kind: 'payment', details: { amount: input.advance, method: input.advanceMethod, advance: true } });
      }

      changed('orders', 'customers');
      return { status: 201, body: { order: { id: order.id, orderNo: order.order_no } } };
    });
  });

  // ---- A tap on the step bar (STA-1…4). Who may do what is checked here; what may follow what is applyStatus().

  app.post<{ Params: { no: string } }>('/api/v1/orders/:no/step', { preHandler: app.requireStaff }, async (request, reply) => {
    const input = parse(stepSchema, request.body, reply);
    if (!input) return;
    const orderNo = Number(request.params.no);
    return app.save(request, reply, async ({ tx, staff, now: at, history, changed }) => {
      const order = await tx
        .selectFrom('orders')
        .select(['id', 'status', 'previous_step', 'karigar_id'])
        .where('order_no', '=', Number.isInteger(orderNo) ? orderNo : -1)
        .forUpdate()
        .executeTakeFirst();
      if (!order) throw notFound(orderNo);
      // Two devices tapping at once must not move the order two steps.
      if (order.status !== input.from) {
        throw new Refused(409, 'order_moved', `Someone just moved this order to ${STATUS_LABEL[order.status]}. Check it before you tap again.`, { status: order.status });
      }
      const ownerOnly = input.action === 'cancel' || input.action === 'reopen' || (input.action === 'back' && order.status === 'delivered');
      if (ownerOnly && staff.role !== 'owner') throw new Refused(403, 'owner_only', 'Only the owner can do this.');

      const result = applyStatus({ status: order.status, previousStep: order.previous_step }, { type: input.action });
      if (!result.ok) throw new Refused(409, result.error, STEP_REFUSALS[result.error]);

      let karigarId = order.karigar_id;
      if (input.action === 'advance' && result.to === 'with_karigar') {
        if (input.karigarId !== null) {
          await checkKarigar(tx, input.karigarId);
          karigarId = input.karigarId;
        }
        if (karigarId === null) throw new Refused(400, 'karigar_needed', 'Pick the karigar who is making it.', { path: ['karigarId'] });
      }

      await tx
        .updateTable('orders')
        .set({ status: result.state.status, previous_step: result.state.previousStep, karigar_id: karigarId, updated_at: at })
        .where('id', '=', order.id)
        .execute();
      await history({
        orderId: order.id,
        kind: 'step',
        fromStatus: result.from,
        toStatus: result.to,
        // Sending it to a karigar names them, so the history says who had it.
        details: { action: input.action, ...(result.to === 'with_karigar' && input.action === 'advance' ? { karigarId } : {}) },
      });
      changed('orders');
      return { status: 200, body: { status: result.state.status } };
    });
  });

  // ---- Editing an order (ORD-6): everything but the customer and the payments. Each save that
  // changes something adds one history line saying what was and what is.

  app.put<{ Params: { no: string } }>('/api/v1/orders/:no', { preHandler: app.requireStaff }, async (request, reply) => {
    const input = parse(editOrderSchema, request.body, reply);
    if (!input) return;
    const orderNo = Number(request.params.no);
    return app.save(request, reply, async ({ tx, staff, now: at, history, changed }) => {
      const order = await tx
        .selectFrom('orders')
        .select(['id', 'status', 'previous_step', 'delivery_date', 'urgent', 'karigar_id', 'notes', 'estimate'])
        .where('order_no', '=', Number.isInteger(orderNo) ? orderNo : -1)
        .forUpdate()
        .executeTakeFirst();
      if (!order) throw notFound(orderNo);
      if (!isOpen(order.status) && staff.role !== 'owner') {
        throw new Refused(403, 'owner_only', `This order is ${STATUS_LABEL[order.status].toLowerCase()}. Only the owner can change it now.`);
      }
      if (order.delivery_date !== input.deliveryDate) checkDeliveryDate(input.deliveryDate, at);
      if (input.karigarId !== null && input.karigarId !== order.karigar_id) await checkKarigar(tx, input.karigarId);
      if (input.karigarId === null && (order.status === 'with_karigar' || order.previous_step === 'with_karigar')) {
        throw new Refused(400, 'karigar_needed', 'The karigar has this order: pick who, or move it back a step first.', { path: ['karigarId'] });
      }

      const before = await tx.selectFrom('order_items').select(['id', 'category', 'metal', 'weight_g', 'size', 'notes']).where('order_id', '=', order.id).orderBy('position').execute();
      const known = new Set(before.map((i) => i.id));
      if (input.items.some((i) => i.id !== null && !known.has(i.id))) {
        throw new Refused(409, 'order_changed', 'This order was just changed on another device. Close it and open it again.');
      }
      const shape = (i: { category: string; metal: string; weightMg: number | null; size: string; notes: string }) => ({
        category: i.category,
        metal: i.metal,
        weightMg: i.weightMg,
        size: i.size,
        notes: i.notes,
      });
      const itemsBefore = before.map((i) => shape({ ...i, weightMg: i.weight_g === null ? null : gramsFromDecimal(i.weight_g) }));
      const itemsAfter = input.items.map(shape);
      const sameItems = JSON.stringify(itemsBefore) === JSON.stringify(itemsAfter) && input.items.every((i, n) => i.id === before[n]?.id);

      const changes: Record<string, { from: unknown; to: unknown }> = {};
      const compare = (field: string, from: unknown, to: unknown) => {
        if (from !== to) changes[field] = { from, to };
      };
      compare('deliveryDate', order.delivery_date, input.deliveryDate);
      compare('urgent', order.urgent, input.urgent);
      compare('karigarId', order.karigar_id, input.karigarId);
      compare('notes', order.notes, input.notes);
      compare('estimate', paiseFromDecimal(order.estimate), input.estimate);
      if (!sameItems) changes.items = { from: itemsBefore, to: itemsAfter };
      if (Object.keys(changes).length === 0) return { status: 200, body: { changed: false } };

      await tx
        .updateTable('orders')
        .set({
          delivery_date: input.deliveryDate,
          urgent: input.urgent,
          karigar_id: input.karigarId,
          notes: input.notes,
          estimate: paiseToDecimal(paise(input.estimate)),
          updated_at: at,
        })
        .where('id', '=', order.id)
        .execute();

      if (!sameItems) {
        const kept = input.items.flatMap((i) => (i.id === null ? [] : [i.id]));
        await tx
          .deleteFrom('order_items')
          .where('order_id', '=', order.id)
          .$if(kept.length > 0, (q) => q.where('id', 'not in', kept))
          .execute();
        // Positions are unique per order: move the kept items out of the way, then number them again.
        if (kept.length) await tx.updateTable('order_items').set({ position: sql`position + 100` }).where('order_id', '=', order.id).execute();
        for (const [n, item] of input.items.entries()) {
          const values = {
            position: n + 1,
            category: item.category,
            metal: item.metal,
            weight_g: item.weightMg === null ? null : gramsToDecimal(mg(item.weightMg)),
            size: item.size,
            notes: item.notes,
          };
          if (item.id === null) await tx.insertInto('order_items').values({ order_id: order.id, ...values }).execute();
          else await tx.updateTable('order_items').set(values).where('id', '=', item.id).execute();
        }
      }

      await history({ orderId: order.id, kind: 'edited', details: { changes } });
      changed('orders');
      return { status: 200, body: { changed: true } };
    });
  });

  // ---- The latest orders, newest first. Enough to find an order until filters and search arrive (M4).

  app.get('/api/v1/orders', { preHandler: app.requireStaff }, async () => {
    const rows = await sql<{
      order_no: number;
      status: OrderStatus;
      delivery_date: string;
      urgent: boolean;
      customer: string;
      mobile: string;
      first_item: string;
      item_count: string;
      due: string;
    }>`
      SELECT o.order_no, o.status, o.delivery_date, o.urgent, c.name AS customer, c.mobile,
             (SELECT i.category FROM order_items i WHERE i.order_id = o.id ORDER BY i.position LIMIT 1) AS first_item,
             (SELECT count(*) FROM order_items i WHERE i.order_id = o.id) AS item_count,
             ((CASE WHEN o.status = 'cancelled' THEN 0 ELSE coalesce(o.final_amount, o.estimate) END)
               - coalesce((SELECT sum(p.amount) FROM payments p WHERE p.order_id = o.id), 0))::numeric(14, 2)::text AS due
      FROM orders o JOIN customers c ON c.id = o.customer_id
      ORDER BY o.order_no DESC
      LIMIT 50`.execute(db);
    return {
      today: businessDate(now()),
      orders: rows.rows.map((r) => ({
        orderNo: r.order_no,
        status: r.status,
        deliveryDate: r.delivery_date,
        urgent: r.urgent,
        customer: r.customer,
        mobile: r.mobile,
        items: Number(r.item_count) > 1 ? `${r.first_item} + ${Number(r.item_count) - 1} more` : r.first_item,
        due: paiseFromDecimal(r.due),
      })),
    };
  });

  // ---- One order, everything the order page shows.

  app.get<{ Params: { no: string } }>('/api/v1/orders/:no', { preHandler: app.requireStaff }, async (request, reply) => {
    const orderNo = Number(request.params.no);
    if (!Number.isInteger(orderNo)) return problem(reply, 404, 'not_found', 'There is no order with that number.');
    const o = await db
      .selectFrom('orders')
      .innerJoin('customers', 'customers.id', 'orders.customer_id')
      .leftJoin('karigars', 'karigars.id', 'orders.karigar_id')
      .innerJoin('staff', 'staff.id', 'orders.created_by')
      .select([
        'orders.id', 'orders.order_no', 'orders.status', 'orders.previous_step', 'orders.booked_on', 'orders.delivery_date',
        'orders.urgent', 'orders.notes', 'orders.estimate', 'orders.final_amount', 'orders.created_at',
        'customers.id as customer_id', 'customers.name as customer_name', 'customers.mobile as customer_mobile',
        'karigars.id as karigar_id', 'karigars.name as karigar_name', 'karigars.phone as karigar_phone',
        'staff.name as created_by',
      ])
      .where('orders.order_no', '=', orderNo)
      .executeTakeFirst();
    if (!o) return problem(reply, 404, 'not_found', `There is no order ${orderNo}.`);

    const [items, payments, entries] = await Promise.all([
      db.selectFrom('order_items').selectAll().where('order_id', '=', o.id).orderBy('position').execute(),
      db
        .selectFrom('payments')
        .innerJoin('staff', 'staff.id', 'payments.created_by')
        .select(['payments.id', 'payments.amount', 'payments.method', 'payments.reference', 'payments.received_on', 'payments.reverses_payment_id', 'payments.created_at', 'staff.name as by'])
        .where('payments.order_id', '=', o.id)
        .orderBy('payments.id')
        .execute(),
      db
        .selectFrom('order_history')
        .innerJoin('staff', 'staff.id', 'order_history.staff_id')
        .select(['order_history.id', 'order_history.kind', 'order_history.from_status', 'order_history.to_status', 'order_history.details', 'order_history.at', 'staff.name as by'])
        .where('order_history.order_id', '=', o.id)
        .orderBy('order_history.id', 'desc')
        .execute(),
    ]);
    const undone = new Set(payments.map((p) => p.reverses_payment_id).filter((id): id is number => id !== null));

    return {
      today: businessDate(now()),
      order: {
        id: o.id,
        orderNo: o.order_no,
        status: o.status,
        previousStep: o.previous_step,
        bookedOn: o.booked_on,
        deliveryDate: o.delivery_date,
        urgent: o.urgent,
        notes: o.notes,
        estimate: paiseFromDecimal(o.estimate),
        finalAmount: o.final_amount === null ? null : paiseFromDecimal(o.final_amount),
        createdAt: o.created_at.toISOString(),
        createdBy: o.created_by,
        customer: { id: o.customer_id, name: o.customer_name, mobile: o.customer_mobile },
        karigar: o.karigar_id === null ? null : { id: o.karigar_id, name: o.karigar_name!, phone: o.karigar_phone! },
        items: items.map((i) => ({
          id: i.id,
          position: i.position,
          category: i.category,
          metal: i.metal,
          weightMg: i.weight_g === null ? null : gramsFromDecimal(i.weight_g),
          size: i.size,
          notes: i.notes,
        })),
        payments: payments.map((p) => ({
          id: p.id,
          amount: paiseFromDecimal(p.amount),
          method: p.method,
          reference: p.reference,
          receivedOn: p.received_on,
          reverses: p.reverses_payment_id,
          undone: undone.has(p.id),
          at: p.created_at.toISOString(),
          by: p.by,
        })),
        history: entries.map((h) => ({
          id: String(h.id),
          kind: h.kind,
          from: h.from_status,
          to: h.to_status,
          details: h.details,
          at: h.at.toISOString(),
          by: h.by,
        })),
      },
    };
  });
}
