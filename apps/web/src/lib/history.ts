import { formatINR, paise, paymentMethodLabel, STATUS_LABEL, URD_METHOD, type OrderStatus, type PaymentMethod } from '@jcoms/domain';
import { shortDate } from './format';
import type { HistoryLine } from './orders';

/**
 * One line of an order's history in shop words (HistoryList, AUD-1): "Sent to Ramesh",
 * "Delivery date Sun 20 Dec → Thu 24 Dec". Who and when are shown beside it.
 */
export function describeHistory(line: HistoryLine, { today, karigarName }: { today: string; karigarName: (id: number) => string | undefined }): string {
  const d = line.details;
  const step = (s: OrderStatus | null) => (s ? STATUS_LABEL[s] : '');
  const money = (amount: unknown) => formatINR(paise(Math.abs(Number(amount))));

  switch (line.kind) {
    case 'created': {
      const items = Number(d.items ?? 1);
      if (d.paperBook) {
        // An old order, entered before go-live (MIG-1) at the step it had reached.
        const at = line.to && line.to !== 'booked' ? `, at ${step(line.to)}` : '';
        return `Entered as an old order${at}`;
      }
      return items > 1 ? `Order entered, ${items} items` : 'Order entered';
    }
    case 'step':
      switch (d.action) {
        case 'advance': {
          if (line.to === 'delivered') return d.finalAmount !== undefined ? `Handed over, final amount ${money(d.finalAmount)}` : 'Handed over';
          if (line.to !== 'with_karigar') return `Marked ${step(line.to)}`;
          const name = typeof d.karigarId === 'number' ? karigarName(d.karigarId) : undefined;
          return name ? `Sent to ${name}` : 'Sent to the karigar';
        }
        case 'back':
          return `Moved back to ${step(line.to)}`;
        case 'hold':
          return 'Put on hold';
        case 'resume':
          return `Taken off hold, at ${step(line.to)}`;
        case 'cancel':
          return 'Cancelled';
        case 'reopen':
          return `Reopened, at ${step(line.to)}`;
        default:
          return `${step(line.from)} → ${step(line.to)}`;
      }
    case 'payment': {
      const before = d.beforeGoLive ? ', paid before go-live' : '';
      // Old metal taken in (PAY-8): "URD ₹20,000", whether with the advance or later.
      if (d.method === URD_METHOD && Number(d.amount) > 0) return `URD ${money(d.amount)}${before}`;
      const how = typeof d.method === 'string' ? paymentMethodLabel(d.method as PaymentMethod) : '';
      const what = d.advance ? 'Advance' : Number(d.amount) < 0 ? 'Money back' : 'Payment';
      return `${what} ${money(d.amount)}${how ? `, ${how}` : ''}${before}`;
    }
    case 'payment_undone':
      return `${Number(d.amount) < 0 ? 'Money back' : 'Payment'} of ${money(d.amount)} undone`;
    case 'note': {
      // What the customer said when called (STA-7): "Note: No answer", "Note: Will bring the chain · coming Mon 14 Dec".
      const coming = typeof d.comingOn === 'string' ? `coming ${shortDate(d.comingOn, today)}` : '';
      return `Note: ${[typeof d.text === 'string' ? d.text : '', coming].filter(Boolean).join(' · ')}`;
    }
    case 'edited': {
      const changes = (d.changes ?? {}) as Record<string, { from: unknown; to: unknown }>;
      const parts: string[] = [];
      // A fixed order, whatever order the database kept the keys in.
      if (changes.deliveryDate) {
        parts.push(`Delivery date ${shortDate(String(changes.deliveryDate.from), today)} → ${shortDate(String(changes.deliveryDate.to), today)}`);
      }
      if (changes.urgent) parts.push(changes.urgent.to ? 'Marked urgent' : 'No longer urgent');
      if (changes.karigarId) {
        const to = changes.karigarId.to;
        parts.push(typeof to === 'number' ? `Karigar: ${karigarName(to) ?? 'another karigar'}` : 'Karigar taken off');
      }
      if (changes.salesperson) parts.push(`Salesperson: ${String(changes.salesperson.to)}`);
      if (changes.estimate) parts.push(`Estimate ${money(changes.estimate.from)} → ${money(changes.estimate.to)}`);
      if (changes.finalAmount) {
        const { from, to } = changes.finalAmount;
        parts.push(to === null ? 'Final amount taken off' : from === null ? `Final amount set to ${money(to)}` : `Final amount ${money(from)} → ${money(to)}`);
      }
      if (changes.items) parts.push('Items changed');
      if (changes.notes) parts.push('Notes changed');
      return parts.join('; ') || 'Details changed';
    }
  }
}
