import { CATEGORIES } from './metals';

/*
 * Names typed on the order form (ORD-2, KAR-1, D38): what an item is, and a karigar's name.
 * A typed name that matches one on the list, ignoring case and spaces, is that one; anything
 * else is a new name, tidied, which joins the list once the order is saved.
 */

const nameKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-IN');

/** Spaces trimmed and run together, the first letter a capital: " nose  pin" → "Nose pin". */
export function tidyName(typed: string): string {
  const name = typed.trim().replace(/\s+/g, ' ');
  return name.charAt(0).toLocaleUpperCase('en-IN') + name.slice(1);
}

/** The name on the list that this one matches, ignoring case and spaces; undefined when it is new. */
export function findName(typed: string, names: readonly string[]): string | undefined {
  const key = nameKey(typed);
  return key === '' ? undefined : names.find((n) => nameKey(n) === key);
}

/**
 * The "What" list on the order form: the usual items first, in the order of CATEGORIES, then
 * every other name used on an order, A to Z. Names that differ only in case are listed once.
 */
export function itemNames(used: readonly string[]): string[] {
  const list: string[] = [...CATEGORIES];
  const extra: string[] = [];
  for (const name of used) {
    if (nameKey(name) !== '' && !findName(name, list) && !findName(name, extra)) extra.push(name);
  }
  extra.sort((a, b) => a.localeCompare(b, 'en-IN', { sensitivity: 'base' }));
  return [...list, ...extra];
}
