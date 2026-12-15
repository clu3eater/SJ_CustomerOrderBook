import { useQuery } from '@tanstack/react-query';
import {
  itemNames,
  paise,
  subtractPaise,
  sumPaise,
  URD_METHOD,
  type MetalId,
  type Mg,
  type OpenStep,
  type OrderFilter,
  type OrderStatus,
  type Paise,
  type PaymentMethod,
  type RateUnit,
} from '@jcoms/domain';
import { api } from '@/lib/api';

/** What the server sends for orders, customers and karigars (apps/server/src/orders/routes.ts). */

export interface Karigar {
  id: number;
  name: string;
  phone: string;
}

export interface CustomerMatch {
  id: number;
  name: string;
  notes: string;
  openOrders: number;
  owes: Paise;
}

/** A customer with their orders summed up (the Customers list and the customer page). */
export interface CustomerSummary extends CustomerMatch {
  mobile: string;
  orders: number;
}

export interface OrderListRow {
  orderNo: number;
  status: OrderStatus;
  deliveryDate: string;
  urgent: boolean;
  customer: string;
  mobile: string;
  items: string;
  /** Who it is with or for; null until one is picked. */
  karigar: string | null;
  due: Paise;
  /** The newest note (STA-7), or null when there is none. */
  lastNote: OrderNote | null;
}

/** A note on an order (STA-7, D44): what the customer said when called, the day they'll come, and when it was written. */
export interface OrderNote {
  text: string;
  comingOn: string | null;
  at: string;
}

export interface OrderItem {
  id: number;
  position: number;
  /** What it is: one of the usual items or a name typed on an order (ORD-2, D38). */
  category: string;
  metal: MetalId;
  /** The metal type's name now (the owner may have renamed it since). */
  metalName: string;
  weightMg: Mg | null;
  size: string;
  notes: string;
  photoId: number | null;
  /** The rate it was booked at, for one `rateUnit` (RATE-3); null when not given. */
  rate: Paise | null;
  rateUnit: RateUnit | null;
}

export interface OrderPayment {
  id: number;
  amount: Paise;
  method: PaymentMethod;
  reference: string;
  receivedOn: string;
  reverses: number | null;
  undone: boolean;
  /** Entered from the paper book: paid before the order book was used (MIG-1). */
  beforeGoLive: boolean;
  at: string;
  by: string;
}

export interface HistoryLine {
  id: string;
  kind: 'created' | 'step' | 'edited' | 'payment' | 'payment_undone' | 'note';
  from: OrderStatus | null;
  to: OrderStatus | null;
  details: Record<string, unknown>;
  at: string;
  by: string;
}

export interface Order {
  id: number;
  orderNo: number;
  status: OrderStatus;
  previousStep: OpenStep | null;
  bookedOn: string;
  deliveryDate: string;
  urgent: boolean;
  notes: string;
  estimate: Paise;
  finalAmount: Paise | null;
  createdAt: string;
  createdBy: string;
  /** Who sold it (ORD-8): picked on New order, whoever entered it unless changed. */
  salesperson: { id: number; name: string };
  customer: { id: number; name: string; mobile: string };
  karigar: Karigar | null;
  items: OrderItem[];
  payments: OrderPayment[];
  history: HistoryLine[];
}

/**
 * What the customer owes on an order (PAY-2, PAY-6): the final amount once set, else the estimate;
 * a cancelled order owes nothing. Money back counts as a negative payment, so paid is a plain sum.
 * A negative due is a refund to give.
 */
export function orderMoney(order: Pick<Order, 'status' | 'estimate' | 'finalAmount' | 'payments'>): {
  total: Paise;
  /** Everything paid, URD included. */
  paid: Paise;
  /** The part of `paid` given as URD, old metal taken in (PAY-8); undone ones cancel out. */
  urd: Paise;
  due: Paise;
  /**
   * Whether the total is final: cancelled, or a final amount set (at hand-over, PAY-3). Until then
   * the estimate is only a guess, so paying more than it is not a refund, and no estimate means
   * the amount is set at hand-over.
   */
  settled: boolean;
} {
  const paid = sumPaise(order.payments.map((p) => p.amount));
  const urd = sumPaise(order.payments.filter((p) => p.method === URD_METHOD).map((p) => p.amount));
  const cancelled = order.status === 'cancelled';
  const total = cancelled ? paise(0) : (order.finalAmount ?? order.estimate);
  return { total, paid, urd, due: subtractPaise(total, paid), settled: cancelled || order.finalAmount !== null };
}

