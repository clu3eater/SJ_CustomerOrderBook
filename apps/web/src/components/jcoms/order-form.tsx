import { addDays, findName, formatINR, rateUnitLabel, type MetalId, type Mg, type NewOrderInput, type OrderItemInput, type Paise } from '@jcoms/domain';
import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { Controller, useFieldArray, useFormContext, useWatch, type UseFormSetError } from 'react-hook-form';
import { Section } from '@/components/jcoms/layout';
import { MoneyInput, WeightInput } from '@/components/jcoms/number-inputs';
import { PhotoPicker } from '@/components/jcoms/photo-picker';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ChoiceChips } from '@/components/ui/choice-chips';
import { ComboField } from '@/components/ui/combo-field';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { ApiError } from '@/lib/api';
import { useItemNames, useKarigars, type Karigar } from '@/lib/orders';
import { todayRate, useMetals, useRateBoard, type Metal, type RateEntry } from '@/lib/rates';
import { useSignInList } from '@/lib/session';

/*
 * The parts of an order form that New order and Edit details share (ORD-1…3, ORD-6).
 * Both forms hold the same values; Edit details leaves the customer and advance alone.
 */

/** An item on the form. `id` is null until it is saved, so a saved item keeps its photo. */
export type OrderFormItem = OrderItemInput & { id: number | null };
/** `finalAmount` only on Edit details, once the order was handed over with one (PAY-3). */
export type OrderFormValues = Omit<NewOrderInput, 'items'> & { items: OrderFormItem[]; finalAmount?: Paise | null };

export const MAX_ITEMS = 20;

// Most orders are 22K gold; "What" has no default, so it is always picked or typed from the slip.
export const blankItem = (metal: MetalId = 'g22'): OrderFormItem => ({
  id: null,
  category: '',
  metal,
  weightMg: null,
  size: '',
  notes: '',
  photoId: null,
  rate: null,
  rateUnit: null,
});

/** The metal a new item starts with: 22K gold while it is on the list, else the first one shown. */
const startingMetal = (metals: readonly Metal[]): MetalId | undefined => {
  const shown = metals.filter((m) => !m.hidden);
  return (shown.find((m) => m.id === 'g22') ?? shown[0])?.id;
};

/** Under a field holding a name that isn't on its list yet (D38). */
const isNew = (name: string, names: readonly string[]) => name.trim() !== '' && findName(name, names) === undefined;

/** A refusal from the server lands on its field when it names one, else above the save button. */
export function showSaveError(form: { setError: UseFormSetError<OrderFormValues> }, error: unknown): void {
  const path = error instanceof ApiError && Array.isArray(error.details.path) ? (error.details.path as (string | number)[]).join('.') : '';
  const message = error instanceof Error ? error.message : 'Something went wrong. Try again.';
  form.setError((path || 'root') as never, { message }, { shouldFocus: Boolean(path) });
}

/**
 * The items. `autoRate` (New order, but not while entering old orders): each item's booking rate is
 * filled in from today's rate for its metal (RATE-3); Edit details keeps the rate it was booked at.
 */
