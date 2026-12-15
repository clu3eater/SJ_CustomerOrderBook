import { useMutation, useQueryClient } from '@tanstack/react-query';
import { businessDate, formatMobile, isOverdue, rateUnitLabel, STATUS_LABEL, type OrderStatus, type Step, type StepInput } from '@jcoms/domain';
import { ChevronLeft, CircleCheck, CirclePause, CirclePlay, CircleX, ClockAlert, Info, MessageSquarePlus, PackageCheck, Phone, RotateCcw, Send, Undo2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { EmptyState, Note, PageHeader, Section } from '@/components/jcoms/layout';
import { Money, Weight } from '@/components/jcoms/money';
import { LastNote } from '@/components/jcoms/order-note';
import { PhotoThumb } from '@/components/jcoms/photo-picker';
import { LateFlag, StepBar, StepChip } from '@/components/jcoms/steps';
import { Button } from '@/components/ui/button';
import { Confirm } from '@/components/ui/confirm';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog';
import { ComboField } from '@/components/ui/combo-field';
import { Field } from '@/components/ui/field';
import { toast } from '@/components/ui/toaster';
import { api, ApiError } from '@/lib/api';
import { dateTime, shortDate } from '@/lib/format';
import { describeHistory } from '@/lib/history';
import { lastNoteOf } from '@/lib/notes';
import { orderKeys, useKarigars, useOrder, type Order } from '@/lib/orders';
import { useSaveKey } from '@/lib/save-key';
import type { Staff } from '@/lib/session';
import { HandOverForm, MoneySection } from './order-money';
import { NoteDialog } from './order-note';

/** The order page (STA-1…6): the step bar and its buttons, items, money, details and history. */
export function OrderScreen({ orderNo, me, offline }: { orderNo: number; me: Staff; offline: boolean }) {
  const query = useOrder(orderNo);
  const karigars = useKarigars();
  const [noting, setNoting] = useState(false);

  if (query.isPending) return null;
  if (query.isError) {
    return (
      <>
        <BackToOrders />
        <PageHeader title="Order" />
        <EmptyState>{query.error.message}</EmptyState>
      </>
    );
  }
  const { order, today } = query.data;
  const karigarName = (id: number) => (order.karigar?.id === id ? order.karigar.name : karigars.data?.find((k) => k.id === id)?.name);
  const isOwner = me.role === 'owner';
  const closed = order.status === 'delivered' || order.status === 'cancelled';
  const items = order.items.length > 1 ? `${order.items[0]!.category} + ${order.items.length - 1} more` : order.items[0]?.category;

  return (
    <>
      <BackToOrders />
      <PageHeader
        title={
          <>
            {order.customer.name} <StepChip status={order.status} />
            <LateFlag status={order.status} deliveryDate={order.deliveryDate} today={today} />
            {order.urgent && order.status !== 'delivered' && order.status !== 'cancelled' && (
              <span className="inline-flex h-6 items-center rounded-full bg-brand px-2.5 text-small font-semibold text-on-brand">Urgent</span>
            )}
          </>
        }
        sub={
          <>
            Order <b className="text-ink tabular-nums">{order.orderNo}</b> · {items} ·{' '}
            <a href={`#customers/${order.customer.id}`} className="text-ink underline underline-offset-2 hover:text-brand-ink">
              Customer page
            </a>
          </>
        }
      />
      <div className="grid items-start gap-5 pc:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid gap-5">
          <StepSection order={order} today={today} isOwner={isOwner} offline={offline} karigarName={karigarName} onNote={() => setNoting(true)} />
          <Section title="Items">
            <ul>
              {order.items.map((item) => (
                <li key={item.id} className="flex items-start gap-3 border-b border-rule py-2.5 last:border-b-0">
                  {item.photoId !== null && <PhotoThumb id={item.photoId} label={`${item.category}, ${order.customer.name}`} />}
                  <span>
                    <b>{item.category}</b> · {item.metalName}
                    {item.weightMg !== null && (
                      <>
                        {' · '}
                        <Weight value={item.weightMg} />
                      </>
                    )}
                    {item.size && ` · size ${item.size}`}
                    {item.rate !== null && item.rateUnit !== null && (
                      <span className="block text-small text-ink-2">
                        Booked at <Money value={item.rate} /> {rateUnitLabel(item.rateUnit)}
                      </span>
                    )}
                    {item.notes && <span className="block text-small text-ink-2">{item.notes}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </Section>
          <Section
            title="History"
            hint="Newest first"
            action={
              // Notes (STA-7): mostly after calling the customer, but any open order can take one.
              !closed && (
                <button type="button" disabled={offline} onClick={() => setNoting(true)} className="text-ink underline underline-offset-2 hover:text-brand-ink disabled:opacity-45">
                  Add a note
                </button>
              )
            }
          >
            <ol>
              {order.history.map((line) => (
                <li key={line.id} className="border-b border-rule py-2 last:border-b-0">
                  {describeHistory(line, { today, karigarName })}
                  <span className="block text-small text-ink-2">
                    {dateTime(line.at, today)} · {line.by}
                  </span>
                </li>
              ))}
            </ol>
          </Section>
        </div>
        <div className="grid gap-5 max-pc:row-start-1">
          <MoneySection order={order} today={today} isOwner={isOwner} offline={offline} />
          <Section
            title="Details"
            action={
              (!closed || isOwner) && (
                <a href={`#orders/${order.orderNo}/edit`} className="text-ink underline underline-offset-2 hover:text-brand-ink">
                  Edit details
                </a>
              )
            }
          >
            <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-1.5">
              <Detail label="Delivery">
                {shortDate(order.deliveryDate, today)}
                {isOverdue(order.status, order.deliveryDate, today) && <span className="text-danger"> (late)</span>}
              </Detail>
              <Detail label="Karigar">
                {order.karigar ? (
                  <>
                    {order.karigar.name}
                    {order.karigar.phone && ` · ${formatMobile(order.karigar.phone)}`}
                  </>
                ) : (
                  'Not yet'
                )}
              </Detail>
              <Detail label="Urgent">{order.urgent ? 'Yes' : 'No'}</Detail>
              <Detail label="Mobile">{formatMobile(order.customer.mobile)}</Detail>
              <Detail label="Salesperson">{order.salesperson.name}</Detail>
              <Detail label="Entered">
                {shortDate(order.bookedOn, today)} by {order.createdBy}
              </Detail>
              {order.notes && <Detail label="Notes">{order.notes}</Detail>}
            </dl>
          </Section>
        </div>
      </div>
      <NoteDialog order={order} today={today} open={noting && !closed} onClose={() => setNoting(false)} />
    </>
  );
}

function BackToOrders() {
  return (
    <a href="#orders" className="-mb-4 inline-flex items-center gap-1 justify-self-start text-ink-2 hover:text-ink">
      <ChevronLeft aria-hidden className="size-[18px]" strokeWidth={1.5} />
      Orders
    </a>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-ink-2">{label}</dt>
      <dd>{children}</dd>
    </>
  );
}

type Action = StepInput['action'];

/** The step bar, one line about what to do next, and the buttons (docs/DESIGN_SYSTEM.md §10). */
function StepSection({
  order,
  today,
  isOwner,
  offline,
  karigarName,
  onNote,
}: {
  order: Order;
  today: string;
  isOwner: boolean;
  offline: boolean;
  karigarName: (id: number) => string | undefined;
  /** Opens Note the call (STA-7). */
  onNote: () => void;
}) {
  const queryClient = useQueryClient();
  const saveKey = useSaveKey();
  const [asking, setAsking] = useState<'karigar' | 'hand_over' | 'cancel' | null>(null);
  const { status } = order;

  const tap = useMutation({
    mutationFn: ({ action, karigarId = null, newKarigar = '' }: { action: Action } & Partial<KarigarPick>) =>
      api<{ status: OrderStatus }>('POST', `/orders/${order.orderNo}/step`, { action, from: status, karigarId, newKarigar }, { saveKey: saveKey.key }),
    onSuccess: ({ status: now }) => {
      saveKey.renew();
      setAsking(null);
      toast(`${order.customer.name}: ${STATUS_LABEL[now]}.`);
      void queryClient.invalidateQueries({ queryKey: orderKeys.one(order.orderNo) });
    },
    onError: (error) => {
      // A refusal leaves the key unused; only a lost connection keeps it, so a retry can't save twice.
      if (!(error instanceof ApiError) || error.status !== 0) saveKey.renew();
      toast(error.message);
      if (error instanceof ApiError && error.code === 'order_moved') void queryClient.invalidateQueries({ queryKey: orderKeys.one(order.orderNo) });
    },
  });
  const busy = tap.isPending;
  const run = (action: Action, karigar?: KarigarPick) => tap.mutate({ action, ...karigar });

  const atStep: Step | null = status === 'on_hold' || status === 'cancelled' ? order.previousStep : status;
  const canBack = (status === 'with_karigar' || status === 'ready' || (status === 'delivered' && isOwner)) && !offline;
  const lastNote = status !== 'delivered' && status !== 'cancelled' ? lastNoteOf(order.history) : null;
  const noteCall = (
    <Button disabled={offline} onClick={onNote}>
      <MessageSquarePlus aria-hidden strokeWidth={1.5} />
      Note the call
    </Button>
  );

  let main: ReactNode = null;
  if (status === 'booked') {
    main = order.karigar ? (
      <Button variant="primary" busy={busy} disabled={offline} onClick={() => run('advance')}>
        <Send aria-hidden strokeWidth={1.5} />
        Send to {order.karigar.name}
      </Button>
    ) : (
      <Button variant="primary" disabled={offline || busy} onClick={() => setAsking('karigar')}>
        <Send aria-hidden strokeWidth={1.5} />
        Send to karigar
      </Button>
    );
  } else if (status === 'with_karigar') {
    main = (
      <Button variant="primary" busy={busy} disabled={offline} onClick={() => run('advance')}>
        <CircleCheck aria-hidden strokeWidth={1.5} />
        Mark Ready
      </Button>
    );
  } else if (status === 'ready') {
    main = (
      <Button variant="primary" disabled={offline || busy} onClick={() => setAsking('hand_over')}>
        <PackageCheck aria-hidden strokeWidth={1.5} />
        Hand over to customer
      </Button>
    );
  } else if (status === 'on_hold') {
    main = (
      <Button variant="primary" busy={busy} disabled={offline} onClick={() => run('resume')}>
        <CirclePlay aria-hidden strokeWidth={1.5} />
        Resume
      </Button>
    );
  } else if (status === 'cancelled' && isOwner) {
    main = (
      <Button variant="primary" busy={busy} disabled={offline} onClick={() => run('reopen')}>
        <RotateCcw aria-hidden strokeWidth={1.5} />
        Reopen
      </Button>
    );
  }

  return (
    <section aria-label="Step" className="grid gap-5 rounded-card bg-surface p-4 tablet:p-5">
      <StepBar state={{ status, previousStep: order.previousStep }} notes={stepNotes(order, today, karigarName)} />
      <div className="grid gap-3 empty:hidden">
        <NextNote order={order} today={today} atStep={atStep} noteCall={noteCall} />
        {lastNote && <LastNote note={lastNote} today={today} />}
      </div>
      {asking === 'hand_over' && status === 'ready' ? (
        <HandOverForm order={order} offline={offline} onClose={() => setAsking(null)} />
      ) : (
        <div className="flex flex-wrap items-center gap-2.5">
          {main}
          {canBack && (
            <Button disabled={busy} onClick={() => run('back')}>
              <Undo2 aria-hidden strokeWidth={1.5} />
              Back one step
            </Button>
          )}
          {(status === 'booked' || status === 'with_karigar' || status === 'ready') && (
            <Button disabled={busy || offline} onClick={() => run('hold')}>
              <CirclePause aria-hidden strokeWidth={1.5} />
              Put on hold
            </Button>
          )}
          {isOwner && status !== 'delivered' && status !== 'cancelled' && (
            // Far from the main button, so a quick tap on the iPad can't hit it.
            <Button variant="danger" className="ml-auto" disabled={busy || offline} onClick={() => setAsking('cancel')}>
              <CircleX aria-hidden strokeWidth={1.5} />
              Cancel order
            </Button>
          )}
        </div>
      )}

      <PickKarigar open={asking === 'karigar'} onClose={() => setAsking(null)} busy={busy} onPick={(karigar) => run('advance', karigar)} />
      <Confirm
        open={asking === 'cancel'}
        onOpenChange={(open) => !open && setAsking(null)}
        title="Cancel this order?"
        description="Payments stay on record. If you give money back, add it under Money as Money back. You can reopen it later."
        confirmLabel="Yes, cancel it"
        keepLabel="Keep the order"
        danger
        onConfirm={() => run('cancel')}
      />
    </section>
  );
}

const dayOf = (moment: string, today: string) => shortDate(businessDate(new Date(moment)), today);

/** Under each done step: when, and for With karigar, who has it. */
function stepNotes(order: Order, today: string, karigarName: (id: number) => string | undefined): Partial<Record<Step, ReactNode>> {
  const last = (to: Step) => order.history.find((h) => h.kind === 'step' && h.to === to && h.details.action !== 'back');
  const sent = last('with_karigar');
  const sentTo = typeof sent?.details.karigarId === 'number' ? karigarName(sent.details.karigarId) : order.karigar?.name;
  const notes: Partial<Record<Step, ReactNode>> = { booked: shortDate(order.bookedOn, today) };
  const at = order.status === 'on_hold' || order.status === 'cancelled' ? order.previousStep : order.status;
  const reached = (s: Step) => order.status === 'delivered' || ['booked', 'with_karigar', 'ready'].indexOf(s) <= ['booked', 'with_karigar', 'ready'].indexOf(at ?? 'booked');
  if (sent && reached('with_karigar')) notes.with_karigar = [dayOf(sent.at, today), sentTo].filter(Boolean).join(' · ');
  const ready = last('ready');
  if (ready && reached('ready')) notes.ready = dayOf(ready.at, today);
  const delivered = last('delivered');
  if (delivered && order.status === 'delivered') notes.delivered = dayOf(delivered.at, today);
  return notes;
}

/** `noteCall` is the Note the call button, beside "Call … to collect". */
function NextNote({ order, today, atStep, noteCall }: { order: Order; today: string; atStep: Step | null; noteCall: ReactNode }) {
  const name = order.customer.name.split(' ')[0];
  if (order.status === 'cancelled') return <Note icon={Info}>Cancelled. Payments stay on record.</Note>;
  if (order.status === 'on_hold') {
    return (
      <Note icon={CirclePause} tone="warning">
        On hold at {atStep ? STATUS_LABEL[atStep] : 'Booked'}. Resume it when work can go on.
      </Note>
    );
  }
  if (isOverdue(order.status, order.deliveryDate, today)) {
    return (
      <Note icon={ClockAlert} tone="danger" action={order.status === 'ready' && noteCall}>
        Late: it was due on {shortDate(order.deliveryDate, today)}.
        {order.status === 'with_karigar' && order.karigar && ` ${order.karigar.name} has it.`}
        {order.status === 'ready' && ` Call ${name} on ${formatMobile(order.customer.mobile)} to collect.`}
      </Note>
    );
  }
  if (order.status === 'ready') {
    return (
      <Note icon={Phone} action={noteCall}>
        Call {name} on {formatMobile(order.customer.mobile)} to collect.
      </Note>
    );
  }
  if (order.status === 'booked' && !order.karigar) return <Note icon={Info}>Not with a karigar yet.</Note>;
  return null;
}

/** A karigar from the list, or a new name that the save adds to the list (D38). */
type KarigarPick = { karigarId: number | null; newKarigar: string };

/** Moving to With karigar asks which karigar when none is set (STA-2): one from the list, or a new name (D38). */
function PickKarigar({ open, onClose, busy, onPick }: { open: boolean; onClose: () => void; busy: boolean; onPick: (karigar: KarigarPick) => void }) {
  const karigars = useKarigars();
  const [picked, setPicked] = useState('');
  const list = karigars.data ?? [];
  const names = list.map((k) => k.name);
  const known = list.find((k) => k.name === picked);
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      {/* The list drops down over the dialog's edge rather than scrolling inside it. */}
      <DialogContent className="overflow-visible">
        <DialogTitle>Send to which karigar?</DialogTitle>
        <DialogDescription>The order moves to With karigar.</DialogDescription>
        <Field label="Karigar" hint={picked !== '' && !known ? 'New karigar: added to the list when you send.' : undefined} required>
          {({ id: _, ...c }) => (
            <ComboField
              {...c}
              label="Karigar"
              value={picked}
              names={names}
              onChange={setPicked}
              addLabel={(name) => `Add karigar “${name}”`}
              placeholder={names.length ? 'Pick or type a name…' : 'Type a name…'}
            />
          )}
        </Field>
        <DialogFooter>
          <Button
            variant="primary"
            busy={busy}
            disabled={picked === ''}
            onClick={() => picked !== '' && onPick(known ? { karigarId: known.id, newKarigar: '' } : { karigarId: null, newKarigar: picked })}
          >
            <Send aria-hidden strokeWidth={1.5} />
            Send
          </Button>
          <Button onClick={onClose}>Not yet</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