export interface TodayLists {
  today: string;
  late: OrderListRow[];
  /** Due today or tomorrow and not ready yet. */
  soon: OrderListRow[];
  ready: OrderListRow[];
  /** The five who owe most, and the total owed on every order. */
  owing: { total: Paise; count: number; orders: OrderListRow[] };
}

export interface SearchResults {
  orders: OrderListRow[];
  customers: CustomerSummary[];
}

/**
 * Query keys. Live updates reload them by their first part (lib/topics.ts): every list of orders
 * starts with 'orders', so a step, a payment, a renamed customer or karigar reloads all of them.
 */
export const orderKeys = {
  list: (show: OrderFilter) => ['orders', 'list', show] as const,
  today: ['orders', 'today'] as const,
  search: (q: string) => ['orders', 'search', q] as const,
  karigar: (id: number) => ['orders', 'karigar', id] as const,
  one: (orderNo: number) => ['orders', orderNo] as const,
  karigars: ['karigars'] as const,
  // Changes only when an order is saved, so it reloads with every list of orders.
  itemNames: ['orders', 'item-names'] as const,
  customers: (mobile: string) => ['customers', 'mobile', mobile] as const,
  customerList: ['customers', 'list'] as const,
  customer: (id: number) => ['customers', id] as const,
};

export function useKarigars() {
  return useQuery({ queryKey: orderKeys.karigars, queryFn: () => api<{ karigars: Karigar[] }>('GET', '/karigars'), select: (d) => d.karigars });
}

/** The "What" list for items (ORD-2, D38): the usual items until it has loaded. */
export function useItemNames(): string[] {
  const query = useQuery({ queryKey: orderKeys.itemNames, queryFn: () => api<{ names: string[] }>('GET', '/item-names'), select: (d) => d.names });
  return query.data ?? USUAL_ITEMS;
}
const USUAL_ITEMS = itemNames([]);

export function useOrderList(show: OrderFilter) {
  return useQuery({
    queryKey: orderKeys.list(show),
    queryFn: () => api<{ today: string; show: OrderFilter; counts: Record<OrderFilter, number>; orders: OrderListRow[] }>('GET', `/orders?show=${show}`),
    // Keep the last list on screen while another filter loads.
    placeholderData: (previous) => previous,
  });
}

export function useToday() {
  return useQuery({ queryKey: orderKeys.today, queryFn: () => api<TodayLists>('GET', '/today') });
}

/** What the search box found (SRCH-1). Asks only once something is typed. */
export function useSearch(q: string) {
  return useQuery({
    queryKey: orderKeys.search(q),
    queryFn: () => api<SearchResults>('GET', `/search?q=${encodeURIComponent(q)}`),
    enabled: q.trim() !== '',
    placeholderData: (previous) => previous,
  });
}

export function useKarigar(id: number) {
  return useQuery({
    queryKey: orderKeys.karigar(id),
    queryFn: () => api<{ today: string; karigar: Karigar & { active: boolean }; orders: OrderListRow[] }>('GET', `/karigars/${id}`),
  });
}

export function useOrder(orderNo: number) {
  return useQuery({ queryKey: orderKeys.one(orderNo), queryFn: () => api<{ today: string; order: Order }>('GET', `/orders/${orderNo}`) });
}

/** Customers with this mobile, asked for as soon as the 10 digits are in (ORD-4). */
export function useCustomersByMobile(mobile: string | null) {
  return useQuery({
    queryKey: orderKeys.customers(mobile ?? ''),
    queryFn: () => api<{ customers: CustomerMatch[] }>('GET', `/customers?mobile=${mobile}`),
    enabled: mobile !== null,
    select: (d) => d.customers,
  });
}

export function useCustomerList() {
  return useQuery({ queryKey: orderKeys.customerList, queryFn: () => api<{ customers: CustomerSummary[] }>('GET', '/customers'), select: (d) => d.customers });
}

export function useCustomer(id: number) {
  return useQuery({
    queryKey: orderKeys.customer(id),
    queryFn: () => api<{ today: string; customer: CustomerSummary; orders: OrderListRow[] }>('GET', `/customers/${id}`),
  });
}
