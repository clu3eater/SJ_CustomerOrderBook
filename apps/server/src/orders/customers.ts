import type { FastifyInstance } from 'fastify';
import { sql, type Kysely } from 'kysely';
import { businessDate, customerSchema, normaliseMobile } from '@jcoms/domain';
import type { Database } from '../db/schema';
import { parse, problem } from '../http';
import { Refused } from '../saves';
import { customerRows, orderRows } from './queries';

/**
 * Customers (CUS-1…3). They are made by New order; here they are found, shown with their orders
 * and what they owe (CUS-2), and their name, mobile and notes corrected.
 */
export function registerCustomers(app: FastifyInstance, { db, now }: { db: Kysely<Database>; now: () => Date }): void {
  // With ?mobile=: the customers on that number, as the New order screen asks once 10 digits are in
  // (ORD-4). Families share numbers, so there may be more than one (CUS-3).
  // Without: the latest customers (the Customers screen; search finds the others).
  app.get<{ Querystring: { mobile?: string } }>('/api/v1/customers', { preHandler: app.requireStaff }, async (request, reply) => {
    if (request.query.mobile === undefined) return { customers: await customerRows(db, sql`true`) };
    const mobile = normaliseMobile(request.query.mobile);
    if (!mobile) return problem(reply, 400, 'invalid', 'Enter the 10-digit mobile number.');
    return { customers: await customerRows(db, sql`c.mobile = ${mobile}`, 'oldest') };
  });

  app.get<{ Params: { id: string } }>('/api/v1/customers/:id', { preHandler: app.requireStaff }, async (request, reply) => {
    const id = Number(request.params.id);
    const [customer] = Number.isInteger(id) ? await customerRows(db, sql`c.id = ${id}`) : [];
    if (!customer) return problem(reply, 404, 'not_found', 'That customer is not in the book.');
    return { today: businessDate(now()), customer, orders: await orderRows(db, sql`o.customer_id = ${id}`, { limit: 500 }) };
  });

  /** Corrects a spelling, a changed number or the notes. Their orders show the new name. */
  app.put<{ Params: { id: string } }>('/api/v1/customers/:id', { preHandler: app.requireStaff }, async (request, reply) => {
    const input = parse(customerSchema, request.body, reply);
    if (!input) return;
    const id = Number(request.params.id);
    return app.save(request, reply, async ({ tx, now: at, changed }) => {
      const customer = await tx
        .updateTable('customers')
        .set({ ...input, updated_at: at })
        .where('id', '=', Number.isInteger(id) ? id : -1)
        .returning(['id', 'name', 'mobile', 'notes'])
        .executeTakeFirst();
      if (!customer) throw new Refused(404, 'not_found', 'That customer is not in the book.');
      changed('customers', 'orders');
      return { status: 200, body: { customer } };
    });
  });
}
