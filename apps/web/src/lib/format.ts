import { businessDate, SHOP_TIME_ZONE } from '@jcoms/domain';

/*
 * Dates and times the way the shop reads them (docs/DESIGN_SYSTEM.md §11):
 * "Thu 11 Dec", with the year only when it isn't this year; times as "10:05".
 */

const DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const DAY_YEAR = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const TIME = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: SHOP_TIME_ZONE });

/** "2026-12-11" → "Fri 11 Dec" (this year) or "Mon 4 Jan 2027". */
export function shortDate(isoDate: string, today: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  return (isoDate.slice(0, 4) === today.slice(0, 4) ? DAY : DAY_YEAR).format(date).replace(',', '');
}

/** A moment's time of day, in the shop's time: "10:05". */
export function timeOf(isoMoment: string): string {
  return TIME.format(new Date(isoMoment));
}

/** A moment, in the shop's time: "Fri 11 Dec, 17:42". */
export function dateTime(isoMoment: string, today: string): string {
  const at = new Date(isoMoment);
  return `${shortDate(businessDate(at), today)}, ${TIME.format(at)}`;
}

/** "2026-12-11" → "Friday 11 December", the heading on Today. */
export function dayInWords(isoDate: string): string {
  return new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
    .format(new Date(`${isoDate}T00:00:00Z`))
    .replace(',', '');
}
