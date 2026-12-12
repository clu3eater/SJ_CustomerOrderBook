/**
 * Order steps (PRD STA-1 to STA-6).
 *
 * Booked → With karigar → Ready → Delivered, one tap at a time.
 * A step can go back one, to correct a mistake. Late is a flag worked out
 * from the delivery date (isOverdue), never a step.
 *
 * Who may do what (cancel, reopen, back from Delivered: owner only) is
 * checked by the caller, not here.
 */
export const STEPS = ['booked', 'with_karigar', 'ready', 'delivered'] as const;

export type Step = (typeof STEPS)[number];
export type OrderStatus = Step | 'on_hold' | 'cancelled';
export type OpenStep = Exclude<Step, 'delivered'>;

export const STATUS_LABEL: Record<OrderStatus, string> = {
  booked: 'Booked',
  with_karigar: 'With karigar',
  ready: 'Ready',
  delivered: 'Delivered',
  on_hold: 'On hold',
  cancelled: 'Cancelled',
};

export function isOpenStep(status: OrderStatus): status is OpenStep {
  return status === 'booked' || status === 'with_karigar' || status === 'ready';
}

/** Open = still being worked on: not delivered and not cancelled. */
export function isOpen(status: OrderStatus): boolean {
  return status !== 'delivered' && status !== 'cancelled';
}

/**
 * Late: the delivery date has passed and the order is still open.
 * Dates are business dates as "YYYY-MM-DD" (see businessDate), so string order is date order.
 */
export function isOverdue(status: OrderStatus, deliveryDate: string, today: string): boolean {
  return isOpen(status) && deliveryDate < today;
}

export interface StatusState {
  status: OrderStatus;
  /** For on_hold and cancelled: the step the order was at. Otherwise null. */
  previousStep: OpenStep | null;
}

export type StatusAction =
  | { type: 'advance' } // to the next step, Ready → Delivered included
  | { type: 'back' } // one step back, to correct a mistake
  | { type: 'hold' }
  | { type: 'resume' }
  | { type: 'cancel' }
  | { type: 'reopen' }; // a cancelled order, back to the step it was at

export type StatusError =
  | 'order_closed'
  | 'on_hold'
  | 'already_on_hold'
  | 'not_on_hold'
  | 'at_first_step'
  | 'use_reopen'
  | 'not_cancelled';

export type StatusResult =
  | { ok: true; from: OrderStatus; to: OrderStatus; state: StatusState }
  | { ok: false; error: StatusError };

const fail = (error: StatusError): StatusResult => ({ ok: false, error });
const move = (from: StatusState, to: StatusState): StatusResult => ({
  ok: true,
  from: from.status,
  to: to.status,
  state: to,
});

/** The one place step changes are decided. */
export function applyStatus(state: StatusState, action: StatusAction): StatusResult {
  const { status } = state;

  switch (action.type) {
    case 'advance': {
      if (status === 'on_hold') return fail('on_hold');
      if (!isOpenStep(status)) return fail('order_closed');
      const next = STEPS[STEPS.indexOf(status) + 1];
      return next ? move(state, { status: next, previousStep: null }) : fail('order_closed');
    }
    case 'back': {
      if (status === 'on_hold') return fail('on_hold');
      if (status === 'cancelled') return fail('use_reopen');
      const previous = STEPS[STEPS.indexOf(status) - 1];
      if (!previous || previous === 'delivered') return fail('at_first_step');
      return move(state, { status: previous, previousStep: null });
    }
    case 'hold': {
      if (status === 'on_hold') return fail('already_on_hold');
      if (!isOpenStep(status)) return fail('order_closed');
      return move(state, { status: 'on_hold', previousStep: status });
    }
    case 'resume': {
      if (status !== 'on_hold' || !state.previousStep) return fail('not_on_hold');
      return move(state, { status: state.previousStep, previousStep: null });
    }
    case 'cancel': {
      if (!isOpen(status)) return fail('order_closed');
      const step = status === 'on_hold' ? state.previousStep : isOpenStep(status) ? status : null;
      return move(state, { status: 'cancelled', previousStep: step });
    }
    case 'reopen': {
      if (status !== 'cancelled') return fail('not_cancelled');
      return move(state, { status: state.previousStep ?? 'booked', previousStep: null });
    }
    default: {
      const unknown: never = action;
      return unknown;
    }
  }
}
