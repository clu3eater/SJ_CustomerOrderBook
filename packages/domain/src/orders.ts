import { z } from 'zod';
import { isIsoDate } from './dates';
import { CATEGORIES, METALS, type MetalId } from './metals';
import { normaliseMobile } from './mobile';
import { PAYMENT_METHODS, type PaymentMethod } from './payments';
import { STEPS, type OrderStatus } from './status';

/**
 * What a new order, a customer and a karigar may hold (PRD ORD-1…3, CUS-1, KAR-1).
 * The screens check forms with these and the server checks what arrives, so both
 * refuse the same things with the same words.
 *
 * Money and weights travel as whole paise and milligrams (Paise, Mg): never a float.
 */

/** numeric(12,2): up to ₹9,99,99,99,999.99. */
export const MAX_PAISE = 999_999_999_999;
/** numeric(9,3): up to 999,999.999 g. */
export const MAX_MG = 999_999_999;

const text = (max: number, what: string) =>
  z
    .string()
    .transform((s) => s.trim())
    .pipe(z.string().max(max, `Keep ${what} to ${max} letters or fewer`));

const personName = (max: number) =>
  z
    .string()
    .transform((s) => s.trim().replace(/\s+/g, ' '))
    .pipe(z.string().min(1, 'Enter the name').max(max, `Keep the name to ${max} letters or fewer`));

export const mobileSchema = z.string().transform((s, ctx) => {
  const digits = normaliseMobile(s);
  if (digits === null) {
    ctx.addIssue({ code: 'custom', message: 'Enter the 10-digit mobile number.' });
    return z.NEVER;
  }
  return digits;
});

export const isoDateSchema = z.string().refine(isIsoDate, 'Pick a date');

const paiseSchema = z.number().int().min(0).max(MAX_PAISE, 'That amount is too large');
const METAL_IDS = METALS.map((m) => m.id) as [MetalId, ...MetalId[]];
const METHOD_IDS = PAYMENT_METHODS.map((m) => m.id) as [PaymentMethod, ...PaymentMethod[]];

export const karigarSchema = z.object({
  name: personName(40),
  // Optional: many karigars are reached through the owner anyway.
  phone: z
    .string()
    .transform((s) => s.trim())
    .pipe(z.union([z.literal(''), mobileSchema])),
});
export type KarigarInput = z.input<typeof karigarSchema>;

export const orderItemSchema = z.object({
  category: z.enum(CATEGORIES, 'Pick what it is'),
  metal: z.enum(METAL_IDS, 'Pick the metal'),
  /** Rough weight in mg, or null when not known yet. */
  weightMg: z.number().int().positive('Leave the weight empty if it isn\'t known').max(MAX_MG, 'That weight is too large').nullable(),
  size: text(30, 'the size'),
  notes: text(200, 'the notes'),
});
export type OrderItemInput = z.input<typeof orderItemSchema>;

const idSchema = z.number().int().positive();
const itemsOf = <T extends z.ZodType>(item: T) => z.array(item).min(1, 'Add at least one item').max(20, 'At most 20 items on one order');

/** What can be changed on an order later (ORD-6): everything but the customer and the payments. */
const details = {
  deliveryDate: isoDateSchema,
  urgent: z.boolean(),
  karigarId: idSchema.nullable(),
  notes: text(500, 'the notes'),
  /** The estimated total from the slip; 0 when not given (ORD-3). */
  estimate: paiseSchema,
};

export const newOrderSchema = z
  .object({
    /** A known customer picked on the screen; null makes a new customer from mobile + name (ORD-4). */
    customerId: idSchema.nullable(),
    mobile: mobileSchema,
    name: personName(60),
    items: itemsOf(orderItemSchema),
    ...details,
    /** The advance taken now; 0 when none. */
    advance: paiseSchema,
    advanceMethod: z.enum(METHOD_IDS).nullable(),
    advanceReference: text(40, 'the reference'),
  })
  .refine((o) => o.advance === 0 || o.advanceMethod !== null, {
    path: ['advanceMethod'],
    message: 'Pick how the advance was paid',
  });
export type NewOrderInput = z.input<typeof newOrderSchema>;
export type NewOrder = z.output<typeof newOrderSchema>;

/** Editing an order (ORD-6). Items keep their id, so a photo stays with its item; new items have id null. */
export const editOrderSchema = z.object({
  items: itemsOf(orderItemSchema.extend({ id: idSchema.nullable() })),
  ...details,
});
export type EditOrderInput = z.input<typeof editOrderSchema>;
export type EditOrder = z.output<typeof editOrderSchema>;

export const ORDER_STATUSES = [...STEPS, 'on_hold', 'cancelled'] as const satisfies readonly OrderStatus[];

/**
 * A tap on the step bar (STA-1…4). `from` is the step the screen showed: if someone else moved
 * the order meanwhile, the tap is refused rather than moving it twice.
 */
export const stepSchema = z.object({
  action: z.enum(['advance', 'back', 'hold', 'resume', 'cancel', 'reopen']),
  from: z.enum(ORDER_STATUSES),
  /** Moving to With karigar asks which karigar when none is set (STA-2). */
  karigarId: idSchema.nullable().default(null),
});
export type StepInput = z.input<typeof stepSchema>;
