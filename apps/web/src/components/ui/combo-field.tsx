import { findName, tidyName } from '@jcoms/domain';
import { Command } from 'cmdk';
import { Check, ChevronDown, Plus } from 'lucide-react';
import { useRef, useState, type Ref } from 'react';
import type { FieldControlProps } from '@/components/ui/field';
import { cn } from '@/lib/cn';

/** Row values that can't be names: the "Add …" row and the "Not yet" row. */
const ADD = '\u0000add';
const NONE = '\u0000none';

const itemClass = 'flex min-h-(--field-h) cursor-pointer items-center gap-2 rounded-control px-3 py-2 data-[selected=true]:bg-surface-2';

const lower = (s: string) => s.toLocaleLowerCase('en-IN');

/** Names that start with what is typed, then names that contain it; all of them when nothing is typed. */
function matching(names: readonly string[], typed: string): string[] {
  if (typed === '') return [...names];
  const key = lower(typed);
  const starts = names.filter((n) => lower(n).startsWith(key));
  return [...starts, ...names.filter((n) => !starts.includes(n) && lower(n).includes(key))];
}

export interface ComboFieldProps extends Omit<Partial<FieldControlProps>, 'id'> {
  /** What screen readers call it: the same words as the visible label. */
  label: string;
  /** The name the field holds now; '' for none. */
  value: string;
  /** The names to pick from, in the order to show them. */
  names: readonly string[];
  /**
   * What was picked or typed: a name from the list, spelt as it is there; a new name, tidied
   * (`tidyName`); or '' when emptied.
   */
  onChange: (name: string) => void;
  /** The row that takes a new name: "Add “Nose pin”". */
  addLabel: (name: string) => string;
  /** A first row that empties the field, e.g. "Not yet". */
  noneLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  onBlur?: () => void;
  className?: string;
  /** The text box, so a form can focus it (React Hook Form's `field.ref`). */
  ref?: Ref<HTMLInputElement>;
}

/**
 * Pick from a list or type a new name (ORD-2, KAR-1, D38): "What" on an item, and the karigar.
 * Tapping it shows the whole list; typing narrows it, and a name that isn't on it gets an
 * "Add …" row. Arrow keys move, Enter picks, Esc puts back what was there. Leaving the field
 * keeps what was typed: a name on the list (ignoring case) is that one, anything else is new.
 */
export function ComboField({
  label,
  value,
  names,
  onChange,
  addLabel,
  noneLabel,
  placeholder,
  disabled,
  onBlur,
  className,
  ref,
  ...control
}: ComboFieldProps) {
  // What is typed while the field is being changed; null shows `value`.
  const [typed, setTyped] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  // The highlighted row, for what was typed when it was moved to; typing again starts afresh.
  const [pick, setPick] = useState<{ q: string; value: string } | null>(null);
  const input = useRef<HTMLInputElement | null>(null);

  const q = typed?.trim() ?? '';
  const shown = matching(names, q);
  const exact = findName(q, names);
  const adding = q !== '' && exact === undefined ? tidyName(q) : null;
  const rows = [...(noneLabel && q === '' ? [NONE] : []), ...shown, ...(adding !== null ? [ADD] : [])];
  const first = q === '' ? (value !== '' && names.includes(value) ? value : rows[0]) : (exact ?? shown[0] ?? ADD);
  const selected = pick && pick.q === q && rows.includes(pick.value) ? pick.value : (first ?? '');

  const commit = (name: string) => {
    setTyped(null);
    setOpen(false);
    if (name !== value) onChange(name);
  };
  const choose = (row: string) => commit(row === ADD ? (adding ?? '') : row === NONE ? '' : row);

  return (
    <Command
      shouldFilter={false}
      loop
      label={label}
      value={selected}
      onValueChange={(row) => setPick({ q, value: row })}
      className={cn('relative', className)}
      onKeyDown={(e) => {
        if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !open) setOpen(true);
        if (e.key === 'Escape' && open) {
          // Closes the list only, not a dialog it sits in.
          e.stopPropagation();
          setTyped(null);
          setOpen(false);
        }
      }}
    >
      <div
        className={cn(
          'flex h-(--field-h) items-center rounded-control border border-field bg-surface text-input text-ink',
          'focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus',
          'has-[input[aria-invalid=true]]:border-danger has-[input[aria-invalid=true]]:ring-1 has-[input[aria-invalid=true]]:ring-danger has-[input[aria-invalid=true]]:ring-inset',
          'has-[input:disabled]:opacity-45',
        )}
        // A tap on the arrow opens the list too.
        onMouseDown={(e) => {
          if (e.target === input.current || disabled) return;
          e.preventDefault();
          input.current?.focus();
          setOpen(true);
        }}
      >
        <Command.Input
          {...control}
          ref={(node) => {
            input.current = node;
            if (typeof ref === 'function') ref(node);
            else if (ref) ref.current = node;
          }}
          value={typed ?? value}
          onValueChange={(text) => {
            setTyped(text);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={() => {
            if (typed !== null) commit(typed.trim() === '' ? '' : (findName(typed, names) ?? tidyName(typed)));
            else setOpen(false);
            onBlur?.();
          }}
          disabled={disabled}
          placeholder={placeholder}
          className="h-full min-w-0 flex-1 bg-transparent px-3 outline-none placeholder:text-ink-2"
        />
        <ChevronDown aria-hidden strokeWidth={1.5} className="mr-3 size-[18px] shrink-0 text-ink-2" />
      </div>
      {open && rows.length > 0 && (
        <Command.List
          // Keeps the focus in the box while a row is tapped, so the tap lands.
          onMouseDown={(e) => e.preventDefault()}
          className="absolute top-full left-0 z-(--z-menu) mt-1.5 max-h-[min(40dvh,320px)] w-full overflow-y-auto rounded-card bg-surface p-1 text-ink shadow-menu"
        >
          {rows.map((row) =>
            row === NONE ? (
              <Command.Item key={row} value={row} onSelect={choose} className={cn(itemClass, 'text-ink-2')}>
                {noneLabel}
              </Command.Item>
            ) : row === ADD ? (
              <Command.Item key={row} value={row} onSelect={choose} className={cn(itemClass, 'font-semibold')}>
                <Plus aria-hidden className="size-[18px] shrink-0 text-brand" strokeWidth={1.5} />
                {addLabel(adding ?? '')}
              </Command.Item>
            ) : (
              <Command.Item key={row} value={row} onSelect={choose} className={cn(itemClass, 'justify-between')}>
                {row}
                {row === value && <Check aria-label="picked now" className="size-[18px] shrink-0 text-ink-2" strokeWidth={1.5} />}
              </Command.Item>
            ),
          )}
        </Command.List>
      )}
    </Command>
  );
}
