import { ArrowUpRight, type LucideIcon } from 'lucide-react';
import { useId, type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

/* The page pieces (D36): white cards on the grey page, no edges; figures in one strip. */

export function Section({
  title,
  hint,
  action,
  children,
  className,
}: {
  title: ReactNode;
  hint?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={cn('min-w-0 rounded-card bg-surface px-4 pt-4 pb-3 tablet:px-5 tablet:pt-5 tablet:pb-4', className)}>
      <div className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 id={id} className="text-heading text-ink">
          {title}
        </h2>
        {hint && <span className="text-small font-normal text-ink-2">{hint}</span>}
        {action && <span className="ml-auto">{action}</span>}
      </div>
      {children}
    </section>
  );
}

export function PageHeader({ title, sub, action }: { title: ReactNode; sub?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="flex flex-wrap items-center gap-x-3 gap-y-2 text-title text-balance">{title}</h1>
        {sub && <p className="mt-1.5 text-ink-2">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

/**
 * One figure in the strip (StatRow): a label, the big number and a line of detail. With `href` the
 * whole cell opens that list, and a small arrow says so. `danger` (Late) is red; `strong` is
 * maroon, for the one figure that matters most on the screen.
 */
export function StatFigure({
  label,
  value,
  tone = 'normal',
  detail,
  href,
}: {
  label: string;
  value: ReactNode;
  tone?: 'normal' | 'danger' | 'strong';
  /** One short line under the number: "Oldest 6 days late". */
  detail?: ReactNode;
  href?: string;
}) {
  const body = (
    <>
      <span className={cn('flex items-center justify-between gap-2 text-small font-semibold', tone === 'danger' ? 'text-danger' : 'text-ink-2')}>
        {label}
        {href && <ArrowUpRight aria-hidden className="size-4 shrink-0 text-ink-2 transition-colors group-hover:text-ink" strokeWidth={2} />}
      </span>
      {/* 28 px on a phone up to 40 px on a wide PC, so ₹1,33,800 fits a quarter of an iPad */}
      <span
        className={cn(
          'mt-1 text-[length:clamp(28px,2.9vw,40px)] leading-[1.05] font-bold tracking-[-0.03em] whitespace-nowrap tabular-nums',
          tone === 'danger' && 'text-danger',
          tone === 'strong' && 'text-brand-ink',
        )}
      >
        {value}
      </span>
      {detail && <span className="text-small text-ink-2">{detail}</span>}
    </>
  );
  const cls = 'flex min-w-0 flex-col gap-1 bg-surface px-4 pt-3.5 pb-4 tablet:px-5 tablet:pt-4';
  return href ? (
    <a href={href} className={cn(cls, 'group transition-colors hover:bg-surface-2')}>
      {body}
    </a>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** Figures in one white strip, split by hairlines: two to a row on a phone, all in one row from the iPad up. */
export function StatRow({ children, className }: ComponentProps<'div'>) {
  return (
    <div className={cn('grid grid-cols-2 gap-px overflow-hidden rounded-card bg-rule tablet:auto-cols-fr tablet:grid-flow-col tablet:grid-cols-none', className)}>
      {children}
    </div>
  );
}

const NOTE_TONE = {
  info: 'bg-surface-2 [&>p>svg]:text-ink',
  warning: 'bg-warning-tint [&>p>svg]:text-warning',
  danger: 'bg-danger-tint [&>p>svg]:text-danger',
} as const;

/** One line that says what to do next, under the step bar; `action`, a small button for it, sits at the right. */
export function Note({ icon: Icon, tone = 'info', action, children }: { icon: LucideIcon; tone?: keyof typeof NOTE_TONE; action?: ReactNode; children: ReactNode }) {
  return (
    <div className={cn('flex flex-wrap items-center justify-end gap-x-3 gap-y-2 rounded-control px-3 py-2.5 text-ink', NOTE_TONE[tone])}>
      <p className="flex min-w-0 flex-[1_1_16rem] items-start gap-2">
        <Icon aria-hidden className="mt-0.5 size-[18px] shrink-0" strokeWidth={1.5} />
        <span>{children}</span>
      </p>
      {action}
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="py-3 text-ink-2">{children}</p>;
}

/** Filters with their counts, as pills. The selected one is filled maroon. */
export function FilterChips<T extends string>({
  filters,
  value,
  onValueChange,
  label,
}: {
  filters: readonly { value: T; label: string; count?: number }[];
  value: T;
  onValueChange: (value: T) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {filters.map((f) => (
        <button
          key={f.value}
          type="button"
          aria-pressed={f.value === value}
          onClick={() => onValueChange(f.value)}
          className={cn(
            'h-(--control-h) rounded-full bg-surface px-4 font-medium text-ink transition-colors hover:bg-surface-2',
            'aria-pressed:bg-brand aria-pressed:text-on-brand',
          )}
        >
          {f.label}
          {f.count !== undefined && <span className="ml-1.5 font-normal tabular-nums opacity-75">{f.count}</span>}
        </button>
      ))}
    </div>
  );
}
