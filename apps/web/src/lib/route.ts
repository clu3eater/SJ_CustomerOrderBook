/** The screens in the menu (components/shell/app-shell.tsx). */
export type ScreenId = 'today' | 'orders' | 'customers' | 'karigars' | 'settings';
const SCREEN_IDS: readonly string[] = ['today', 'orders', 'customers', 'karigars', 'settings'] satisfies ScreenId[];

export type Route =
  | { screen: ScreenId }
  /** `for`: New order for a known customer, from their page. */
  | { screen: 'new'; for?: { customerId: number; mobile: string } }
  | { screen: 'order'; orderNo: number }
  | { screen: 'edit'; orderNo: number }
  | { screen: 'customer'; customerId: number };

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
  if (first === 'customers' && second && whole.test(second)) return { screen: 'customer', customerId: Number(second) };
  return { screen: SCREEN_IDS.includes(first) ? (first as ScreenId) : 'today' };
}

/** The address of New order for a known customer. */
export const newOrderFor = (customer: { id: number; mobile: string }) => `#new?customer=${customer.id}&mobile=${customer.mobile}`;
