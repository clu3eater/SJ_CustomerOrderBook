import { zodResolver } from '@hookform/resolvers/zod';
import { formatINR, newOrderSchema, normaliseMobile, PAPER_BOOK_STEPS, PAYMENT_METHODS, STATUS_LABEL, URD_METHOD, type NewOrder, type Paise } from '@jcoms/domain';
import { BookOpen, ChevronLeft } from 'lucide-react';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { Controller, FormProvider, useForm, useFormContext, useWatch, type Resolver } from 'react-hook-form';
import { Note, PageHeader, Section } from '@/components/jcoms/layout';
import { MobileInput, MoneyInput } from '@/components/jcoms/number-inputs';
import { PhotoSending, SaveButton } from '@/components/jcoms/photo-picker';
import { blankItem, DeliveryFields, EstimateField, ItemsFields, SalespersonField, showSaveError, type OrderFormValues } from '@/components/jcoms/order-form';
import { Button } from '@/components/ui/button';
import { ChoiceChips } from '@/components/ui/choice-chips';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toaster';
import { api } from '@/lib/api';
import { useCustomersByMobile, type CustomerMatch } from '@/lib/orders';
import { useSaveKey } from '@/lib/save-key';
import { useMe } from '@/lib/session';
import { useSettings } from '@/lib/settings';

// URD has its own amount beside the advance (PAY-8), so the advance is paid in money.
const METHODS = PAYMENT_METHODS.filter((m) => m.id !== URD_METHOD).map((m) => ({ value: m.id, label: m.label }));
const PAPER_STEPS = PAPER_BOOK_STEPS.map((s) => ({ value: s, label: STATUS_LABEL[s] }));

const blank = (mobile = '', salespersonId: number | null = null): OrderFormValues => ({
  customerId: null,
  mobile,
  name: '',
  items: [blankItem()],
  deliveryDate: '',
  urgent: false,
  karigarId: null,
  newKarigar: '',
  notes: '',
  estimate: 0,
  salespersonId,
  urd: 0,
  advance: 0,
  advanceMethod: null,
  advanceReference: '',
  paperBook: false,
  stepNow: 'booked',
});

/**
 * New order, copied from the slip just written (ORD-1…5). Only the mobile, name, what it is
 * and the delivery date are needed; the rest can wait. Under a minute is the target (ORD-5).
 */
