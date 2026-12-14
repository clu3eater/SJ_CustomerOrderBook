import { daysBetween, isOverdue, STATUS_LABEL, STEPS, type OrderStatus, type StatusState, type Step } from '@jcoms/domain';
import { Check, ClockAlert, Pause } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/* Steps, pills and Late: docs/DESIGN_SYSTEM.md §7. Each step has its own name and colour. */

const CHIP: Record<OrderStatus, string> = {
  booked: 'bg-surface-2 text-ink-2',
  with_karigar: 'bg-brand-tint text-brand-ink',
  ready: 'bg-success-tint text-success',
  delivered: 'bg-success text-on-success',
  on_hold: 'bg-warning-tint text-warning',
  cancelled: 'bg-surface-2 text-ink-2 line-through',
};

export function StepChip({ status, className }: { status: OrderStatus; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center rounded-full px-2.5 text-small font-semibold leading-none whitespace-nowrap',
        CHIP[status],
        className,
      )}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

/** Urgent: the only solid maroon tag in a list, so it stands apart from the pale With karigar pill. */
export function UrgentTag({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex h-5 shrink-0 items-center rounded-full bg-brand px-2 text-small font-semibold text-on-brand', className)}>
      Urgent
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
 * The four steps as a track of circles: done ones brick-red with a tick, the current one maroon
 * with a dot, the rest an empty ring. On hold: the current circle turns amber with a pause sign.
 */
export function StepBar({ state, notes }: { state: StatusState; notes?: Partial<Record<Step, ReactNode>> }) {
  const { status, previousStep } = state;
  const at: Step | null = status === 'on_hold' || status === 'cancelled' ? previousStep : status;
  const atIndex = at ? STEPS.indexOf(at) : -1;

  return (
    <ol className="grid grid-cols-4">
      {STEPS.map((step, i) => {
        const done = status !== 'cancelled' && (i < atIndex || status === 'delivered');
        const current = status !== 'cancelled' && status !== 'delivered' && i === atIndex;
        const held = current && status === 'on_hold';
        return (
          <li key={step} aria-current={current ? 'step' : undefined} className="min-w-0">
            <div className="flex items-center">
              <span
                aria-hidden
                className={cn(
                  'grid size-7 shrink-0 place-items-center rounded-full border-2 border-rule bg-surface',
                  done && 'border-mark bg-mark text-on-brand',
                  current && 'border-step-current bg-step-current',
                  held && 'border-warning bg-warning-tint text-warning',
                )}
              >
                {done && <Check className="size-4" strokeWidth={2.5} />}
                {current && !held && <span className="size-2.5 rounded-full bg-on-brand" />}
                {held && <Pause className="size-3.5" strokeWidth={2.5} />}
              </span>
              {i < STEPS.length - 1 && (
                <span
                  aria-hidden
                  className={cn('mx-2 h-0.5 flex-1 rounded-full bg-rule', status !== 'cancelled' && (i < atIndex || status === 'delivered') && 'bg-mark')}
                />
              )}
            </div>
            <div className={cn('mt-2 pr-2', done || current ? 'text-ink' : 'text-ink-2', current && 'font-semibold')}>
              {STATUS_LABEL[step]}
              {held && <span className="sr-only"> (on hold)</span>}
              <span className="block text-small font-normal text-ink-2">{notes?.[step] ?? ' '}</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
