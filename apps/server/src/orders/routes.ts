import type { FastifyInstance } from 'fastify';
import { sql, type Kysely, type Transaction } from 'kysely';
import {
  applyStatus,
  businessDate,
  daysBetween,
  editOrderSchema,
  findName,
  gramsFromDecimal,
  gramsToDecimal,
  isOpen,
  itemNames,
  karigarSchema,
  mg,
  newOrderSchema,
  orderNoteSchema,
  paiseFromDecimal,
  paiseToDecimal,
  paise,
  STATUS_LABEL,
  stepSchema,
  URD_METHOD,
  type PaymentMethod,
  type StatusError,
} from '@jcoms/domain';
import type { Database } from '../db/schema';
import { parse, problem, UNIQUE_VIOLATION } from '../http';
import { Refused, type SaveContext } from '../saves';
import { registerCustomers } from './customers';
import { registerFinding } from './finding';
import { registerPayments } from './payments';
import { attachPhoto, registerPhotos } from './photos';
import { checkMetals } from '../rates';
import { paperBookOn } from '../settings';

/**
 * Karigars (KAR-1), customers (customers.ts), saving a new order
 * (ORD-1…3, ORD-7), its steps (STA-1…4), notes after calling the customer (STA-7), editing it (ORD-6)
 * and reading it for the order page.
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

/** The salesperson picked (ORD-8): someone on the staff list now. Gives their name for the history. */
async function checkSalesperson(tx: Transaction<Database>, staffId: number): Promise<string> {
  const person = await tx.selectFrom('staff').select('name').where('id', '=', staffId).where('active', '=', true).executeTakeFirst();
  if (!person) throw new Refused(409, 'salesperson_gone', 'That person was just removed from the staff list. Pick someone else.', { path: ['salespersonId'] });
  return person.name;
}

/**
 * A karigar typed where one is picked, who wasn't on the list (D38): anyone saving an order adds
 * them, by name only, in the same save. If the name is on the list by now (another device, or a
 * different case), that karigar is used instead.
 */
async function addKarigar(tx: Transaction<Database>, name: string, changed: SaveContext['changed']): Promise<number> {
  const named = () => tx.selectFrom('karigars').select('id').where(sql<boolean>`lower(name) = lower(${name})`).where('active', '=', true).executeTakeFirst();
  const found = await named();
  if (found) return found.id;
  const added = await tx
    .insertInto('karigars')
    .values({ name })
    .onConflict((oc) => oc.expression(sql`lower(name)`).where('active', '=', true).doNothing())
    .returning('id')
    .executeTakeFirst();
  changed('karigars');
  return added?.id ?? (await named())!.id;
}

/** Every name on the "What" list (ORD-2, D38): the usual items, then every name used on an order. */
async function knownItemNames(db: Kysely<Database> | Transaction<Database>): Promise<string[]> {
  const used = await db.selectFrom('order_items').select('category').distinct().orderBy('category').execute();
  return itemNames(used.map((r) => r.category));
}

/** A typed item name that is on the list, ignoring case, takes the list's spelling, so each is listed once. */
async function withKnownNames<T extends { category: string }>(tx: Transaction<Database>, items: T[]): Promise<T[]> {
  const known = await knownItemNames(tx);
  return items.map((item) => ({ ...item, category: findName(item.category, known) ?? item.category }));
}