export function NewOrderScreen({
  today,
  offline,
  forCustomer,
}: {
  today: string;
  offline: boolean;
  /** Opened from a customer's page: their number is filled in and they are picked. */
  forCustomer?: { customerId: number; mobile: string };
}) {
  // The salesperson starts as whoever is signed in here (ORD-8): one tap to pick someone else.
  const me = useMe().data;
  const form = useForm<OrderFormValues, unknown, NewOrder>({
    // newOrderSchema drops each item's form-only `id`.
    resolver: zodResolver(newOrderSchema) as unknown as Resolver<OrderFormValues, unknown, NewOrder>,
    defaultValues: blank(forCustomer?.mobile, me?.id ?? null),
    mode: 'onTouched',
  });
  const saveKey = useSaveKey();
  const { isSubmitting, errors } = form.formState;
  // Before go-live the owner switches this on to enter the old orders (MIG-1).
  const paperBook = useSettings().data?.paperBook ?? false;
  useEffect(() => {
    form.setValue('paperBook', paperBook);
    if (!paperBook) form.setValue('stepNow', 'booked');
  }, [form, paperBook]);

  const onSubmit = form.handleSubmit(async (input) => {
    try {
      const { order } = await api<{ order: { id: number; orderNo: number } }>('POST', '/orders', input, { saveKey: saveKey.key });
      saveKey.renew();
      toast(paperBook ? `Order ${order.orderNo} saved. Write ${order.orderNo} next to the old order in the paper book.` : `Order ${order.orderNo} saved. Write ${order.orderNo} on the slip.`);
      window.location.hash = `#orders/${order.orderNo}`;
    } catch (error) {
      showSaveError(form, error);
    }
  });

  return (
    <FormProvider {...form}>
      <PhotoSending>
        <form onSubmit={onSubmit} noValidate className="grid gap-5">
          <a href="#orders" className="-mb-4 inline-flex items-center gap-1 justify-self-start text-ink-2 hover:text-ink">
            <ChevronLeft aria-hidden className="size-[18px]" strokeWidth={1.5} />
            Back without saving
          </a>
          <PageHeader title="New order" sub="Copy it from the slip you've just written. Only the mobile, name, what it is and the delivery date are needed." />
          {paperBook && (
            <Note icon={BookOpen} tone="warning">
              <b>Entering old orders.</b> Copy an order that's already open, pick the step it's at now, and type the advance already
              paid. The owner switches this off at go-live.
            </Note>
          )}
          <div className="grid items-start gap-5 pc:grid-cols-2">
            <div className="grid gap-5">
              <CustomerFields prefer={forCustomer?.customerId} />
              <ItemsFields autoRate={!paperBook} />
            </div>
            <div className="grid gap-5">
              <SalespersonField />
              {paperBook && <StepNowField />}
              <DeliveryFields today={today} />
              <MoneyFields paperBook={paperBook} />
            </div>
          </div>
          <div className="grid gap-3 rounded-card bg-surface p-4 tablet:p-5">
            {errors.root && <p className="text-danger">{errors.root.message}</p>}
            {offline && <p className="text-danger">Can't reach the shop PC. Saving is paused until it's back. Nothing you've typed is lost.</p>}
            <div className="flex flex-wrap items-center gap-2.5">
              <SaveButton type="submit" variant="primary" size="big" busy={isSubmitting} disabled={offline}>
                Save order
              </SaveButton>
              <Button asChild>
                <a href="#orders">Back without saving</a>
              </Button>
            </div>
          </div>
        </form>
      </PhotoSending>
    </FormProvider>
  );
}

/**
 * Mobile first: a known number fills in the name and shows their open orders (ORD-4).
 * Families share numbers (CUS-3): another name on the same number is a new customer.
 */
function CustomerFields({ prefer }: { prefer?: number }) {
  const { control, register, setValue, getValues, formState } = useFormContext<OrderFormValues>();
  const mobile = useWatch({ control, name: 'mobile' });
  const customerId = useWatch({ control, name: 'customerId' });
  const digits = normaliseMobile(mobile);
  const lookup = useCustomersByMobile(digits);
  // "Someone else on this number": keep the name field free for a new customer.
  const [someoneElse, setSomeoneElse] = useState<string | null>(null);
  const matches = lookup.data ?? [];
  const picked = matches.find((c) => c.id === customerId);

  const pick = (c: CustomerMatch) => {
    setValue('customerId', c.id);
    setValue('name', c.name, { shouldValidate: true });
  };
  const unpick = () => {
    setSomeoneElse(digits);
    setValue('customerId', null);
    setValue('name', '');
  };

  // One customer on this number: fill them in. A changed number lets go of the last one.
  useEffect(() => {
    if (customerId !== null && !matches.some((c) => c.id === customerId)) {
      setValue('customerId', null);
      setValue('name', '');
    }
    if (getValues('customerId') === null && someoneElse !== digits) {
      const preferred = lookup.data?.find((c) => c.id === prefer);
      if (preferred) pick(preferred);
      else if (lookup.data?.length === 1) pick(lookup.data[0]!);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lookup.data, digits]);

  let hint: ReactNode = null;
  if (digits && lookup.isFetching && !lookup.data) hint = 'Looking up…';
  else if (digits && picked) hint = <Known customer={picked} />;
  else if (digits && lookup.data && matches.length === 0) hint = 'New customer. They are saved with the order.';

  return (
    <Section title="Customer">
      <div className="grid gap-4 tablet:grid-cols-2">
        <Controller
          control={control}
          name="mobile"
          render={({ field, fieldState }) => (
            <div>
              <MobileInput label="Mobile" required value={field.value || null} onValueChange={(v) => field.onChange(v ?? '')} hint={hint} />
              {fieldState.error && !digits && <p className="mt-1.5 text-small text-danger">{fieldState.error.message}</p>}
            </div>
          )}
        />
        <Field
          label="Name"
          required
          error={formState.errors.name?.message}
          hint={picked ? <QuietButton onClick={unpick}>Someone else on this number?</QuietButton> : undefined}
        >
          {(c) => <Input {...c} {...register('name')} readOnly={Boolean(picked)} autoComplete="off" />}
        </Field>
      </div>
      {digits && !picked && matches.length > 0 && (
        <div className="mt-3 bg-warning-tint px-3 py-2.5">
          <p>
            This number belongs to {matches.map((c) => c.name).join(', ')}. Tap the name, or type a new one to add someone else on the
            same number.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {matches.map((c) => (
              <Button key={c.id} onClick={() => pick(c)}>
                {c.name}
              </Button>
            ))}
          </div>
        </div>
      )}
    </Section>
  );
}

function Known({ customer }: { customer: CustomerMatch }) {
  const open = customer.openOrders === 1 ? '1 open order' : `${customer.openOrders} open orders`;
  return (
    <>
      Known customer · {open}
      {customer.owes > 0 && ` · owes ${formatINR(customer.owes)}`}
    </>
  );
}

function QuietButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="text-ink underline underline-offset-2 hover:text-brand-ink">
      {children}
    </button>
  );
}

