import { addDays, orderNoteSchema } from '@jcoms/domain';
import { useId, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { ChoiceChips } from '@/components/ui/choice-chips';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toaster';
import { issuesOf, type Issues } from '@/lib/issues';
import type { Order } from '@/lib/orders';
import { issuesFromRefusal, useOrderSave } from './order-money';

/*
 * Note the call (STA-7, D44): after calling the customer, what they said and the day they said
 * they'd come. Either is enough. A note is never changed; a newer one takes over on screen.
 */

const QUICK = [
  { value: '0', label: 'Today' },
  { value: '1', label: 'Tomorrow' },
  { value: '2', label: 'In 2 days' },
  { value: '7', label: 'In a week' },
] as const;

export function NoteDialog({ order, today, open, onClose }: { order: Order; today: string; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>{open && <NoteForm order={order} today={today} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

/** Lives inside the dialog, so it starts empty each time. */
function NoteForm({ order, today, onDone }: { order: Order; today: string; onDone: () => void }) {
  const [text, setText] = useState('');
  const [comingOn, setComingOn] = useState('');
  const [issues, setIssues] = useState<Issues>({});
  const save = useOrderSave<unknown>(order.orderNo);
  const quickId = useId();
  const ready = order.status === 'ready';
  const picked = QUICK.find((q) => addDays(today, Number(q.value)) === comingOn)?.value;

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const checked = orderNoteSchema.safeParse({ text, comingOn: comingOn || null });
    if (!checked.success) return setIssues(issuesOf(checked.error));
    setIssues({});
    save.mutate(
      { path: '/notes', body: checked.data },
      {
        onSuccess: () => {
          toast('Note saved.');
          onDone();
        },
        onError: (error) => setIssues(issuesFromRefusal(error)),
      },
    );
  };

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <DialogTitle>{ready ? 'Note the call' : 'Add a note'}</DialogTitle>
      <DialogDescription>
        For {order.customer.name}. The newest note shows on the order{ready ? ' and on Today' : ''}.
      </DialogDescription>
      <Field label="What they said" error={issues.text}>
        {(c) => (
          <Input {...c} value={text} onChange={(e) => setText(e.target.value)} maxLength={200} autoComplete="off" placeholder="No answer, will come after Diwali…" />
        )}
      </Field>
      <div className="grid gap-2">
        <Field label="Coming on (optional)" error={issues.comingOn}>
          {(c) => <Input {...c} type="date" min={today} value={comingOn} onChange={(e) => setComingOn(e.target.value)} />}
        </Field>
        <span id={quickId} className="sr-only">
          Quick pick
        </span>
        <ChoiceChips aria-labelledby={quickId} choices={QUICK} value={picked} onValueChange={(days) => setComingOn(addDays(today, Number(days)))} />
      </div>
      {issues.root && <p className="text-danger">{issues.root}</p>}
      <DialogFooter>
        <Button type="submit" variant="primary" busy={save.isPending}>
          Save note
        </Button>
        <Button onClick={onDone}>Back without saving</Button>
      </DialogFooter>
    </form>
  );
}
