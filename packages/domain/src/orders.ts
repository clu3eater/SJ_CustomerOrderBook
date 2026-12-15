import { z } from 'zod';
import { isIsoDate } from './dates';
import { MAX_MG, MAX_PAISE } from './limits';
import { rateSchema, rateUnitSchema } from './metals';
import { normaliseMobile } from './mobile';
import { tidyName } from './names';
import { PAYMENT_METHODS, type PaymentMethod } from './payments';
import { STEPS, type OpenStep, type OrderStatus } from './status';

/**
 * What a new order, a customer and a karigar may hold (PRD ORD-1…3, CUS-1, KAR-1).
 * The screens check forms with these and the server checks what arrives, so both
 * refuse the same things with the same words.
 *
 * Money and weights travel as whole paise and milligrams (Paise, Mg): never a float.
 */

export { MAX_MG, MAX_PAISE } from './limits';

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
const idSchema = z.number().int().positive();
const METHOD_IDS = PAYMENT_METHODS.map((m) => m.id) as [PaymentMethod, ...PaymentMethod[]];

/** A customer as kept on the customer page (CUS-1): notes such as ring size or a preferred finish. */
export const customerSchema = z.object({
  name: personName(60),
  mobile: mobileSchema,
  notes: text(200, 'the notes'),
});
export type CustomerInput = z.input<typeof customerSchema>;

export const karigarSchema = z.object({
  name: personName(40),
  // Optional: many karigars are reached through the owner anyway.
  phone: z
    .string()
    .transform((s) => s.trim())
    .pipe(z.union([z.literal(''), mobileSchema])),
});
export type KarigarInput = z.input<typeof karigarSchema>;

/**
 * A karigar typed where one is picked, who isn't on the list yet: the save adds them to it (D38).
 * '' when one was picked from the list, or none.
 */
const newKarigarSchema = z
  .string()
  .transform(tidyName)
  .pipe(z.string().max(40, 'Keep the name to 40 letters or fewer'))
  .default('');

export const orderItemSchema = z.object({
  /** What it is (ORD-2): picked from the list or typed; a new name joins the list once saved (D38). */
  category: z
    .string()
    .transform(tidyName)
    .pipe(z.string().min(1, 'Pick or type what it is').max(30, 'Keep what it is to 30 letters or fewer')),
  /** One of the owner's metal types (RATE-1); the server checks it is on the list. */
  metal: z.string('Pick the metal').min(1, 'Pick the metal').max(20),
  /** Rough weight in mg, or null when not known yet. */
  weightMg: z.number().int().positive('Leave the weight empty if it isn\'t known').max(MAX_MG, 'That weight is too large').nullable(),
  size: text(30, 'the size'),
  notes: text(200, 'the notes'),
  /** The item's photo (D32), sent ahead while the order is typed; null when there is none. */
  photoId: idSchema.nullable().default(null),
  /**
   * The metal's rate the item is booked at (RATE-3), in paise for one `rateUnit`: today's rate
   * filled in, or typed. null when not given. Only recorded; nothing is worked out from it.
   */
  rate: rateSchema.nullable().default(null),
  /** The unit the rate was written in, as shown beside it; null exactly when there is no rate. */
  rateUnit: rateUnitSchema.nullable().default(null),
});
export type OrderItemInput = z.input<typeof orderItemSchema>;

/** A rate always travels with its unit (RATE-3). */
const rateWithUnit = (i: { rate: number | null; rateUnit: string | null }) => (i.rate === null) === (i.rateUnit === null);
const rateWithUnitIssue = { path: ['rate'], message: 'Type the rate again' };

const itemsOf = <T extends z.ZodType<{ rate: number | null; rateUnit: string | null }>>(item: T) =>
  z.array(item.refine(rateWithUnit, rateWithUnitIssue)).min(1, 'Add at least one item').max(20, 'At most 20 items on one order');

/** What can be changed on an order later (ORD-6): everything but the customer and the payments. */
const details = {
  deliveryDate: isoDateSchema,
  urgent: z.boolean(),
  karigarId: idSchema.nullable(),
  newKarigar: newKarigarSchema,
  notes: text(500, 'the notes'),
  /** The estimated total from the slip; 0 when not given (ORD-3). */
  estimate: paiseSchema,
};

/** A karigar is picked from the list or typed as a new one, never both. */
const oneKarigar = (o: { karigarId: number | null; newKarigar: string }) => o.karigarId === null || o.newKarigar === '';
const oneKarigarIssue = { path: ['karigarId'], message: 'Pick a karigar from the list or type a new one, not both' };

/** The steps an order from the paper book can be at when it is entered (MIG-1). */
export const PAPER_BOOK_STEPS = ['booked', 'with_karigar', 'ready'] as const satisfies readonly OpenStep[];

