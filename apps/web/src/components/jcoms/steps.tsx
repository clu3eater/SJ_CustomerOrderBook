import { daysBetween, isOverdue, STATUS_LABEL, STEPS, type OrderStatus, type StatusState, type Step } from '@jcoms/domain';
import { ClockAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/* Steps, chips and Late: docs/DESIGN_SYSTEM.md §7. Each step has its own name and shape. */

const CHIP: Record<OrderStatus, string> = {
  booked: 'border-field text-ink-2',
  with_karigar: 'border-transparent bg-surface-2 text-ink',
  ready: 'border-success text-success',
  delivered: 'border-success bg-success text-on-success',
  on_hold: 'border-transparent bg-warning-tint text-warning',
  cancelled: 'border-dashed border-field text-ink-2 line-through',
};

export function StepChip({ status, className }: { status: OrderStatus; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center border px-2 text-small leading-none whitespace-nowrap',
        CHIP[status],
        className,
      )}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

/** "2 days late", only while the order is open and its delivery date has passed. */
export function LateFlag({ status, deliveryDate, today }: { status: OrderStatus; deliveryDate: string; today: string }) {
  if (!isOverdue(status, deliveryDate, today)) return null;
  const days = daysBetween(deliveryDate, today);
  return (
    <span className="inline-flex items-center gap-1 text-small whitespace-nowrap text-danger">
      <ClockAlert aria-hidden className="size-4" strokeWidth={1.5} />
      {days === 1 ? '1 day late' : `${days} days late`}
    </span>
  );
}

/**
 * The four steps with a 4 px bar each: done in ink, the current one in oxblood
 * (gold in dark), the rest in stone. On hold: the current bar turns amber and dashed.
 */
export function StepBar({ state, notes }: { state: StatusState; notes?: Partial<Record<Step, ReactNode>> }) {
  const { status, previousStep } = state;
  const at: Step | null = status === 'on_hold' || status === 'cancelled' ? previousStep : status;
  const atIndex = at ? STEPS.indexOf(at) : -1;

  return (
    <ol className="grid grid-cols-2 gap-x-2 gap-y-4 tablet:grid-cols-4">
      {STEPS.map((step, i) => {
        const done = status !== 'cancelled' && (i < atIndex || status === 'delivered');
        const current = status !== 'cancelled' && status !== 'delivered' && i === atIndex;
        return (
          <li
            key={step}
            aria-current={current ? 'step' : undefined}
            className={cn(
              'border-t-4 border-rule pt-2 text-ink-2',
              done && 'border-ink text-ink',
              current && 'border-step-current font-semibold text-ink',
              current && status === 'on_hold' && 'border-dashed border-warning',
            )}
          >
            {STATUS_LABEL[step]}
            {current && status === 'on_hold' && <span className="sr-only"> (on hold)</span>}
            <span className="block text-small font-normal text-ink-2">{notes?.[step] ?? ' '}</span>
          </li>
        );
      })}
    </ol>
  );
}
