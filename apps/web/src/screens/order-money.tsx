import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  formatINR,
  handOverSchema,
  negatePaise,
  paise,
  PAYMENT_METHODS,
  paymentSchema,
  subtractPaise,
  type Paise,
  type PaymentMethod,
} from '@jcoms/domain';
import { CircleX, HandCoins, IndianRupee, PackageCheck } from 'lucide-react';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { Section } from '@/components/jcoms/layout';
import { Money } from '@/components/jcoms/money';
import { MoneySummary } from '@/components/jcoms/money-summary';
import { MoneyInput } from '@/components/jcoms/number-inputs';
import { PaymentList } from '@/components/jcoms/payment-list';
import { Button } from '@/components/ui/button';
import { ChoiceChips } from '@/components/ui/choice-chips';
import { Confirm } from '@/components/ui/confirm';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toaster';
import { api, ApiError } from '@/lib/api';
import { issuesOf, type Issues } from '@/lib/issues';
import { orderKeys, orderMoney, type Order, type OrderPayment } from '@/lib/orders';
import { useSaveKey } from '@/lib/save-key';
import { cn } from '@/lib/cn';

/*
 * Money on the order page (PAY-1…7): what is due, the payments with Undo for the owner,
 * Add payment / Money back, and the hand-over form (STA-2) that takes the last payment and
 * marks Delivered in one save.
 */

const METHODS = PAYMENT_METHODS.map((m) => ({ value: m.id, label: m.label }));
const DIRECTIONS = [
  { value: 'in', label: 'Money in' },
  { value: 'back', label: 'Money back' },
] as const;

/** Refusals that mean the order on screen is out of date: reload it. */
const STALE = new Set(['order_moved', 'not_ready', 'order_cancelled', 'order_closed', 'already_undone', 'not_found']);

/** One save for this order: its own key, kept only while a lost connection is retried. */
export function useOrderSave<T>(orderNo: number) {
  const queryClient = useQueryClient();
  const saveKey = useSaveKey();
  return useMutation({
    mutationFn: ({ path, body }: { path: string; body?: object }) => api<T>('POST', `/orders/${orderNo}${path}`, body ?? {}, { saveKey: saveKey.key }),
    onSuccess: () => {
      saveKey.renew();
      void queryClient.invalidateQueries({ queryKey: orderKeys.one(orderNo) });
    },
    onError: (error) => {
      if (!(error instanceof ApiError) || error.status !== 0) saveKey.renew();
      if (error instanceof ApiError && STALE.has(error.code)) void queryClient.invalidateQueries({ queryKey: orderKeys.one(orderNo) });
    },
  });
}

/** A refusal that names a field goes under it; any other goes above the buttons. */
export const issuesFromRefusal = (error: unknown): Issues => {
  const path = error instanceof ApiError && Array.isArray(error.details.path) ? error.details.path.join('.') : '';
  return { [path || 'root']: error instanceof Error ? error.message : 'Something went wrong. Try again.' };
};

/** "Paid so far ₹30,000", or with URD "So far URD ₹20,000 and paid ₹10,000", as in the summary above it. */
const soFar = (paid: Paise, urd: Paise) =>
  urd !== 0 ? `So far URD ${formatINR(urd)} and paid ${formatINR(subtractPaise(paid, urd))}.` : `Paid so far ${formatINR(paid)}.`;

