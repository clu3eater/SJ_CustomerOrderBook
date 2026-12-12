import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { customerSchema, formatMobile, type CustomerInput } from '@jcoms/domain';
import { ChevronLeft, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { EmptyState, PageHeader, Section, StatFigure, StatRow } from '@/components/jcoms/layout';
import { Money } from '@/components/jcoms/money';
import { OrderTable } from '@/components/jcoms/order-table';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { toast } from '@/components/ui/toaster';
import { api, ApiError } from '@/lib/api';
import { orderKeys, useCustomer, useCustomerList, type CustomerSummary } from '@/lib/orders';
import { newOrderFor } from '@/lib/route';
import { useSaveKey } from '@/lib/save-key';

/** Customers (CUS-1…3): the latest first, until search arrives in M4 (SRCH-1). A row opens the customer. */
export function CustomersScreen() {
  const list = useCustomerList();
  const open = (id: number) => (window.location.hash = `#customers/${id}`);
  return (
    <>
      <PageHeader title="Customers" />
      <Section title="Latest customers" hint="Most recent order first">
        {list.isError ? (
          <EmptyState>{list.error.message}</EmptyState>
        ) : list.data?.length === 0 ? (
          <EmptyState>No customers yet. They are added with their first order.</EmptyState>
        ) : (
          list.data && (
            <Table>
              <thead>
                <tr>
                  <Th>Name</Th>
                  <Th>Mobile</Th>
                  <Th numeric>Open orders</Th>
                  <Th numeric>Owes</Th>
                </tr>
              </thead>
              <tbody>
                {list.data.map((c) => (
                  <Tr key={c.id} tabIndex={0} className="cursor-pointer" onClick={() => open(c.id)} onKeyDown={(e) => e.key === 'Enter' && open(c.id)}>
                    <Td>
                      <a href={`#customers/${c.id}`} className="font-semibold text-ink" tabIndex={-1}>
                        {c.name}
                      </a>
                      {c.notes && <span className="block text-small text-ink-2">{c.notes}</span>}
                    </Td>
                    <Td className="whitespace-nowrap tabular-nums">{formatMobile(c.mobile)}</Td>
                    <Td numeric>{c.openOrders || <span className="text-ink-2">—</span>}</Td>
                    <Td numeric>{c.owes > 0 ? <Money value={c.owes} /> : <span className="text-ink-2">—</span>}</Td>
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

/** The customer page (CUS-2): their orders and what they owe, their notes, and New order for them. */
export function CustomerScreen({ customerId }: { customerId: number }) {
  const query = useCustomer(customerId);
  const [editing, setEditing] = useState(false);

  const back = (
    <a href="#customers" className="-mb-4 inline-flex items-center gap-1 justify-self-start text-ink-2 hover:text-ink">
      <ChevronLeft aria-hidden className="size-[18px]" strokeWidth={1.5} />
      Customers
    </a>
  );
  if (query.isPending) return null;
  if (query.isError) {
    return (
      <>
        {back}
        <EmptyState>{query.error.message}</EmptyState>
      </>
    );
  }
  const { customer, orders, today } = query.data;
  const first = customer.name.split(' ')[0];

  return (
    <>
      {back}
      <PageHeader
        title={customer.name}
        sub={[formatMobile(customer.mobile), customer.notes].filter(Boolean).join(' · ')}
        action={
          <div className="flex flex-wrap gap-2.5">
            <Button onClick={() => setEditing(true)}>
              <Pencil aria-hidden strokeWidth={1.5} />
              Change details
            </Button>
            <Button variant="primary" asChild>
              <a href={newOrderFor(customer)}>
                <Plus aria-hidden strokeWidth={1.5} />
                New order for {first}
              </a>
            </Button>
          </div>
        }
      />
      <StatRow className="tablet:grid-cols-3">
        <StatFigure label="Open orders" value={customer.openOrders} />
        <StatFigure label="Owes" value={<Money value={customer.owes} />} />
        <StatFigure label="Orders in all" value={customer.orders} />
      </StatRow>
      <Section title="Orders" hint="Newest first">
        {orders.length === 0 ? <EmptyState>No orders yet.</EmptyState> : <OrderTable orders={orders} today={today} showCustomer={false} />}
      </Section>
      <EditCustomerDialog customer={editing ? customer : null} onClose={() => setEditing(false)} />
    </>
  );
}

function EditCustomerDialog({ customer, onClose }: { customer: CustomerSummary | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const form = useForm<CustomerInput, unknown, z.output<typeof customerSchema>>({
    resolver: zodResolver(customerSchema),
    values: customer ? { name: customer.name, mobile: formatMobile(customer.mobile), notes: customer.notes } : { name: '', mobile: '', notes: '' },
  });
  const { errors, isSubmitting } = form.formState;
  const saveKey = useSaveKey();

  const close = () => {
    form.reset();
    saveKey.renew();
    onClose();
  };

  const onSubmit = form.handleSubmit(async (input) => {
    if (!customer) return;
    try {
      await api('PUT', `/customers/${customer.id}`, input, { saveKey: saveKey.key });
      await queryClient.invalidateQueries({ queryKey: orderKeys.customer(customer.id) });
      close();
      toast('Customer saved.');
    } catch (e) {
      const field = e instanceof ApiError && Array.isArray(e.details.path) ? (e.details.path[0] as keyof CustomerInput) : 'root';
      form.setError(field, { message: e instanceof Error ? e.message : 'Something went wrong. Try again.' });
    }
  });

  return (
    <Dialog open={customer !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent>
        <DialogTitle>Change details</DialogTitle>
        <DialogDescription>Their orders show the new name and number.</DialogDescription>
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          <Field label="Name" error={errors.name?.message} required>
            {(c) => <Input {...c} {...form.register('name')} autoComplete="off" />}
          </Field>
          <Field label="Mobile" error={errors.mobile?.message} required>
            {(c) => <Input {...c} {...form.register('mobile')} type="tel" inputMode="tel" autoComplete="off" className="tabular-nums" />}
          </Field>
          <Field label="Notes" hint="Ring size, a finish they like…" error={errors.notes?.message}>
            {(c) => <Input {...c} {...form.register('notes')} autoComplete="off" />}
          </Field>
          {errors.root && <p className="text-danger">{errors.root.message}</p>}
          <DialogFooter>
            <Button type="submit" variant="primary" busy={isSubmitting}>
              Save
            </Button>
            <Button onClick={close}>Back without saving</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
