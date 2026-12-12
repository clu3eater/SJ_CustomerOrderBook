import { addDays, CATEGORIES, METALS, type Category, type Mg, type NewOrderInput, type OrderItemInput, type Paise } from '@jcoms/domain';
import { Plus, Trash2 } from 'lucide-react';
import { useId } from 'react';
import { Controller, useFieldArray, useFormContext, useWatch, type UseFormSetError } from 'react-hook-form';
import { Section } from '@/components/jcoms/layout';
import { MoneyInput, WeightInput } from '@/components/jcoms/number-inputs';
import { PhotoPicker } from '@/components/jcoms/photo-picker';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ChoiceChips } from '@/components/ui/choice-chips';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { ApiError } from '@/lib/api';
import { useKarigars, type Karigar } from '@/lib/orders';

/*
 * The parts of an order form that New order and Edit details share (ORD-1…3, ORD-6).
 * Both forms hold the same values; Edit details leaves the customer and advance alone.
 */

/** An item on the form. `id` is null until it is saved, so a saved item keeps its photo. */
export type OrderFormItem = OrderItemInput & { id: number | null };
/** `finalAmount` only on Edit details, once the order was handed over with one (PAY-3). */
export type OrderFormValues = Omit<NewOrderInput, 'items'> & { items: OrderFormItem[]; finalAmount?: Paise | null };

export const MAX_ITEMS = 20;

// Most orders are 22K gold; "What" has no default, so it is always picked from the slip.
export const blankItem = (): OrderFormItem => ({ id: null, category: '' as Category, metal: 'g22', weightMg: null, size: '', notes: '', photoId: null });

/** A refusal from the server lands on its field when it names one, else above the save button. */
export function showSaveError(form: { setError: UseFormSetError<OrderFormValues> }, error: unknown): void {
  const path = error instanceof ApiError && Array.isArray(error.details.path) ? (error.details.path as (string | number)[]).join('.') : '';
  const message = error instanceof Error ? error.message : 'Something went wrong. Try again.';
  form.setError((path || 'root') as never, { message }, { shouldFocus: Boolean(path) });
}

export function ItemsFields() {
  const { control, register, formState } = useFormContext<OrderFormValues>();
  // keyName: items have their own `id`, which must not be replaced by the form's key.
  const { fields, append, remove } = useFieldArray({ control, name: 'items', keyName: 'key' });
  const errors = formState.errors.items;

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
              <Field label="What" error={e?.category?.message} required>
                {(c) => (
                  <Select {...c} {...register(`items.${i}.category`)}>
                    <option value="" disabled>
                      Pick…
                    </option>
                    {CATEGORIES.map((category) => (
                      <option key={category}>{category}</option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Metal" error={e?.metal?.message} required>
                {(c) => (
                  <Select {...c} {...register(`items.${i}.metal`)}>
                    {METALS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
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
              <Field label="Notes" error={e?.notes?.message} className="tablet:col-span-2">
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
        <Button variant="quiet" className="mt-3" onClick={() => append(blankItem(), { focusName: `items.${fields.length}.category` })}>
          <Plus aria-hidden strokeWidth={1.5} />
          Add another item
        </Button>
      )}
    </Section>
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
  const karigars = useKarigars();
  const quickId = useId();
  const picked = QUICK.find((q) => addDays(today, Number(q.value)) === date)?.value;
  const list = [...(karigars.data ?? [])];
  if (current && !list.some((k) => k.id === current.id)) list.push(current);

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
          render={({ field, fieldState }) => (
            <Field label="Karigar (can be set later)" error={fieldState.error?.message}>
              {(c) => (
                <Select {...c} value={field.value ?? ''} onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : null)}>
                  <option value="">Not yet</option>
                  {list.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.name}
                    </option>
                  ))}
                </Select>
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
