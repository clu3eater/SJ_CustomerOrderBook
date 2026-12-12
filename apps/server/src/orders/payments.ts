import type { FastifyInstance } from 'fastify';
import { sql, type Transaction } from 'kysely';
import {
  applyStatus,
  businessDate,
  formatINR,
  handOverSchema,
  negatePaise,
  paise,
  paiseFromDecimal,
  paiseToDecimal,
  paymentSchema,
  STATUS_LABEL,
} from '@jcoms/domain';
import type { Database } from '../db/schema';
import { parse, UNIQUE_VIOLATION } from '../http';
import { Refused } from '../saves';

/**
 * Money (PAY-1…7). Payments are never changed or deleted (PostgreSQL refuses it, JC001): Money back
 * and undo are new entries with a minus amount, so what was paid is always the plain sum.
 * Each goes through app.save, so a double tap or a retry on slow Wi-Fi saves it once (PAY-5).
 */
export function registerPayments(app: FastifyInstance): void {
  /** The order, locked until the save is in, so two payments at once each see the other. */
  const lockOrder = async (tx: Transaction<Database>, orderNo: number) => {
    const order = await tx
      .selectFrom('orders')
      .select(['id', 'status', 'previous_step', 'estimate', 'final_amount'])
      .where('order_no', '=', Number.isInteger(orderNo) ? orderNo : -1)
      .forUpdate()
      .executeTakeFirst();
    if (!order) throw new Refused(404, 'not_found', `There is no order ${orderNo}.`);
    return order;
  };
  const paidOn = async (tx: Transaction<Database>, orderId: number) => {
    const row = await tx.selectFrom('payments').select(sql<string>`coalesce(sum(amount), 0)::text`.as('paid')).where('order_id', '=', orderId).executeTakeFirstOrThrow();
    return paiseFromDecimal(row.paid);
  };

  // ---- Add payment (PAY-1) or Money back (PAY-6). Anyone signed in; money can come in after delivery too.

  app.post<{ Params: { no: string } }>('/api/v1/orders/:no/payments', { preHandler: app.requireStaff }, async (request, reply) => {
    const input = parse(paymentSchema, request.body, reply);
    if (!input) return;
    return app.save(request, reply, async ({ tx, staff, now, history, changed }) => {
      const order = await lockOrder(tx, Number(request.params.no));
      if (input.direction === 'in' && order.status === 'cancelled') {
        throw new Refused(409, 'order_cancelled', 'This order is cancelled. The owner can reopen it to take money.');
      }
      if (input.direction === 'back') {
        const paid = await paidOn(tx, order.id);
        if (input.amount > paid) {
          throw new Refused(400, 'more_than_paid', `That's more than was paid on this order (${formatINR(paid)}).`, { path: ['amount'] });
        }
      }
      const amount = input.direction === 'back' ? negatePaise(paise(input.amount)) : paise(input.amount);
      const payment = await tx
        .insertInto('payments')
        .values({
          order_id: order.id,
          amount: paiseToDecimal(amount),
          method: input.method,
          reference: input.reference,
          received_on: businessDate(now),
          created_by: staff.id,
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      await history({ orderId: order.id, kind: 'payment', details: { paymentId: payment.id, amount, method: input.method } });
      changed('orders', 'customers');
      return { status: 201, body: { payment } };
    });
  });

  // ---- Undo a wrong payment (PAY-4): the owner only. A new entry takes it back; the first stays, struck through.

  app.post<{ Params: { no: string; id: string } }>('/api/v1/orders/:no/payments/:id/undo', { preHandler: app.requireOwner }, async (request, reply) =>
    app.save(request, reply, async ({ tx, staff, now, history, changed }) => {
      const order = await lockOrder(tx, Number(request.params.no));
      const id = Number(request.params.id);
      const original = await tx
        .selectFrom('payments')
        .select(['id', 'amount', 'method', 'reverses_payment_id'])
        .where('id', '=', Number.isInteger(id) ? id : -1)
        .where('order_id', '=', order.id)
        .executeTakeFirst();
      if (!original) throw new Refused(404, 'not_found', 'That payment is not on this order.');
      if (original.reverses_payment_id !== null) throw new Refused(409, 'cannot_undo', 'This is an undo. Enter the payment again instead.');
      const amount = paiseFromDecimal(original.amount);
      const undo = await tx
        .insertInto('payments')
        .values({
          order_id: order.id,
          amount: paiseToDecimal(negatePaise(amount)),
          method: original.method,
          reference: '',
          received_on: businessDate(now),
          reverses_payment_id: original.id,
          created_by: staff.id,
        })
        .returning('id')
        .executeTakeFirstOrThrow()
        .catch((error: unknown) => {
          // Undone already, perhaps a moment ago on another device (unique reverses_payment_id).
          throw (error as { code?: string }).code === UNIQUE_VIOLATION ? new Refused(409, 'already_undone', 'This payment was undone already.') : error;
        });
      await history({ orderId: order.id, kind: 'payment_undone', details: { paymentId: original.id, undoId: undo.id, amount, method: original.method } });
      changed('orders', 'customers');
      return { status: 201, body: { payment: undo } };
    }),
  );

  // ---- Hand over to customer (STA-2, PAY-3): the final amount, money taken now, then Delivered. One save.

  app.post<{ Params: { no: string } }>('/api/v1/orders/:no/hand-over', { preHandler: app.requireStaff }, async (request, reply) => {
    const input = parse(handOverSchema, request.body, reply);
    if (!input) return;
    return app.save(request, reply, async ({ tx, staff, now, history, changed }) => {
      const order = await lockOrder(tx, Number(request.params.no));
      if (order.status !== input.from) {
        throw new Refused(409, 'order_moved', `Someone just moved this order to ${STATUS_LABEL[order.status]}. Check it before you tap again.`, { status: order.status });
      }
      if (order.status !== 'ready') throw new Refused(409, 'not_ready', 'Only an order that is Ready can be handed over.');
      const result = applyStatus({ status: order.status, previousStep: order.previous_step }, { type: 'advance' });
      if (!result.ok) throw new Refused(409, result.error, 'This order can not be handed over now.');

      const finalChanged = input.finalAmount !== null && (order.final_amount === null || paiseFromDecimal(order.final_amount) !== input.finalAmount);
      await tx
        .updateTable('orders')
        .set({
          status: result.state.status,
          previous_step: result.state.previousStep,
          ...(finalChanged ? { final_amount: paiseToDecimal(paise(input.finalAmount!)) } : {}),
          updated_at: now,
        })
        .where('id', '=', order.id)
        .execute();

      if (input.takingNow > 0) {
        const payment = await tx
          .insertInto('payments')
          .values({
            order_id: order.id,
            amount: paiseToDecimal(paise(input.takingNow)),
            method: input.method!,
            reference: input.reference,
            received_on: businessDate(now),
            created_by: staff.id,
          })
          .returning('id')
          .executeTakeFirstOrThrow();
        await history({ orderId: order.id, kind: 'payment', details: { paymentId: payment.id, amount: input.takingNow, method: input.method } });
      }
      await history({
        orderId: order.id,
        kind: 'step',
        fromStatus: result.from,
        toStatus: result.to,
        details: { action: 'advance', ...(finalChanged ? { finalAmount: input.finalAmount } : {}) },
      });
      changed('orders', 'customers');
      return { status: 200, body: { status: result.state.status } };
    });
  });
}

