import { addDays, businessDate } from '@jcoms/domain';
import { shortDate } from './format';
import type { HistoryLine, OrderNote } from './orders';

/*
 * Notes on an order (STA-7, D44): what the customer said when called, and the day they said
 * they'd come. They are history lines; the newest one shows on the order and in the lists.
 */

/** The day they said they'd come, in words; `passed` once it has gone by and the order is still open. */
export function comingWords(comingOn: string, today: string): { words: string; passed: boolean } {
  if (comingOn < today) return { words: `Was coming ${shortDate(comingOn, today)}`, passed: true };
  if (comingOn === today) return { words: 'Coming today', passed: false };
  if (comingOn === addDays(today, 1)) return { words: 'Coming tomorrow', passed: false };
  return { words: `Coming ${shortDate(comingOn, today)}`, passed: false };
}

/** When a note was written, short: "Today", "Yesterday", "Mon 14 Dec". */
export function noteDay(at: string, today: string): string {
  const day = businessDate(new Date(at));
  if (day === today) return 'Today';
  if (day === addDays(today, -1)) return 'Yesterday';
  return shortDate(day, today);
}

/** The newest note in an order's history (newest first), with who wrote it. */
export function lastNoteOf(history: HistoryLine[]): (OrderNote & { by: string }) | null {
  const line = history.find((h) => h.kind === 'note');
  if (!line) return null;
  const { text, comingOn } = line.details;
  return { text: typeof text === 'string' ? text : '', comingOn: typeof comingOn === 'string' ? comingOn : null, at: line.at, by: line.by };
}