export function MoneySection({ order, today, isOwner, offline }: { order: Order; today: string; isOwner: boolean; offline: boolean }) {
  const { total, paid, urd, settled } = orderMoney(order);
  const [adding, setAdding] = useState(false);
  const [undoing, setUndoing] = useState<OrderPayment | null>(null);
  const undo = useOrderSave<unknown>(order.orderNo);
  const cancelled = order.status === 'cancelled';
  const label = cancelled ? 'Cancelled order' : order.finalAmount !== null ? 'Final amount' : 'Estimate';
  // On a cancelled order money only goes back, and only if some was paid (PAY-6).
  const canAdd = !cancelled || paid > 0;
  const undoAmount = undoing ? formatINR(undoing.amount < 0 ? negatePaise(undoing.amount) : undoing.amount) : '';

  return (
    <Section title="Money">
      <MoneySummary total={total} paid={paid} urd={urd} totalLabel={label} cancelled={cancelled} settled={settled} />
      <PaymentList payments={order.payments} today={today} onUndo={isOwner && !offline ? setUndoing : undefined} />
      {canAdd && (
        <p className="mt-3">
          <Button disabled={offline} onClick={() => setAdding(true)}>
            {cancelled ? <HandCoins aria-hidden strokeWidth={1.5} /> : <IndianRupee aria-hidden strokeWidth={1.5} />}
            {cancelled ? 'Money back' : 'Add payment'}
          </Button>
        </p>
      )}
      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent>{adding && <PaymentForm order={order} onDone={() => setAdding(false)} />}</DialogContent>
      </Dialog>
      <Confirm
        open={undoing !== null}
        onOpenChange={(open) => !open && setUndoing(null)}
        title={undoing && undoing.amount < 0 ? `Undo the Money back of ${undoAmount}?` : `Undo the payment of ${undoAmount}?`}
        description="It stays on the order, struck through, and no longer counts. If the amount was wrong, add the right one after."
        confirmLabel="Yes, undo it"
        keepLabel="Keep it"
        danger
        onConfirm={() => {
          const payment = undoing!;
          setUndoing(null);
          undo.mutate(
            { path: `/payments/${payment.id}/undo` },
            { onSuccess: () => toast(`${payment.amount < 0 ? 'Money back' : 'Payment'} of ${undoAmount} undone.`), onError: (error) => toast(error.message) },
          );
        }}
      />
    </Section>
  );
}

/** Add payment, or Money back (PAY-1, PAY-6). Lives inside the dialog, so it starts empty each time. */
function PaymentForm({ order, onDone }: { order: Order; onDone: () => void }) {
  const { total, paid, urd, due, settled } = orderMoney(order);
  const cancelled = order.status === 'cancelled';
  // Only a settled amount can leave money to give back; paying beyond an estimate is not a refund.
  const refund = settled && due < 0 ? negatePaise(due) : paise(0);
  const [direction, setDirection] = useState<'in' | 'back'>(cancelled || refund > 0 ? 'back' : 'in');
  const [amount, setAmount] = useState<Paise | null>(null);
  const [method, setMethod] = useState<PaymentMethod | undefined>();
  const [reference, setReference] = useState('');
  const [issues, setIssues] = useState<Issues>({});
  const save = useOrderSave<{ payment: { id: number } }>(order.orderNo);
  const methodId = useId();
  const back = direction === 'back';

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const checked = paymentSchema.safeParse({ direction, amount: amount ?? 0, method: method ?? null, reference });
    if (!checked.success) return setIssues(issuesOf(checked.error));
    setIssues({});
    save.mutate(
      { path: '/payments', body: checked.data },
      {
        onSuccess: () => {
          toast(`${back ? 'Money back' : 'Payment'} of ${formatINR(paise(checked.data.amount))} saved.`);
          onDone();
        },
        onError: (error) => setIssues(issuesFromRefusal(error)),
      },
    );
  };

  const hint = back
    ? refund > 0
      ? `Refund due ${formatINR(refund)}. ${soFar(paid, urd)}`
      : soFar(paid, urd)
    : !settled && total === 0
      ? `No estimate: the amount is set at hand-over. ${soFar(paid, urd)}`
      : due > 0
        ? `Due ${formatINR(due)}.`
        : 'Nothing is due on this order.';

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <DialogTitle>{cancelled ? 'Money back' : 'Add payment'}</DialogTitle>
      <DialogDescription>
        For {order.customer.name}.
      </DialogDescription>
      {!cancelled && paid > 0 && <ChoiceChips aria-label="Money in or back" choices={DIRECTIONS} value={direction} onValueChange={setDirection} />}
      <MoneyInput label={back ? 'Amount given back' : 'Amount'} value={amount} onValueChange={setAmount} hint={hint} error={issues.amount} required />
      <MethodChips id={methodId} label={back ? 'Given back by' : 'Paid by'} value={method} onChange={setMethod} error={issues.method} />
      <Field label="Reference (optional)" error={issues.reference}>
        {(c) => <Input {...c} value={reference} onChange={(e) => setReference(e.target.value)} autoComplete="off" placeholder="UPI ref, card slip…" />}
      </Field>
      {issues.root && <p className="text-danger">{issues.root}</p>}
      <DialogFooter>
        <Button type="submit" variant="primary" busy={save.isPending}>
          Save payment
        </Button>
        <Button onClick={onDone}>Back without saving</Button>
      </DialogFooter>
    </form>
  );
}