export function ItemsFields({ autoRate = false }: { autoRate?: boolean }) {
  const { control, register, formState, getValues, setValue } = useFormContext<OrderFormValues>();
  // keyName: items have their own `id`, which must not be replaced by the form's key.
  const { fields, append, remove } = useFieldArray({ control, name: 'items', keyName: 'key' });
  const errors = formState.errors.items;
  const names = useItemNames();
  const metals = useMetals().data ?? [];
  const first = startingMetal(metals);

  // A new item whose metal the owner has hidden (or the 22K default, if hidden) starts on one shown.
  useEffect(() => {
    if (!first) return;
    getValues('items').forEach((item, i) => {
      if (item.id === null && !metals.some((m) => m.id === item.metal && !m.hidden)) setValue(`items.${i}.metal`, first);
    });
  }, [metals, first, getValues, setValue]);

  return (
    <Section title="Items">
      <ol className="grid gap-7">
        {fields.map((item, i) => {
          const e = errors?.[i];
          return (
            <li key={item.key} className="grid gap-4 tablet:grid-cols-2">
              {fields.length > 1 && (
                <div className="flex items-center justify-between border-b border-rule pb-1 tablet:col-span-2">
                  <span className="text-label">Item {i + 1}</span>
                  <Button variant="quiet" onClick={() => remove(i)}>
                    <Trash2 aria-hidden strokeWidth={1.5} />
                    Remove<span className="sr-only"> item {i + 1}</span>
                  </Button>
                </div>
              )}
              <Controller
                control={control}
                name={`items.${i}.category`}
                render={({ field }) => (
                  <Field
                    label="What"
                    error={e?.category?.message}
                    hint={isNew(field.value, names) ? 'New: it joins the list when you save.' : undefined}
                    required
                  >
                    {({ id: _, ...c }) => (
                      <ComboField
                        {...c}
                        ref={field.ref}
                        label="What"
                        value={field.value}
                        names={names}
                        onChange={field.onChange}
                        onBlur={field.onBlur}
                        addLabel={(name) => `Add “${name}”`}
                        placeholder="Pick or type…"
                      />
                    )}
                  </Field>
                )}
              />
              {/* Controlled: the metals arrive after the form starts, and a registered <select> would then show the first one. */}
              <Controller
                control={control}
                name={`items.${i}.metal`}
                render={({ field }) => (
                  <Field label="Metal" error={e?.metal?.message} required>
                    {(c) => (
                      <Select {...c} ref={field.ref} name={field.name} value={field.value} onChange={field.onChange} onBlur={field.onBlur}>
                        {/* Hidden metal types only on the item that already has one (RATE-1). */}
                        {metals
                          .filter((m) => !m.hidden || m.id === item.metal)
                          .map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name}
                            </option>
                          ))}
                        {metals.length === 0 && <option value={field.value}>…</option>}
                      </Select>
                    )}
                  </Field>
                )}
              />
              <RateField index={i} autoRate={autoRate} metals={metals} />
              <Controller
                control={control}
                name={`items.${i}.weightMg`}
                render={({ field, fieldState }) => (
                  <div>
                    <WeightInput label="Weight in grams (rough)" value={field.value as Mg | null} onValueChange={field.onChange} />
                    {fieldState.error && <p className="mt-1.5 text-small text-danger">{fieldState.error.message}</p>}
                  </div>
                )}
              />
              <Field label="Size or length" error={e?.size?.message}>
                {(c) => <Input {...c} {...register(`items.${i}.size`)} autoComplete="off" />}
              </Field>
              <Field label="Notes" error={e?.notes?.message}>
                {(c) => <Input {...c} {...register(`items.${i}.notes`)} autoComplete="off" placeholder="Design, finish, initials…" />}
              </Field>
              <Controller
                control={control}
                name={`items.${i}.photoId`}
                render={({ field, fieldState }) => (
                  <div className="tablet:col-span-2">
                    <PhotoPicker value={field.value ?? null} onChange={field.onChange} label={`item ${i + 1}`} />
                    {fieldState.error && <p className="mt-1.5 text-small text-danger">{fieldState.error.message}</p>}
                  </div>
                )}
              />
            </li>
          );
        })}
      </ol>
      {errors?.message && <p className="mt-2 text-small text-danger">{errors.message}</p>}
      {fields.length < MAX_ITEMS && (
        <Button variant="quiet" className="mt-3" onClick={() => append(blankItem(first), { focusName: `items.${fields.length}.category` })}>
          <Plus aria-hidden strokeWidth={1.5} />
          Add another item
        </Button>
      )}
    </Section>
  );
}

/**
 * The rate an item is booked at (RATE-3), written in its metal's unit. With `autoRate` it follows
 * today's rate for the metal until someone types their own; picking another metal changes it,
 * because the rate belonged to the old metal.
 */
