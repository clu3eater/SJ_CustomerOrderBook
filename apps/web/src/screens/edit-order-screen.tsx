import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { editOrderSchema, type EditOrder } from '@jcoms/domain';
import { ChevronLeft } from 'lucide-react';
import { FormProvider, useForm, type Resolver } from 'react-hook-form';
import { EmptyState, PageHeader, Section } from '@/components/jcoms/layout';
import { PhotoSending, SaveButton } from '@/components/jcoms/photo-picker';
import { DeliveryFields, EstimateField, FinalAmountField, ItemsFields, SalespersonField, showSaveError, type OrderFormValues } from '@/components/jcoms/order-form';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toaster';
import { api } from '@/lib/api';
import { orderKeys, useOrder, type Order } from '@/lib/orders';
import { useSaveKey } from '@/lib/save-key';

/** Edit details (ORD-6): everything but the customer and the payments. Each change goes in the history. */
export function EditOrderScreen({ orderNo, offline }: { orderNo: number; offline: boolean }) {
  const query = useOrder(orderNo);
  if (query.isPending) return null;
  if (query.isError) return <EmptyState>{query.error.message}</EmptyState>;
  // A fresh form per load: the values the person starts from are the saved ones.
  return <EditForm order={query.data.order} today={query.data.today} offline={offline} />;
}

const valuesOf = (order: Order): OrderFormValues => ({
  customerId: order.customer.id,
  mobile: order.customer.mobile,
  name: order.customer.name,
  items: order.items.map(({ id, category, metal, weightMg, size, notes, photoId, rate, rateUnit }) => ({ id, category, metal, weightMg, size, notes, photoId, rate, rateUnit })),
  deliveryDate: order.deliveryDate,
  urgent: order.urgent,
  karigarId: order.karigar?.id ?? null,
  newKarigar: '',
  notes: order.notes,
  estimate: order.estimate,
  // Shown, and sent, only once the order has one; otherwise the server leaves it alone.
  ...(order.finalAmount !== null ? { finalAmount: order.finalAmount } : {}),
  salespersonId: order.salesperson.id,
  urd: 0,
  advance: 0,
  advanceMethod: null,
  advanceReference: '',
});

function EditForm({ order, today, offline }: { order: Order; today: string; offline: boolean }) {
  const queryClient = useQueryClient();
  const form = useForm<OrderFormValues, unknown, EditOrder>({
    resolver: zodResolver(editOrderSchema) as unknown as Resolver<OrderFormValues, unknown, EditOrder>,
    defaultValues: valuesOf(order),
    mode: 'onTouched',
  });
  const saveKey = useSaveKey();
  const { isSubmitting, errors } = form.formState;
  const back = `#orders/${order.orderNo}`;

  const onSubmit = form.handleSubmit(async (input) => {
    try {
      const { changed } = await api<{ changed: boolean }>('PUT', `/orders/${order.orderNo}`, input, { saveKey: saveKey.key });
      saveKey.renew();
      await queryClient.invalidateQueries({ queryKey: orderKeys.one(order.orderNo) });
      toast(changed ? 'Changes saved.' : 'Nothing was changed.');
      window.location.hash = back;
    } catch (error) {
      showSaveError(form, error);
    }
  });

  return (
    <FormProvider {...form}>
      <PhotoSending>
        <form onSubmit={onSubmit} noValidate className="grid gap-5">
          <a href={back} className="-mb-4 inline-flex items-center gap-1 justify-self-start text-ink-2 hover:text-ink">
            <ChevronLeft aria-hidden className="size-[18px]" strokeWidth={1.5} />
            Back without saving
          </a>
          <PageHeader title="Edit details" sub={`${order.customer.name}. Payments are changed under Money, not here.`} />
          <div className="grid items-start gap-5 pc:grid-cols-2">
            <ItemsFields />
            <div className="grid gap-5">
              <SalespersonField current={order.salesperson} />
              <DeliveryFields today={today} current={order.karigar} />
              <Section title="Money">
                <div className="grid gap-4 tablet:grid-cols-2">
                  <EstimateField />
                  {order.finalAmount !== null && <FinalAmountField />}
                </div>
              </Section>
            </div>
          </div>
          <div className="grid gap-3 rounded-card bg-surface p-4 tablet:p-5">
            {errors.root && <p className="text-danger">{errors.root.message}</p>}
            {offline && <p className="text-danger">Can't reach the shop PC. Saving is paused until it's back. Nothing you've typed is lost.</p>}
            <div className="flex flex-wrap items-center gap-2.5">
              <SaveButton type="submit" variant="primary" size="big" busy={isSubmitting} disabled={offline}>
                Save changes
              </SaveButton>
              <Button asChild>
                <a href={back}>Back without saving</a>
              </Button>
            </div>
          </div>
        </form>
      </PhotoSending>
    </FormProvider>
  );
}
