import { isOrderFilter, type OrderFilter } from '@jcoms/domain';

/** The screens in the menu (components/shell/app-shell.tsx). */
export type ScreenId = 'today' | 'orders' | 'customers' | 'karigars' | 'settings';
const SCREEN_IDS: readonly string[] = ['today', 'orders', 'customers', 'karigars', 'settings'] satisfies ScreenId[];

export type Route =
  | { screen: Exclude<ScreenId, 'orders'> }
  /** `#orders?show=late`: the Orders screen with one filter (LIST-1). */
  | { screen: 'orders'; show: OrderFilter }
  /** `for`: New order for a known customer, from their page. */
  | { screen: 'new'; for?: { customerId: number; mobile: string } }
  | { screen: 'order'; orderNo: number }
  | { screen: 'edit'; orderNo: number }
  | { screen: 'customer'; customerId: number }
  | { screen: 'karigar'; karigarId: number };

const whole = /^\d+$/;

/** "#orders/1001/edit" → the screen to show. Anything unknown goes to Today. */
export function routeOf(hash: string): Route {
  const [path = '', query = ''] = hash.replace(/^#\/?/, '').split('?');
  const [first = '', second, third] = path.split('/');
  if (first === 'new') {
    const params = new URLSearchParams(query);
    const customer = params.get('customer') ?? '';
    const mobile = params.get('mobile') ?? '';
    return whole.test(customer) && /^\d{10}$/.test(mobile) ? { screen: 'new', for: { customerId: Number(customer), mobile } } : { screen: 'new' };
  }
  if (first === 'orders' && second && whole.test(second)) {
    return third === 'edit' ? { screen: 'edit', orderNo: Number(second) } : { screen: 'order', orderNo: Number(second) };
  }
  if (first === 'orders') {
    const show = new URLSearchParams(query).get('show');
    return { screen: 'orders', show: isOrderFilter(show) ? show : 'open' };
  }
  if (first === 'customers' && second && whole.test(second)) return { screen: 'customer', customerId: Number(second) };
  if (first === 'karigars' && second && whole.test(second)) return { screen: 'karigar', karigarId: Number(second) };
  return SCREEN_IDS.includes(first) ? { screen: first as Exclude<ScreenId, 'orders'> } : { screen: 'today' };
}

/** The address of the Orders screen showing one filter. */
export const ordersShowing = (show: OrderFilter) => (show === 'open' ? '#orders' : `#orders?show=${show}`);

/** The address of New order for a known customer. */
export const newOrderFor = (customer: { id: number; mobile: string }) => `#new?customer=${customer.id}&mobile=${customer.mobile}`;
