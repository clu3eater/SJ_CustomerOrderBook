import { useQuery } from '@tanstack/react-query';
import { paise, subtractPaise, sumPaise, type Category, type MetalId, type Mg, type OpenStep, type OrderStatus, type Paise, type PaymentMethod } from '@jcoms/domain';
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
  due: Paise;
}

export interface OrderItem {
  id: number;
  position: number;
  category: Category;
  metal: MetalId;
  weightMg: Mg | null;
  size: string;
  notes: string;
  photoId: number | null;
}

export interface OrderPayment {
  id: number;
  amount: Paise;
  method: PaymentMethod;
  reference: string;
  receivedOn: string;
  reverses: number | null;
  undone: boolean;
  at: string;
  by: string;
}

export interface HistoryLine {
  id: string;
  kind: 'created' | 'step' | 'edited' | 'payment' | 'payment_undone';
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
export function orderMoney(order: Pick<Order, 'status' | 'estimate' | 'finalAmount' | 'payments'>): { total: Paise; paid: Paise; due: Paise } {
  const paid = sumPaise(order.payments.map((p) => p.amount));
  const total = order.status === 'cancelled' ? paise(0) : (order.finalAmount ?? order.estimate);
  return { total, paid, due: subtractPaise(total, paid) };
}

/** Query keys. Live updates reload them by their first part (lib/topics.ts). */
export const orderKeys = {
  list: ['orders', 'list'] as const,
  one: (orderNo: number) => ['orders', orderNo] as const,
  karigars: ['karigars'] as const,
  customers: (mobile: string) => ['customers', 'mobile', mobile] as const,
  customerList: ['customers', 'list'] as const,
  customer: (id: number) => ['customers', id] as const,
};

export function useKarigars() {
  return useQuery({ queryKey: orderKeys.karigars, queryFn: () => api<{ karigars: Karigar[] }>('GET', '/karigars'), select: (d) => d.karigars });
}

export function useOrderList() {
  return useQuery({ queryKey: orderKeys.list, queryFn: () => api<{ today: string; orders: OrderListRow[] }>('GET', '/orders') });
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