function RateField({ index, autoRate, metals }: { index: number; autoRate: boolean; metals: readonly Metal[] }) {
  const { control, getValues, setValue, formState } = useFormContext<OrderFormValues>();
  const metal = useWatch({ control, name: `items.${index}.metal` });
  const rate = (useWatch({ control, name: `items.${index}.rate` }) ?? null) as Paise | null;
  const rateUnit = useWatch({ control, name: `items.${index}.rateUnit` }) ?? null;
  const board = useRateBoard();
  const today = todayRate(board.data, metal);
  const metalUnit = metals.find((m) => m.id === metal)?.unit;
  // A saved rate keeps the unit it was written in; a new one is in the metal's unit.
  const unit = rateUnit ?? metalUnit ?? null;
  const lastFilled = useRef<Paise | null>(null);
  const lastMetal = useRef(metal);

  const put = (entry: Pick<RateEntry, 'rate' | 'unit'> | null) => {
    lastFilled.current = entry?.rate ?? null;
    setValue(`items.${index}.rate`, entry?.rate ?? null);
    setValue(`items.${index}.rateUnit`, entry?.unit ?? null);
  };

  useEffect(() => {
    const metalChanged = lastMetal.current !== metal;
    lastMetal.current = metal;
    const current = getValues(`items.${index}.rate`) ?? null;
    const typed = current !== null && current !== lastFilled.current;
    if (metalChanged) put(autoRate ? today : null);
    else if (autoRate && today && !typed && current !== today.rate) put(today);
    // Only when the metal or today's rate changes: `put` and `getValues` read the latest values themselves.
  }, [metal, today?.rate, today?.unit, autoRate]);

  const hint = !autoRate
    ? undefined
    : today === null
      ? board.isSuccess
        ? "Today's rate isn't set yet. Type it, or leave it empty."
        : undefined
      : rate === today.rate && rateUnit === today.unit
        ? "Today's rate"
        : `Today's rate is ${formatINR(today.rate)} ${rateUnitLabel(today.unit)}`;

  return (
    <MoneyInput
      label="Booking rate"
      value={rate}
      suffix={unit ? rateUnitLabel(unit, true) : undefined}
      hint={hint}
      error={formState.errors.items?.[index]?.rate?.message}
      onValueChange={(v) => {
        setValue(`items.${index}.rate`, v, { shouldDirty: true });
        setValue(`items.${index}.rateUnit`, v === null ? null : (metalUnit ?? unit), { shouldDirty: true });
      }}
    />
  );
}

const QUICK = [
  { value: '7', label: '1 week' },
  { value: '14', label: '2 weeks' },
  { value: '30', label: '1 month' },
] as const;

/**
 * Delivery date with quick picks, Urgent, the karigar and the order's notes.
 * `current` keeps a removed karigar on an order that already has them.
 */
