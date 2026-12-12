import { ClockAlert, type LucideIcon } from 'lucide-react';
import { useId, type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

/* The Swiss pieces: a section opens with a 2 px ink rule, not a box. */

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
    <section aria-labelledby={id} className={cn('border-t-2 border-ink pt-2', className)}>
      <div className="mb-1 flex items-baseline gap-3">
        <h2 id={id} className="text-label text-ink">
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
      <div>
        <h1 className="flex flex-wrap items-center gap-x-3 gap-y-2 text-title">{title}</h1>
        {sub && <p className="mt-1.5 text-ink-2">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

/** A big figure, flush left, with its label under it. Late (danger) also gets the clock sign. */
export function StatFigure({
  label,
  value,
  tone = 'normal',
  href,
}: {
  label: string;
  value: ReactNode;
  tone?: 'normal' | 'danger';
  href?: string;
}) {
  const body = (
    <>
      <span
        className={cn(
          'inline-flex items-center gap-1.5 text-figure whitespace-nowrap tabular-nums',
          tone === 'danger' && 'text-danger',
        )}
      >
        {tone === 'danger' && <ClockAlert aria-hidden className="size-[22px]" strokeWidth={1.5} />}
        {value}
      </span>
      <span className="text-small font-normal text-ink-2">{label}</span>
    </>
  );
  const cls = 'flex flex-col items-start gap-0.5 py-3 pr-4 text-ink';
  return href ? (
    <a href={href} className={cn(cls, 'hover:bg-surface-2')}>
      {body}
    </a>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** A row of big figures under one 2 px rule, split by hairlines. */
export function StatRow({ children, className }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'grid grid-cols-2 border-t-2 border-ink tablet:auto-cols-fr tablet:grid-flow-col',
        '[&>*]:border-rule [&>*+*]:tablet:border-l [&>*+*]:tablet:pl-4',
        className,
      )}
    >
      {children}
    </div>
  );
}

const NOTE_TONE = {
  info: 'bg-surface-2 [&>svg]:text-ink',
  warning: 'bg-warning-tint [&>svg]:text-warning',
  danger: 'bg-danger-tint [&>svg]:text-danger',
} as const;

/** One line that says what to do next, under the step bar. */
export function Note({ icon: Icon, tone = 'info', children }: { icon: LucideIcon; tone?: keyof typeof NOTE_TONE; children: ReactNode }) {
  return (
    <p className={cn('flex items-start gap-2 px-3 py-2.5 text-ink', NOTE_TONE[tone])}>
      <Icon aria-hidden className="mt-0.5 size-[18px] shrink-0" strokeWidth={1.5} />
      <span>{children}</span>
    </p>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="py-3 text-ink-2">{children}</p>;
}

/** Filters with their counts. The selected one is filled oxblood. */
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
            'h-(--control-h) border border-field bg-surface px-3.5 font-medium text-ink transition-colors hover:bg-surface-2',
            'aria-pressed:border-brand aria-pressed:bg-brand aria-pressed:text-on-brand',
          )}
        >
          {f.label}
          {f.count !== undefined && <span className="ml-1.5 font-normal tabular-nums">{f.count}</span>}
        </button>
      ))}
    </div>
  );
}
