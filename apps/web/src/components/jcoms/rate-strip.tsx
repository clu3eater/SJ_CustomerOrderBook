import { useQueryClient } from '@tanstack/react-query';
import { formatINR, rateChange, rateUnitLabel, type MetalId, type Paise } from '@jcoms/domain';
import { ArrowDown, ArrowUp, Pencil } from 'lucide-react';
import { useState } from 'react';
import { Money } from '@/components/jcoms/money';
import { MoneyInput } from '@/components/jcoms/number-inputs';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog';
import { toast } from '@/components/ui/toaster';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { shortDate, timeOf } from '@/lib/format';
import { rateKeys, type RateBoard } from '@/lib/rates';
import { useSaveKey } from '@/lib/save-key';

/**
 * Today's rates (RATE-2, D39), beside the title on Today, straight on the page like a printed price
 * board: no card, a column per metal type with a hairline on its left. Each has the rate in the
 * metal's own unit and how it moved since the last day: green up, red down, with an arrow (and the
 * words for screen readers), never the colour alone. Until someone types today's rates, the last
 * ones show dimmed with a button to set them. Anyone signed in may set them.
 *
 * It fills its place and arranges itself by its own width (a container): the label beside the rates
 * when all fit in one row, above them when not; the rates in one row from 700 px, else two by two.
 */
export function RateStrip({ board, offline = false, className }: { board: RateBoard; offline?: boolean; className?: string }) {
  const [setting, setSetting] = useState(false);
  const metals = board.metals;
  const set = metals.filter((m) => m.today !== null);
  const allSet = set.length === metals.length;
  // The latest entry of the day says when, and by whom.
  const latest = set.map((m) => m.today!).sort((a, b) => b.at.localeCompare(a.at))[0];
  const status =
    set.length === 0
      ? metals.some((m) => m.last)
        ? 'Not set today: the last rates'
        : 'No rates yet'
      : `${allSet ? 'Set' : 'Partly set'} ${timeOf(latest!.at)} by ${latest!.by}`;

  return (
    <div className={cn('@container', className)}>
      <section aria-labelledby="todays-rate" className="flex flex-col gap-3 @min-[860px]:flex-row @min-[860px]:items-stretch @min-[860px]:justify-end">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 @min-[860px]:flex-col @min-[860px]:items-start @min-[860px]:justify-center @min-[860px]:gap-0.5 @min-[860px]:pr-6">
          <h2 id="todays-rate" className="text-label">
            Today’s rate
          </h2>
          <span className="text-small text-ink-2">{status}</span>
          {allSet ? (
            <button
              type="button"
              disabled={offline}
              onClick={() => setSetting(true)}
              className="inline-flex min-h-6 items-center gap-1 text-small pointer-coarse:min-h-11 font-semibold text-brand-ink hover:underline disabled:opacity-45 disabled:hover:no-underline @min-[860px]:mt-0.5"
            >
              <Pencil aria-hidden className="size-3.5" strokeWidth={2} />
              Change
            </button>
          ) : (
            // Not set yet today: a real button, since it's the thing to do.
            <Button variant="primary" disabled={offline} onClick={() => setSetting(true)} className="px-3 text-small @min-[860px]:mt-1.5">
              <Pencil aria-hidden strokeWidth={2} />
              Set today’s rate
            </Button>
          )}
        </div>
        <ul className="grid grid-cols-2 gap-y-4 @min-[700px]:flex @min-[700px]:flex-wrap">
          {metals.map((m) => {
            const shown = m.today ?? m.last;
            const change = rateChange(m.today, m.last);
            return (
              <li key={m.id} className="flex min-w-0 flex-col gap-1 border-l border-rule px-4 tablet:px-5 @min-[860px]:px-6">
                <span className="text-small font-semibold text-ink-2">{m.name}</span>
                {shown ? (
                  <span className="flex items-baseline gap-x-1 whitespace-nowrap">
                    <Money value={shown.rate} className={cn('text-[22px] leading-tight font-bold tracking-[-0.02em]', m.today === null && 'text-ink-2')} />
                    <span className="text-small text-ink-2">{rateUnitLabel(shown.unit, true)}</span>
                  </span>
                ) : (
                  <span className="text-[22px] leading-tight font-bold text-ink-2" aria-label="No rate yet">
                    –
                  </span>
                )}
                <span className="text-small text-ink-2">
                  {m.today === null ? (
                    m.last ? (
                      `Last set ${shortDate(m.last.date, board.today)}`
                    ) : (
                      'Not set yet'
                    )
                  ) : change === null ? (
                    'First rate'
                  ) : change === 0 ? (
                    'No change'
                  ) : (
                    <span className={cn('inline-flex items-center gap-0.5 font-semibold whitespace-nowrap', change > 0 ? 'text-success' : 'text-danger')}>
                      {change > 0 ? <ArrowUp aria-hidden className="size-3.5" strokeWidth={2.5} /> : <ArrowDown aria-hidden className="size-3.5" strokeWidth={2.5} />}
                      <span className="sr-only">{change > 0 ? 'Up' : 'Down'} </span>
                      <Money value={Math.abs(change) as Paise} />
                    </span>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
        <SetRatesDialog board={board} open={setting} onClose={() => setSetting(false)} />
      </section>
    </div>
  );
}

/** Today's rates, one field per metal type, filled in with today's or the last rates (RATE-2). */
function SetRatesDialog({ board, open, onClose }: { board: RateBoard; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogTitle>Today’s rates</DialogTitle>
        <DialogDescription>Type each rate as on the rate board. The last rates are filled in: change the ones that moved.</DialogDescription>
        {/* A fresh form each time it opens, from the rates as they are now. */}
        {open && <RatesForm board={board} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function RatesForm({ board, onClose }: { board: RateBoard; onClose: () => void }) {
  const queryClient = useQueryClient();
  const saveKey = useSaveKey();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A last rate in another unit (the owner changed the metal's unit) is no use as a start.
  const [values, setValues] = useState<Record<MetalId, Paise | null>>(() =>
    Object.fromEntries(board.metals.map((m) => [m.id, (m.today ?? (m.last?.unit === m.unit ? m.last : null))?.rate ?? null])),
  );

  const save = async () => {
    const rates = board.metals.flatMap((m) => (values[m.id] != null ? [{ metal: m.id, rate: values[m.id]! }] : []));
    if (rates.length === 0) {
      setError('Type at least one rate.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const next = await api<RateBoard>('POST', '/rates', { rates }, { saveKey: saveKey.key });
      queryClient.setQueryData(rateKeys.board, next);
      saveKey.renew();
      toast('Today’s rates saved.');
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="grid gap-4 tablet:grid-cols-2">
        {board.metals.map((m) => (
          <MoneyInput
            key={m.id}
            label={m.name}
            value={values[m.id] ?? null}
            suffix={rateUnitLabel(m.unit, true)}
            hint={m.today ? `Set at ${timeOf(m.today.at)} by ${m.today.by}` : m.last ? `Last: ${formatINR(m.last.rate)} on ${shortDate(m.last.date, board.today)}` : undefined}
            onValueChange={(v) => setValues((old) => ({ ...old, [m.id]: v }))}
          />
        ))}
      </div>
      {error && <p className="text-danger">{error}</p>}
      <DialogFooter>
        <Button type="submit" variant="primary" busy={busy}>
          Save rates
        </Button>
        <Button onClick={onClose}>Back without saving</Button>
      </DialogFooter>
    </form>
  );
}
