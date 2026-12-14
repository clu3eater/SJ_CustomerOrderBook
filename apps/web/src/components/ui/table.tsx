import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

/* Tables: quiet headings over a hairline, hairlines between rows, numbers on the right. */

export function Table({ className, ...props }: ComponentProps<'table'>) {
  return (
    <div className="overflow-x-auto">
      <table className={cn('w-full border-collapse text-body', className)} {...props} />
    </div>
  );
}

export function Th({ className, numeric, ...props }: ComponentProps<'th'> & { numeric?: boolean }) {
  return (
    <th
      scope="col"
      className={cn(
        'border-b border-rule py-2 pr-3 text-left text-small font-semibold whitespace-nowrap text-ink-2 last:pr-0',
        numeric && 'text-right',
        className,
      )}
      {...props}
    />
  );
}

export function Td({ className, numeric, ...props }: ComponentProps<'td'> & { numeric?: boolean }) {
  return (
    <td
      className={cn(
        'border-b border-rule py-3 pr-3 align-top last:pr-0 [tr:last-child>&]:border-b-0',
        numeric && 'text-right whitespace-nowrap tabular-nums',
        className,
      )}
      {...props}
    />
  );
}

export function Tr({ className, ...props }: ComponentProps<'tr'>) {
  return <tr className={cn('hover:bg-surface-2', className)} {...props} />;
}