/** The owner's switch for entering the paper book (MIG-1). */
export const paperBookSwitchSchema = z.object({ on: z.boolean() });

export const newOrderSchema = z
  .object({
    /** A known customer picked on the screen; null makes a new customer from mobile + name (ORD-4). */
    customerId: idSchema.nullable(),
    mobile: mobileSchema,
    name: personName(60),
    items: itemsOf(orderItemSchema),
    ...details,
    /** The staff member who sold it (ORD-8, D42); null: whoever is saving it. */
    salespersonId: idSchema.nullable().default(null),
    /** URD: the amount agreed for old gold or silver taken in exchange (PAY-8, D43); 0 when none. */
    urd: paiseSchema.default(0),
    /** The advance taken now, apart from any URD; 0 when none. */
    advance: paiseSchema,
    advanceMethod: z.enum(METHOD_IDS).nullable(),
    advanceReference: text(40, 'the reference'),
    /**
     * Entering an open order from the paper book before go-live (MIG-1), only while the owner has
     * that switched on: it starts at the step it's at now, and its advance was paid before go-live.
     */
    paperBook: z.boolean().default(false),
    stepNow: z.enum(PAPER_BOOK_STEPS).default('booked'),
  })
  .refine((o) => o.advance === 0 || o.advanceMethod !== null, {
    path: ['advanceMethod'],
    message: 'Pick how the advance was paid',
  })
  .refine((o) => o.paperBook || o.stepNow === 'booked', { path: ['stepNow'], message: 'A new order starts at Booked' })
  .refine((o) => o.stepNow !== 'with_karigar' || o.karigarId !== null || o.newKarigar !== '', {
    path: ['karigarId'],
    message: 'Pick the karigar who has it',
  })
  .refine(oneKarigar, oneKarigarIssue);
export type NewOrderInput = z.input<typeof newOrderSchema>;
export type NewOrder = z.output<typeof newOrderSchema>;

/** Editing an order (ORD-6). Items keep their id, so a photo stays with its item; new items have id null. */
export const editOrderSchema = z
  .object({
    items: itemsOf(orderItemSchema.extend({ id: idSchema.nullable() })),
    ...details,
    /** The staff member who sold it (ORD-8); left out to keep it as it is. */
    salespersonId: idSchema.optional(),
    /** Set at hand-over (PAY-3); left out to keep it as it is. */
    finalAmount: paiseSchema.nullable().optional(),
  })
  .refine(oneKarigar, oneKarigarIssue);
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
  /** Moving to With karigar asks which karigar when none is set (STA-2): one from the list, or a new name (D38). */
  karigarId: idSchema.nullable().default(null),
  newKarigar: newKarigarSchema,
});
export type StepInput = z.input<typeof stepSchema>;

/**
 * A note on an open order (STA-7, D44), mostly after calling the customer to collect: what they
 * said, the day they said they'd come, or both. Notes are never changed; a newer one takes over.
 */
export const orderNoteSchema = z
  .object({
    text: text(200, 'the note'),
    /** The day they said they'd come; null when they didn't say. */
    comingOn: isoDateSchema.nullable().default(null),
  })
  .refine((n) => n.text !== '' || n.comingOn !== null, { path: ['text'], message: "Write what they said, or pick the day they'll come" });
export type OrderNoteInput = z.input<typeof orderNoteSchema>;

/** Photos are shrunk on the device before sending (D32): at most this many pixels on the long side. */
export const PHOTO_MAX_SIDE = 1600;
/** The most a photo may be once shrunk. */
export const PHOTO_MAX_BYTES = 3 * 1024 * 1024;

/**
 * A payment (PAY-1): Money in, or Money back (PAY-6). The amount is typed as a plain positive
 * number either way; Money back is stored as a negative amount, so the paid total is a plain sum.
 */
export const paymentSchema = z.object({
  direction: z.enum(['in', 'back']),
  amount: z.number().int().positive('Enter the amount').max(MAX_PAISE, 'That amount is too large'),
  method: z.enum(METHOD_IDS, 'Pick how it was paid'),
  reference: text(40, 'the reference'),
});
export type PaymentInput = z.input<typeof paymentSchema>;

/**
 * Hand over to customer (STA-2, PAY-3): the final amount if it differs from the estimate, the money
 * taken now and how, then Delivered, in one save. `from` is the step the screen showed.
 */
export const handOverSchema = z
  .object({
    from: z.enum(ORDER_STATUSES),
    /** null: the estimate stands. */
    finalAmount: paiseSchema.nullable(),
    /** 0 when nothing is taken now. */
    takingNow: paiseSchema,
    method: z.enum(METHOD_IDS).nullable(),
    reference: text(40, 'the reference'),
  })
  .refine((h) => h.takingNow === 0 || h.method !== null, { path: ['method'], message: 'Pick how it was paid' });
export type HandOverInput = z.input<typeof handOverSchema>;