export function registerOrders(app: FastifyInstance, { db, now }: { db: Kysely<Database>; now: () => Date }): void {
  registerCustomers(app, { db, now });
  registerPhotos(app, { db });
  registerPayments(app);
  registerFinding(app, { db, now });

  // ---- Karigars: everyone sees the list (to pick one); only the owner changes it here.
  // Anyone saving an order can add a karigar by typing a new name (addKarigar, D38).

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

  // ---- The "What" list for items (ORD-2, D38). It changes only when an order is saved, so the
  // screens keep it under the 'orders' topic.

  app.get('/api/v1/item-names', { preHandler: app.requireStaff }, async () => ({ names: await knownItemNames(db) }));

  // ---- A new order from the slip (ORD-1…3, ORD-8). One save: the customer if new, a karigar typed as
  // new, the order with its salesperson, its items, the URD and the advance as payments (PAY-8), and
  // the history lines. The number comes from PostgreSQL (ORD-7).

  app.post('/api/v1/orders', { preHandler: app.requireStaff }, async (request, reply) => {
    const input = parse(newOrderSchema, request.body, reply);
    if (!input) return;
    return app.save(request, reply, async ({ tx, staff, now: at, history, changed }) => {
      const today = businessDate(at);
      checkDeliveryDate(input.deliveryDate, at);
      const salespersonId = input.salespersonId ?? staff.id;
      if (input.salespersonId !== null) await checkSalesperson(tx, input.salespersonId);
      if (input.karigarId !== null) await checkKarigar(tx, input.karigarId);
      const karigarId = input.newKarigar ? await addKarigar(tx, input.newKarigar, changed) : input.karigarId;
      const items = await withKnownNames(tx, input.items);
      await checkMetals(tx, items);
      // The form was opened while the owner had entering old orders on (MIG-1); it has been switched off since.
      if (input.paperBook && !(await paperBookOn(tx))) {
        throw new Refused(409, 'paper_book_off', 'Entering old orders has been switched off. Go back and start the order again.');
      }
      const status = input.paperBook ? input.stepNow : 'booked';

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
          karigar_id: karigarId,
          booked_on: today,
          delivery_date: input.deliveryDate,
          urgent: input.urgent,
          notes: input.notes,
          estimate: paiseToDecimal(paise(input.estimate)),
          status,
          from_paper_book: input.paperBook,
          salesperson_id: salespersonId,
          created_by: staff.id,
        })
        .returning(['id', 'order_no'])
        .executeTakeFirstOrThrow();

      const itemIds = await tx
        .insertInto('order_items')
        .values(
          items.map((item, i) => ({
            order_id: order.id,
            position: i + 1,
            category: item.category,
            metal: item.metal,
            weight_g: item.weightMg === null ? null : gramsToDecimal(mg(item.weightMg)),
            size: item.size,
            notes: item.notes,
            rate: item.rate === null ? null : paiseToDecimal(paise(item.rate)),
            rate_unit: item.rateUnit,
          })),
        )
        .returning('id')
        .execute();
      for (const [i, item] of items.entries()) {
        if (item.photoId !== null) await attachPhoto(tx, item.photoId, itemIds[i]!.id, ['items', i, 'photoId']);
      }
      await history({
        orderId: order.id,
        kind: 'created',
        toStatus: status,
        details: input.paperBook ? { items: input.items.length, paperBook: true } : { items: input.items.length },
      });

      // URD first, then the advance: two payments, so the order page shows each (PAY-8).
      const taken: { amount: number; method: PaymentMethod; reference: string }[] = [
        { amount: input.urd, method: URD_METHOD, reference: '' },
        { amount: input.advance, method: input.advanceMethod!, reference: input.advanceReference },
      ];
      for (const { amount, method, reference } of taken.filter((t) => t.amount > 0)) {
        await tx
          .insertInto('payments')
          .values({
            order_id: order.id,
            amount: paiseToDecimal(paise(amount)),
            method,
            reference,
            received_on: today,
            before_go_live: input.paperBook,
            created_by: staff.id,
          })
          .execute();
        await history({
          orderId: order.id,
          kind: 'payment',
          details: { amount, method, advance: true, ...(input.paperBook && { beforeGoLive: true }) },
        });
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
        if (input.newKarigar) {
          karigarId = await addKarigar(tx, input.newKarigar, changed);
        } else if (input.karigarId !== null) {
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

  // ---- A note on an open order (STA-7, D44): what the customer said when called, and the day
  // they'll come. Kept in the order's history; the newest one shows on the order and in the lists.

  app.post<{ Params: { no: string } }>('/api/v1/orders/:no/notes', { preHandler: app.requireStaff }, async (request, reply) => {
    const input = parse(orderNoteSchema, request.body, reply);
    if (!input) return;
    const orderNo = Number(request.params.no);
    return app.save(request, reply, async ({ tx, now: at, history, changed }) => {
      const order = await tx
        .selectFrom('orders')
        .select(['id', 'status'])
        .where('order_no', '=', Number.isInteger(orderNo) ? orderNo : -1)
        .executeTakeFirst();
      if (!order) throw notFound(orderNo);
      if (!isOpen(order.status)) throw new Refused(409, 'order_closed', STEP_REFUSALS.order_closed);
      if (input.comingOn !== null) {
        const away = daysBetween(businessDate(at), input.comingOn);
        if (away < 0) throw new Refused(400, 'invalid', 'Pick today or a later day.', { path: ['comingOn'] });
        if (away > 366) throw new Refused(400, 'invalid', 'Check the day: it is more than a year away.', { path: ['comingOn'] });
      }
      await history({ orderId: order.id, kind: 'note', details: { text: input.text, comingOn: input.comingOn } });
      changed('orders');
      return { status: 201, body: { note: input } };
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
        .select(['id', 'status', 'previous_step', 'delivery_date', 'urgent', 'karigar_id', 'notes', 'estimate', 'final_amount', 'salesperson_id'])
        .where('order_no', '=', Number.isInteger(orderNo) ? orderNo : -1)
        .forUpdate()
        .executeTakeFirst();
      if (!order) throw notFound(orderNo);
      if (!isOpen(order.status) && staff.role !== 'owner') {
        throw new Refused(403, 'owner_only', `This order is ${STATUS_LABEL[order.status].toLowerCase()}. Only the owner can change it now.`);
      }
      if (order.delivery_date !== input.deliveryDate) checkDeliveryDate(input.deliveryDate, at);
      // A removed karigar may stay on an order that has them, but can't be picked anew.
      if (input.karigarId !== null && input.karigarId !== order.karigar_id) await checkKarigar(tx, input.karigarId);
      const karigarId = input.newKarigar ? await addKarigar(tx, input.newKarigar, changed) : input.karigarId;
      if (karigarId === null && (order.status === 'with_karigar' || order.previous_step === 'with_karigar')) {
        throw new Refused(400, 'karigar_needed', 'The karigar has this order: pick who, or move it back a step first.', { path: ['karigarId'] });
      }
      // Someone since removed from the staff list stays on the orders they sold, but can't be picked anew.
      const salespersonId = input.salespersonId ?? order.salesperson_id;
      const salesperson =
        salespersonId === order.salesperson_id
          ? null
          : {
              from: (await tx.selectFrom('staff').select('name').where('id', '=', order.salesperson_id).executeTakeFirstOrThrow()).name,
              to: await checkSalesperson(tx, salespersonId),
            };

      const before = await tx
        .selectFrom('order_items')
        .leftJoin('photos', 'photos.order_item_id', 'order_items.id')
        .select(['order_items.id', 'category', 'metal', 'weight_g', 'size', 'notes', 'rate', 'rate_unit', 'photos.id as photoId'])
        .where('order_id', '=', order.id)
        .orderBy('position')
        .execute();
      const known = new Set(before.map((i) => i.id));
      const items = await withKnownNames(tx, input.items);
      if (items.some((i) => i.id !== null && !known.has(i.id))) {
        throw new Refused(409, 'order_changed', 'This order was just changed on another device. Close it and open it again.');
      }
      // An item keeps a metal type the owner has hidden since; a new or changed one can't pick it.
      await checkMetals(tx, items, new Map(before.map((i) => [i.id, i.metal])));
      const shape = (i: {
        category: string;
        metal: string;
        weightMg: number | null;
        size: string;
        notes: string;
        photoId: number | null;
        rate: number | null;
        rateUnit: string | null;
      }) => ({
        category: i.category,
        metal: i.metal,
        weightMg: i.weightMg,
        size: i.size,
        notes: i.notes,
        photoId: i.photoId,
        rate: i.rate,
        rateUnit: i.rateUnit,
      });
      const itemsBefore = before.map((i) =>
        shape({
          ...i,
          weightMg: i.weight_g === null ? null : gramsFromDecimal(i.weight_g),
          rate: i.rate === null ? null : paiseFromDecimal(i.rate),
          rateUnit: i.rate_unit,
        }),
      );
      const itemsAfter = items.map(shape);
      const sameItems = JSON.stringify(itemsBefore) === JSON.stringify(itemsAfter) && items.every((i, n) => i.id === before[n]?.id);

      const changes: Record<string, { from: unknown; to: unknown }> = {};
      const compare = (field: string, from: unknown, to: unknown) => {
        if (from !== to) changes[field] = { from, to };
      };
      compare('deliveryDate', order.delivery_date, input.deliveryDate);
      compare('urgent', order.urgent, input.urgent);
      compare('karigarId', order.karigar_id, karigarId);
      // Kept by name, as staff have no list the history could look them up in.
      if (salesperson) changes.salesperson = salesperson;
      compare('notes', order.notes, input.notes);
      compare('estimate', paiseFromDecimal(order.estimate), input.estimate);
      // The final amount is set at hand-over; left out, it stays as it is.
      if (input.finalAmount !== undefined) compare('finalAmount', order.final_amount === null ? null : paiseFromDecimal(order.final_amount), input.finalAmount);
      if (!sameItems) changes.items = { from: itemsBefore, to: itemsAfter };
      if (Object.keys(changes).length === 0) return { status: 200, body: { changed: false } };

      await tx
        .updateTable('orders')
        .set({
          delivery_date: input.deliveryDate,
          urgent: input.urgent,
          karigar_id: karigarId,
          salesperson_id: salespersonId,
          notes: input.notes,
          estimate: paiseToDecimal(paise(input.estimate)),
          ...(input.finalAmount !== undefined ? { final_amount: input.finalAmount === null ? null : paiseToDecimal(paise(input.finalAmount)) } : {}),
          updated_at: at,
        })
        .where('id', '=', order.id)
        .execute();

      if (!sameItems) {
        const kept = items.flatMap((i) => (i.id === null ? [] : [i.id]));
        await tx
          .deleteFrom('order_items')
          .where('order_id', '=', order.id)
          .$if(kept.length > 0, (q) => q.where('id', 'not in', kept))
          .execute();
        // Positions are unique per order: move the kept items out of the way, then number them again.
        if (kept.length) await tx.updateTable('order_items').set({ position: sql`position + 100` }).where('order_id', '=', order.id).execute();
        for (const [n, item] of items.entries()) {
          const values = {
            position: n + 1,
            category: item.category,
            metal: item.metal,
            weight_g: item.weightMg === null ? null : gramsToDecimal(mg(item.weightMg)),
            size: item.size,
            notes: item.notes,
            rate: item.rate === null ? null : paiseToDecimal(paise(item.rate)),
            rate_unit: item.rateUnit,
          };
          let itemId = item.id;
          if (itemId === null) itemId = (await tx.insertInto('order_items').values({ order_id: order.id, ...values }).returning('id').executeTakeFirstOrThrow()).id;
          else await tx.updateTable('order_items').set(values).where('id', '=', itemId).execute();
          // A new or removed photo; a kept one stays as it is.
          const had = before.find((b) => b.id === item.id)?.photoId ?? null;
          if (had !== item.photoId) {
            if (had !== null) await tx.deleteFrom('photos').where('id', '=', had).execute();
            if (item.photoId !== null) await attachPhoto(tx, item.photoId, itemId, ['items', n, 'photoId']);
          }
        }
      }

      await history({ orderId: order.id, kind: 'edited', details: { changes } });
      changed('orders');
      return { status: 200, body: { changed: true } };
    });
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
      .innerJoin('staff as seller', 'seller.id', 'orders.salesperson_id')
      .select([
        'orders.id', 'orders.order_no', 'orders.status', 'orders.previous_step', 'orders.booked_on', 'orders.delivery_date',
        'orders.urgent', 'orders.notes', 'orders.estimate', 'orders.final_amount', 'orders.created_at',
        'customers.id as customer_id', 'customers.name as customer_name', 'customers.mobile as customer_mobile',
        'karigars.id as karigar_id', 'karigars.name as karigar_name', 'karigars.phone as karigar_phone',
        'staff.name as created_by',
        'seller.id as salesperson_id', 'seller.name as salesperson_name',
      ])
      .where('orders.order_no', '=', orderNo)
      .executeTakeFirst();
    if (!o) return problem(reply, 404, 'not_found', `There is no order ${orderNo}.`);

    const [items, payments, entries] = await Promise.all([
      db
        .selectFrom('order_items')
        .innerJoin('metals', 'metals.id', 'order_items.metal')
        .leftJoin('photos', 'photos.order_item_id', 'order_items.id')
        .selectAll('order_items')
        .select(['photos.id as photoId', 'metals.name as metalName'])
        .where('order_id', '=', o.id)
        .orderBy('position')
        .execute(),
      db
        .selectFrom('payments')
        .innerJoin('staff', 'staff.id', 'payments.created_by')
        .select(['payments.id', 'payments.amount', 'payments.method', 'payments.reference', 'payments.received_on', 'payments.reverses_payment_id', 'payments.before_go_live', 'payments.created_at', 'staff.name as by'])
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
        salesperson: { id: o.salesperson_id, name: o.salesperson_name },
        customer: { id: o.customer_id, name: o.customer_name, mobile: o.customer_mobile },
        karigar: o.karigar_id === null ? null : { id: o.karigar_id, name: o.karigar_name!, phone: o.karigar_phone! },
        items: items.map((i) => ({
          id: i.id,
          position: i.position,
          category: i.category,
          metal: i.metal,
          metalName: i.metalName,
          weightMg: i.weight_g === null ? null : gramsFromDecimal(i.weight_g),
          size: i.size,
          notes: i.notes,
          photoId: i.photoId,
          rate: i.rate === null ? null : paiseFromDecimal(i.rate),
          rateUnit: i.rate_unit,
        })),
        payments: payments.map((p) => ({
          id: p.id,
          amount: paiseFromDecimal(p.amount),
          method: p.method,
          reference: p.reference,
          receivedOn: p.received_on,
          reverses: p.reverses_payment_id,
          undone: undone.has(p.id),
          beforeGoLive: p.before_go_live,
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
