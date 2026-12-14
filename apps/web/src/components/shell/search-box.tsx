import { formatMobile, searchFor } from '@jcoms/domain';
import { Command } from 'cmdk';
import { Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Money } from '@/components/jcoms/money';
import { StepChip } from '@/components/jcoms/steps';
import { cn } from '@/lib/cn';
import { useSearch } from '@/lib/orders';
import { useDebounced } from '@/lib/use-debounced';

const groupClass = cn(
  '[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1',
  '[&_[cmdk-group-heading]]:text-label [&_[cmdk-group-heading]]:text-ink-2',
);
const itemClass = 'flex cursor-pointer items-center justify-between gap-4 rounded-control px-3 py-2 data-[selected=true]:bg-surface-2';

/**
 * The one search box (SRCH-1, Command in docs/DESIGN_SYSTEM.md §9): in the menu on a PC, the top bar below that.
 * An order number, part of a mobile or part of a name; results drop down under it. Arrow keys move,
 * Enter opens, Esc clears. "/" jumps to it from anywhere that isn't a text field.
 */
export function SearchBox({ className }: { className?: string }) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  // The highlighted result, for the search it was picked in; each new search starts on its first result.
  const [pick, setPick] = useState<{ q: string; value: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const wanted = searchFor(text);
  const q = useDebounced(wanted ? text.trim() : '', 150);
  const results = useSearch(q);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable="true"]')) return;
      e.preventDefault();
      input.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const go = (hash: string) => {
    setText('');
    setOpen(false);
    input.current?.blur();
    window.location.hash = hash;
  };

  const data = q !== '' ? results.data : undefined;
  const found = (data?.orders.length ?? 0) + (data?.customers.length ?? 0);
  const first = data?.orders[0] ? `order-${data.orders[0].orderNo}` : data?.customers[0] ? `customer-${data.customers[0].id}` : '';
  const selected = pick && pick.q === q ? pick.value : first;
  let message: string | null = null;
  if (!wanted) message = 'Keep typing: two letters of a name, or the digits of a mobile or order number.';
  else if (!data || q !== text.trim()) message = results.isError ? results.error.message : 'Searching…';
  else if (found === 0) message = `No order or customer matches “${text.trim()}”.`;

  return (
    <Command
      shouldFilter={false}
      loop
      value={selected}
      onValueChange={(value) => setPick({ q, value })}
      label="Search orders and customers"
      className={cn('relative', className)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          setText('');
          input.current?.blur();
        }
      }}
    >
      <div className="flex h-(--control-h) items-center gap-2 rounded-control bg-on-binding/12 px-3 text-on-binding focus-within:bg-surface focus-within:text-ink focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-on-binding">
        <Search aria-hidden className="size-[18px] shrink-0 opacity-80" strokeWidth={1.75} />
        <Command.Input
          ref={input}
          value={text}
          onValueChange={(value) => {
            setText(value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          placeholder="Search"
          className="h-full min-w-0 flex-1 bg-transparent text-current outline-none placeholder:text-current placeholder:opacity-80"
        />
        <kbd aria-hidden className="hidden rounded-[6px] border border-current/30 px-1.5 font-sans text-small opacity-80 pc:inline">
          /
        </kbd>
      </div>
      {open && text.trim() !== '' && (
        <Command.List
          // Keeps the focus in the box while a result is tapped, so the tap lands.
          onMouseDown={(e) => e.preventDefault()}
          className="absolute top-full left-0 z-(--z-menu) mt-1.5 max-h-[min(60dvh,480px)] w-full min-w-[min(26rem,calc(100vw-1.5rem))] overflow-y-auto rounded-card bg-surface p-1 text-ink shadow-menu"
        >
          {message ? (
            <p className="px-3 py-2 text-ink-2">{message}</p>
          ) : (
            <>
              {data!.orders.length > 0 && (
                <Command.Group heading="Orders" className={groupClass}>
                  {data!.orders.map((o) => (
                    <Command.Item key={o.orderNo} value={`order-${o.orderNo}`} onSelect={() => go(`#orders/${o.orderNo}`)} className={itemClass}>
                      <span className="min-w-0">
                        <b>{o.customer}</b> <span className="text-small text-ink-2 tabular-nums">#{o.orderNo}</span>
                        <span className="block text-small text-ink-2">{o.items}</span>
                      </span>
                      <StepChip status={o.status} />
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
              {data!.customers.length > 0 && (
                <Command.Group heading="Customers" className={groupClass}>
                  {data!.customers.map((c) => (
                    <Command.Item key={c.id} value={`customer-${c.id}`} onSelect={() => go(`#customers/${c.id}`)} className={itemClass}>
                      <span className="min-w-0">
                        <b>{c.name}</b>
                        <span className="block text-small text-ink-2 tabular-nums">
                          {formatMobile(c.mobile)} · {c.openOrders === 1 ? '1 open order' : `${c.openOrders} open orders`}
                        </span>
                      </span>
                      {c.owes > 0 && (
                        <span className="text-small whitespace-nowrap text-ink-2">
                          owes <Money value={c.owes} className="font-semibold text-ink" />
                        </span>
                      )}
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
            </>
          )}
        </Command.List>
      )}
    </Command>
  );
}