export function DeliveryFields({ today, current }: { today: string; current?: Karigar | null }) {
  const { control, register, setValue, formState } = useFormContext<OrderFormValues>();
  const date = useWatch({ control, name: 'deliveryDate' });
  const newKarigar = useWatch({ control, name: 'newKarigar' }) ?? '';
  const karigars = useKarigars();
  const quickId = useId();
  const picked = QUICK.find((q) => addDays(today, Number(q.value)) === date)?.value;
  const list = [...(karigars.data ?? [])];
  if (current && !list.some((k) => k.id === current.id)) list.push(current);
  const karigarNames = list.map((k) => k.name);
  const karigarError = formState.errors.karigarId?.message ?? formState.errors.newKarigar?.message;

  return (
    <Section title="Delivery and karigar">
      <div className="grid gap-4 tablet:grid-cols-2">
        <Field label="Delivery date" error={formState.errors.deliveryDate?.message} required>
          {(c) => <Input {...c} type="date" {...register('deliveryDate')} />}
        </Field>
        <div className="flex flex-col gap-1.5">
          <span id={quickId} className="text-label text-ink-2">
            Quick pick
          </span>
          <ChoiceChips
            aria-labelledby={quickId}
            choices={QUICK}
            value={picked}
            onValueChange={(days) => setValue('deliveryDate', addDays(today, Number(days)), { shouldValidate: true, shouldDirty: true })}
          />
        </div>
        <Controller
          control={control}
          name="urgent"
          render={({ field }) => <Checkbox label="Urgent" checked={field.value} onCheckedChange={(on) => field.onChange(on === true)} />}
        />
        <Controller
          control={control}
          name="karigarId"
          render={({ field }) => (
            // One from the list, or a new name, which the save adds to the list (D38).
            <Field
              label="Karigar (can be set later)"
              error={karigarError}
              hint={newKarigar !== '' ? 'New karigar: added to the list when you save.' : undefined}
            >
              {({ id: _, ...c }) => (
                <ComboField
                  {...c}
                  ref={field.ref}
                  label="Karigar"
                  value={field.value !== null ? (list.find((k) => k.id === field.value)?.name ?? '') : newKarigar}
                  names={karigarNames}
                  onChange={(name) => {
                    const known = list.find((k) => k.name === name);
                    field.onChange(known ? known.id : null);
                    setValue('newKarigar', known ? '' : name, { shouldDirty: true });
                  }}
                  onBlur={field.onBlur}
                  addLabel={(name) => `Add karigar “${name}”`}
                  noneLabel="Not yet"
                  placeholder="Not yet"
                />
              )}
            </Field>
          )}
        />
        <Field label="Notes for the whole order" error={formState.errors.notes?.message} className="tablet:col-span-2">
          {(c) => <Input {...c} {...register('notes')} autoComplete="off" />}
        </Field>
      </div>
    </Section>
  );
}

/**
 * Who sold it (ORD-8, D42): everyone on the staff list, one tap each. New order starts with whoever
 * is signed in. `current` keeps someone since removed from the staff list on an order they sold.
 */
export function SalespersonField({ current }: { current?: { id: number; name: string } }) {
  const { control, formState } = useFormContext<OrderFormValues>();
  const signIn = useSignInList();
  const labelId = useId();
  const people = (signIn.data?.staff ?? []).map((s) => ({ value: String(s.id), label: s.name }));
  if (current && !people.some((p) => p.value === String(current.id))) people.push({ value: String(current.id), label: current.name });
  const error = formState.errors.salespersonId?.message;

  return (
    <Section title="Salesperson" hint="Who sold it">
      <div className="flex flex-col gap-1.5">
        <span id={labelId} className="sr-only">
          Salesperson
        </span>
        <Controller
          control={control}
          name="salespersonId"
          render={({ field }) => (
            <ChoiceChips
              aria-labelledby={labelId}
              choices={people}
              value={field.value == null ? undefined : String(field.value)}
              onValueChange={(id) => field.onChange(Number(id))}
            />
          )}
        />
        {error && <p className="text-small text-danger">{error}</p>}
      </div>
    </Section>
  );
}

/** The price agreed at the hand-over. Empty means the estimate stands. */
export function FinalAmountField() {
  const { control } = useFormContext<OrderFormValues>();
  return (
    <Controller
      control={control}
      name="finalAmount"
      render={({ field, fieldState }) => (
        <MoneyInput
          label="Final amount"
          value={field.value ?? null}
          onValueChange={field.onChange}
          hint="Set at the hand-over. Empty: the estimate stands."
          error={fieldState.error?.message}
        />
      )}
    />
  );
}

/** The estimated total from the slip. Empty means none was given (0). */
export function EstimateField() {
  const { control } = useFormContext<OrderFormValues>();
  return (
    <Controller
      control={control}
      name="estimate"
      render={({ field, fieldState }) => (
        <div>
          <MoneyInput label="Estimated total" value={field.value ? (field.value as Paise) : null} onValueChange={(v) => field.onChange(v ?? 0)} />
          {fieldState.error && <p className="mt-1.5 text-small text-danger">{fieldState.error.message}</p>}
        </div>
      )}
    />
  );
}