/** Where an old order has got to (MIG-1). With karigar needs the karigar, just below. */
function StepNowField() {
  const { control, formState } = useFormContext<OrderFormValues>();
  const id = useId();
  return (
    <Section title="Step now" hint="Old order">
      <div className="flex flex-col gap-1.5">
        <span id={id} className="sr-only">
          Step now
        </span>
        <Controller
          control={control}
          name="stepNow"
          render={({ field }) => <ChoiceChips aria-labelledby={id} choices={PAPER_STEPS} value={field.value} onValueChange={field.onChange} />}
        />
        {formState.errors.stepNow && <p className="text-small text-danger">{formState.errors.stepNow.message}</p>}
      </div>
    </Section>
  );
}

/**
 * The estimate, URD (old metal taken in, PAY-8) and the advance with how it was paid (ORD-3).
 * All optional; URD and the advance are saved as two payments.
 */
function MoneyFields({ paperBook }: { paperBook: boolean }) {
  const { control, register, formState } = useFormContext<OrderFormValues>();
  const advance = useWatch({ control, name: 'advance' });
  const methodId = useId();
  const methodError = formState.errors.advanceMethod?.message;

  return (
    <Section title="Money">
      <div className="grid gap-4 tablet:grid-cols-2">
        <EstimateField />
        <div className="max-tablet:hidden" />
        <Controller
          control={control}
          name="urd"
          render={({ field, fieldState }) => (
            <MoneyInput
              label={paperBook ? 'URD already taken' : 'URD taken'}
              value={field.value ? (field.value as Paise) : null}
              onValueChange={(v) => field.onChange(v ?? 0)}
              hint="Old gold or silver given in exchange, at the amount agreed"
              error={fieldState.error?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="advance"
          render={({ field }) => (
            <MoneyInput label={paperBook ? 'Advance already paid' : 'Advance taken'} value={field.value ? (field.value as Paise) : null} onValueChange={(v) => field.onChange(v ?? 0)} />
          )}
        />
        {advance > 0 && (
          <>
            <div className="flex flex-col gap-1.5 tablet:col-span-2">
              <span id={methodId} className="text-label text-ink-2">
                Advance paid by
              </span>
              <Controller
                control={control}
                name="advanceMethod"
                render={({ field }) => (
                  <ChoiceChips aria-labelledby={methodId} choices={METHODS} value={field.value ?? undefined} onValueChange={field.onChange} />
                )}
              />
              {methodError && <p className="text-small text-danger">{methodError}</p>}
            </div>
            <Field label="Reference (optional)" className="tablet:col-span-2">
              {(c) => <Input {...c} {...register('advanceReference')} autoComplete="off" placeholder="UPI ref, card slip…" />}
            </Field>
          </>
        )}
      </div>
    </Section>
  );
}