function MethodChips({ id, label, value, onChange, error }: { id: string; label: string; value: PaymentMethod | undefined; onChange: (m: PaymentMethod) => void; error?: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span id={id} className="text-label text-ink-2">
        {label}
      </span>
      <ChoiceChips aria-labelledby={id} choices={METHODS} value={value} onValueChange={onChange} />
      {error && (
        <p className="flex items-center gap-1 text-small text-danger">
          <CircleX aria-hidden className="size-4 shrink-0" strokeWidth={1.5} />
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Hand over to customer (STA-2, PAY-3), under the step bar: the final amount if the price changed,
 * the money taken now and how, then Mark Delivered. One save; nothing is taken twice.
 */
export function HandOverForm({ order, offline, onClose }: { order: Order; offline: boolean; onClose: () => void }) {
  const { paid } = orderMoney(order);
  const [finalAmount, setFinalAmount] = useState<Paise | null>(null);
  // Until it is typed in, Taking now follows what is due.
  const [typed, setTyped] = useState<{ value: Paise | null } | null>(null);
  const [method, setMethod] = useState<PaymentMethod | undefined>();
  const [reference, setReference] = useState('');
  const [issues, setIssues] = useState<Issues>({});
  const save = useOrderSave<{ status: string }>(order.orderNo);
  const methodId = useId();

  const owing = subtractPaise(finalAmount ?? order.estimate, paid);
  const shownTaking = typed ? typed.value : owing > 0 ? owing : null;
  const takingNow = shownTaking ?? paise(0);
  const after = subtractPaise(owing, takingNow);
  const first = order.customer.name.split(' ')[0];

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const checked = handOverSchema.safeParse({ from: order.status, finalAmount, takingNow, method: takingNow > 0 ? (method ?? null) : null, reference: takingNow > 0 ? reference : '' });
    if (!checked.success) return setIssues(issuesOf(checked.error));
    setIssues({});
    save.mutate(
      { path: '/hand-over', body: checked.data },
      {
        onSuccess: () => {
          toast(`Handed over to ${first}.`);
          onClose();
        },
        onError: (error) => {
          if (error instanceof ApiError && STALE.has(error.code)) {
            toast(error.message);
            onClose();
          } else setIssues(issuesFromRefusal(error));
        },
      },
    );
  };

  let sum: ReactNode;
  if (after > 0) {
    sum = (
      <>
        <Money value={after} className="font-semibold" /> will still be due. They can pay it later.
      </>
    );
  } else if (after < 0) {
    sum = (
      <>
        Refund due: <Money value={negatePaise(after)} className="font-semibold" />. Give it back, then add it under Money as Money back.
      </>
    );
  } else {
    sum = (
      <>
        After this the order is <b>fully paid</b>.
      </>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate aria-label="Hand over" className="grid gap-4 border-t border-rule pt-4">
      <h3 className="text-heading">Hand over to {order.customer.name}</h3>
      <div className="grid gap-4 tablet:grid-cols-2">
        <MoneyInput
          label="Final amount"
          value={finalAmount}
          onValueChange={setFinalAmount}
          placeholder={order.estimate > 0 ? 'Same as estimate' : undefined}
          hint={order.estimate > 0 ? `Estimate ${formatINR(order.estimate)}. Change it only if the price changed.` : 'No estimate was given. Enter the price.'}
          error={issues.finalAmount}
        />
        <MoneyInput label="Taking now" value={shownTaking} onValueChange={(value) => setTyped({ value })} placeholder="0" error={issues.takingNow} />
        {takingNow > 0 && (
          <>
            <div className="tablet:col-span-2">
              <MethodChips id={methodId} label="How" value={method} onChange={setMethod} error={issues.method} />
            </div>
            <Field label="Reference (optional)" className="tablet:col-span-2" error={issues.reference}>
              {(c) => <Input {...c} value={reference} onChange={(e) => setReference(e.target.value)} autoComplete="off" placeholder="UPI ref, card slip…" />}
            </Field>
          </>
        )}
      </div>
      <p role="status" className={cn(after > 0 && 'text-warning', after < 0 && 'text-danger')}>
        {sum}
      </p>
      {issues.root && <p className="text-danger">{issues.root}</p>}
      {offline && <p className="text-danger">Can't reach the shop PC. Saving is paused until it's back. Nothing you've typed is lost.</p>}
      <div className="flex flex-wrap items-center gap-2.5">
        <Button type="submit" variant="primary" size="big" busy={save.isPending} disabled={offline}>
          <PackageCheck aria-hidden strokeWidth={1.5} />
          Mark Delivered
        </Button>
        <Button onClick={onClose}>Not now</Button>
      </div>
    </form>
  );
}
