import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  businessDate,
  formatMobile,
  isOverdue,
  METALS,
  paise,
  paymentMethodLabel,
  STATUS_LABEL,
  subtractPaise,
  sumPaise,
  type OrderStatus,
  type Step,
  type StepInput,
} from '@jcoms/domain';
import { ChevronLeft, CircleCheck, CirclePause, CirclePlay, CircleX, ClockAlert, HandCoins, Info, Phone, RotateCcw, Send, Undo2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { EmptyState, Note, PageHeader, Section } from '@/components/jcoms/layout';
import { Money, Weight } from '@/components/jcoms/money';
import { MoneySummary } from '@/components/jcoms/money-summary';
import { PhotoThumb } from '@/components/jcoms/photo-picker';
import { LateFlag, StepBar, StepChip } from '@/components/jcoms/steps';
import { Button } from '@/components/ui/button';
import { Confirm } from '@/components/ui/confirm';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { toast } from '@/components/ui/toaster';
import { api, ApiError } from '@/lib/api';
import { dateTime, shortDate } from '@/lib/format';
import { describeHistory } from '@/lib/history';
import { orderKeys, useKarigars, useOrder, type Order } from '@/lib/orders';
import { useSaveKey } from '@/lib/save-key';
import type { Staff } from '@/lib/session';
import { cn } from '@/lib/cn';

const metalLabel = (id: string) => METALS.find((m) => m.id === id)?.label ?? id;

/** The order page (STA-1…6): the step bar and its buttons, items, money, details and history. */
export function OrderScreen({ orderNo, me, offline }: { orderNo: number; me: Staff; offline: boolean }) {
  const query = useOrder(orderNo);
  const karigars = useKarigars();

  if (query.isPending) return null;
  if (query.isError) {
    return (
      <>
        <BackToOrders />
        <PageHeader title={`Order ${orderNo}`} />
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
              <span className="text-small font-semibold text-brand">Urgent</span>
            )}
          </>
        }
        sub={
          <>
            Order <b className="text-ink tabular-nums">{order.orderNo}</b> · {items} ·{' '}
            <a href={`#customers/${order.customer.id}`} className="text-ink underline underline-offset-2 hover:text-brand">
              Customer page
            </a>
          </>
        }
      />
      <div className="grid items-start gap-7 pc:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid gap-7">
          <StepSection order={order} today={today} isOwner={isOwner} offline={offline} karigarName={karigarName} />
          <Section title="Items">
            <ul>
              {order.items.map((item) => (
                <li key={item.id} className="flex items-start gap-3 border-b border-rule py-2.5 last:border-b-0">
                  {item.photoId !== null && <PhotoThumb id={item.photoId} label={`${item.category}, order ${order.orderNo}`} />}
                  <span>
                    <b>{item.category}</b> · {metalLabel(item.metal)}
                    {item.weightMg !== null && (
                      <>
                        {' · '}
                        <Weight value={item.weightMg} />
                      </>
                    )}
                    {item.size && ` · size ${item.size}`}
                    {item.notes && <span className="block text-small text-ink-2">{item.notes}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </Section>
          <Section title="History" hint="Newest first">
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
        <div className="grid gap-7 max-pc:row-start-1">
          <MoneySection order={order} today={today} />
          <Section
            title="Details"
            action={
              (!closed || isOwner) && (
                <a href={`#orders/${order.orderNo}/edit`} className="text-ink underline underline-offset-2 hover:text-brand">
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
              <Detail label="Entered">
                {shortDate(order.bookedOn, today)} by {order.createdBy}
              </Detail>
              {order.notes && <Detail label="Notes">{order.notes}</Detail>}
            </dl>
          </Section>
        </div>
      </div>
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

/** What the customer owes: the final amount once set, else the estimate; a cancelled order owes nothing. */
function amounts(order: Order) {
  const paid = sumPaise(order.payments.map((p) => p.amount));
  const total = order.status === 'cancelled' ? paise(0) : (order.finalAmount ?? order.estimate);
  return { paid, total, due: subtractPaise(total, paid) };
}

function MoneySection({ order, today }: { order: Order; today: string }) {
  const { paid, total } = amounts(order);
  const label = order.status === 'cancelled' ? 'Cancelled order' : order.finalAmount !== null ? 'Final amount' : 'Estimate';
  return (
    <Section title="Money">
      <MoneySummary total={total} paid={paid} totalLabel={label} />
      {order.payments.length > 0 && (
        <ul className="mt-4">
          {order.payments.map((p) => (
            <li key={p.id} className={cn('flex justify-between gap-4 border-b border-rule py-2 last:border-b-0', p.undone && 'text-ink-2 line-through')}>
              <span>
                {p.reverses ? 'Undo' : p.amount < 0 ? 'Money back' : 'Payment'}, {paymentMethodLabel(p.method)}
                {p.reference && ` · ${p.reference}`}
                <span className="block text-small text-ink-2 no-underline">
                  {dateTime(p.at, today)} · {p.by}
                  {p.undone && ' · undone'}
                </span>
              </span>
              <Money value={p.amount} />
            </li>
          ))}
        </ul>
      )}
    </Section>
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
}: {
  order: Order;
  today: string;
  isOwner: boolean;
  offline: boolean;
  karigarName: (id: number) => string | undefined;
}) {
  const queryClient = useQueryClient();
  const saveKey = useSaveKey();
  const [asking, setAsking] = useState<'karigar' | 'hand_over' | 'cancel' | null>(null);
  const { status } = order;

  const tap = useMutation({
    mutationFn: ({ action, karigarId = null }: { action: Action; karigarId?: number | null }) =>
      api<{ status: OrderStatus }>('POST', `/orders/${order.orderNo}/step`, { action, from: status, karigarId }, { saveKey: saveKey.key }),
    onSuccess: ({ status: now }) => {
      saveKey.renew();
      setAsking(null);
      toast(`Order ${order.orderNo}: ${STATUS_LABEL[now]}.`);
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
  const run = (action: Action, karigarId?: number | null) => tap.mutate({ action, karigarId });

  const atStep: Step | null = status === 'on_hold' || status === 'cancelled' ? order.previousStep : status;
  const canBack = (status === 'with_karigar' || status === 'ready' || (status === 'delivered' && isOwner)) && !offline;
  const due = amounts(order).due;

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
        <HandCoins aria-hidden strokeWidth={1.5} />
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
    <section aria-label="Step" className="grid gap-4 border-t-2 border-ink pt-3">
      <StepBar state={{ status, previousStep: order.previousStep }} notes={stepNotes(order, today, karigarName)} />
      <NextNote order={order} today={today} atStep={atStep} />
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

      <PickKarigar open={asking === 'karigar'} onClose={() => setAsking(null)} busy={busy} onPick={(id) => run('advance', id)} />
      <Confirm
        open={asking === 'hand_over'}
        onOpenChange={(open) => !open && setAsking(null)}
        title={`Hand over to ${order.customer.name}?`}
        description={
          due > 0 ? (
            <>
              Due: <Money value={due} />. Take it before handing over.
            </>
          ) : due < 0 ? (
            <>
              Refund due: <Money value={subtractPaise(paise(0), due)} />. Give it back when you hand over.
            </>
          ) : (
            'Fully paid.'
          )
        }
        confirmLabel="Mark Delivered"
        keepLabel="Not yet"
        onConfirm={() => run('advance')}
      />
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

function NextNote({ order, today, atStep }: { order: Order; today: string; atStep: Step | null }) {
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
      <Note icon={ClockAlert} tone="danger">
        Late: it was due on {shortDate(order.deliveryDate, today)}.
        {order.status === 'with_karigar' && order.karigar && ` ${order.karigar.name} has it.`}
        {order.status === 'ready' && ` Call ${name} on ${formatMobile(order.customer.mobile)} to collect.`}
      </Note>
    );
  }
  if (order.status === 'ready') {
    return (
      <Note icon={Phone}>
        Call {name} on {formatMobile(order.customer.mobile)} to collect.
      </Note>
    );
  }
  if (order.status === 'booked' && !order.karigar) return <Note icon={Info}>Not with a karigar yet.</Note>;
  return null;
}

/** Moving to With karigar asks which karigar when none is set (STA-2). */
function PickKarigar({ open, onClose, busy, onPick }: { open: boolean; onClose: () => void; busy: boolean; onPick: (id: number) => void }) {
  const karigars = useKarigars();
  const [picked, setPicked] = useState<number | null>(null);
  const list = karigars.data ?? [];
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogTitle>Send to which karigar?</DialogTitle>
        {list.length === 0 ? (
          <DialogDescription>There are no karigars on the list yet. The owner adds them under Karigars.</DialogDescription>
        ) : (
          <>
            <DialogDescription>The order moves to With karigar.</DialogDescription>
            <Field label="Karigar" required>
              {(c) => (
                <Select {...c} value={picked ?? ''} onChange={(e) => setPicked(e.target.value ? Number(e.target.value) : null)}>
                  <option value="" disabled>
                    Pick…
                  </option>
                  {list.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </>
        )}
        <DialogFooter>
          {list.length > 0 && (
            <Button variant="primary" busy={busy} disabled={picked === null} onClick={() => picked !== null && onPick(picked)}>
              <Send aria-hidden strokeWidth={1.5} />
              Send
            </Button>
          )}
          <Button onClick={onClose}>Not yet</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
