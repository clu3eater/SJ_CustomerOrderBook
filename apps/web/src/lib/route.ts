/** The screens in the menu (components/shell/app-shell.tsx). */
export type ScreenId = 'today' | 'orders' | 'customers' | 'karigars' | 'settings';
const SCREEN_IDS: readonly string[] = ['today', 'orders', 'customers', 'karigars', 'settings'] satisfies ScreenId[];

export type Route =
  | { screen: ScreenId }
  | { screen: 'new' }
  | { screen: 'order'; orderNo: number }
  | { screen: 'edit'; orderNo: number };

/** "#orders/1001/edit" → the screen to show. Anything unknown goes to Today. */
export function routeOf(hash: string): Route {
  const [first = '', second, third] = hash.replace(/^#\/?/, '').split('/');
  if (first === 'new') return { screen: 'new' };
  if (first === 'orders' && second && /^\d+$/.test(second)) {
    return third === 'edit' ? { screen: 'edit', orderNo: Number(second) } : { screen: 'order', orderNo: Number(second) };
  }
  return { screen: SCREEN_IDS.includes(first) ? (first as ScreenId) : 'today' };
}
