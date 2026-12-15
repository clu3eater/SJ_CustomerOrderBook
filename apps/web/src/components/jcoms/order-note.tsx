import { MessageSquareText } from 'lucide-react';
import { cn } from '@/lib/cn';
import { dateTime } from '@/lib/format';
import { comingWords, noteDay } from '@/lib/notes';
import type { OrderNote } from '@/lib/orders';

/*
 * The newest note on an open order (STA-7, D44): the day they said they'd come, first so a long
 * note can't hide it, then what they said. A day that has gone by while the order is still open
 * shows in amber.
 */

function Coming({ comingOn, today }: { comingOn: string; today: string }) {
  const { words, passed } = comingWords(comingOn, today);
  return <span className={cn('font-semibold', passed ? 'text-warning' : 'text-ink')}>{words}</span>;
}

/** "Coming Thu 17 Dec · Will bring the chain", or either alone. */
function Said({ note, today }: { note: OrderNote; today: string }) {
  return (
    <>
      {note.comingOn && <Coming comingOn={note.comingOn} today={today} />}
      {note.comingOn && note.text && ' · '}
      {note.text}
    </>
  );
}

/** One short line under an order in a list: "Today: No answer", "Mon 14 Dec: Coming Thu 17 Dec · Will bring the chain". */
export function NoteLine({ note, today, className }: { note: OrderNote; today: string; className?: string }) {
  return (
    <span className={cn('flex min-w-0 items-center gap-1.5 text-small text-ink-2', className)}>
      <MessageSquareText aria-hidden className="size-3.5 shrink-0" strokeWidth={1.5} />
      <span className="truncate">
        {noteDay(note.at, today)}: <Said note={note} today={today} />
      </span>
    </span>
  );
}

/** The newest note on the order page, under the line that says what to do next. */
export function LastNote({ note, today }: { note: OrderNote & { by: string }; today: string }) {
  return (
    <div className="flex items-start gap-2 px-3">
      <MessageSquareText aria-hidden className="mt-0.5 size-[18px] shrink-0 text-ink-2" strokeWidth={1.5} />
      <p className="min-w-0 text-ink">
        <Said note={note} today={today} />
        <span className="block text-small text-ink-2">
          Last note, {dateTime(note.at, today)} · {note.by}
        </span>
      </p>
    </div>
  );
}
