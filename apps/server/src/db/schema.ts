import type { ColumnType } from 'kysely';
import type { MetalId, OpenStep, OrderStatus, PaymentMethod, RateUnit } from '@jcoms/domain';

/**
 * Table types for Kysely. They mirror the migrations; change both together.
 *
 * - NUMERIC comes back from PostgreSQL as a string, never a float. Convert with
 *   paiseFromDecimal / gramsFromDecimal and back with paiseToDecimal / gramsToDecimal.
 * - DATE comes back as 'YYYY-MM-DD' (see connect.ts), the shop's own date in India.
 * - timestamptz comes back as a JS Date (an exact moment, stored in UTC).
 */
type Decimal = string;
type IsoDate = string;
/** GENERATED ALWAYS AS IDENTITY: read only. */
type Id = ColumnType<number, never, never>;
/** Has a database default; may be left out when inserting. */
type Default<T> = ColumnType<T, T | undefined, T>;
/** Set once, when the row is made. */
type CreatedAt = ColumnType<Date, Date | undefined, never>;
/** Insert-only tables: nothing may be updated. */
type Fixed<T> = ColumnType<T, T, never>;
type FixedDefault<T> = ColumnType<T, T | undefined, never>;

export type StaffRole = 'owner' | 'staff';
/** 'note' (0010): what the customer said when called (STA-7). */
export type HistoryKind = 'created' | 'step' | 'edited' | 'payment' | 'payment_undone' | 'note';

export interface StaffTable {
  id: Id;
  name: string;
  role: StaffRole;
  pin_hash: string;
  failed_pins: Default<number>;
  locked_until: Date | null;
  active: Default<boolean>;
  created_at: CreatedAt;
}

export interface SessionsTable {
  token_hash: ColumnType<string, string, never>;
  staff_id: ColumnType<number, number, never>;
  created_at: CreatedAt;
  last_seen_at: Default<Date>;
  ended_at: Date | null;
}

export interface CustomersTable {
  id: Id;
  name: string;
  mobile: string;
  notes: Default<string>;
  created_by: ColumnType<number, number, never>;
  created_at: CreatedAt;
  updated_at: Default<Date>;
}

export interface KarigarsTable {
  id: Id;
  name: string;
  phone: Default<string>;
  active: Default<boolean>;
  created_at: CreatedAt;
}

export interface OrdersTable {
  id: Id;
  /** Set by PostgreSQL from the counter, with no gaps (0002); never written by the app. */
  order_no: ColumnType<number, never, never>;
  customer_id: number;
  karigar_id: number | null;
  status: Default<OrderStatus>;
  previous_step: OpenStep | null;
  booked_on: IsoDate;
  delivery_date: IsoDate;
  urgent: Default<boolean>;
  notes: Default<string>;
  estimate: Default<Decimal>;
  final_amount: Decimal | null;
  from_paper_book: Default<boolean>;
  /** Who sold it (ORD-8, 0009); left out on insert, PostgreSQL fills in `created_by`. */
  salesperson_id: Default<number>;
  created_by: ColumnType<number, number, never>;
  created_at: CreatedAt;
  updated_at: Default<Date>;
}

export interface OrderItemsTable {
  id: Id;
  order_id: number;
  position: number;
  /** What it is: one of the usual items or a name typed on an order (ORD-2, D38, migration 0007). */
  category: string;
  /** One of the owner's metal types (0008). */
  metal: MetalId;
  weight_g: Decimal | null;
  size: Default<string>;
  notes: Default<string>;
  /** The rate it was booked at, for one `rate_unit` (RATE-3, 0008); both null when not given. */
  rate: Default<Decimal | null>;
  rate_unit: Default<RateUnit | null>;
}

/** The owner's metal types (0008, RATE-1). Hidden ones stay on their orders. */
export interface MetalsTable {
  /** 'g24', 'g22', 'g18', 'silver', then 'm5', 'm6'… from PostgreSQL. */
  id: ColumnType<MetalId, MetalId | undefined, never>;
  name: string;
  unit: RateUnit;
  position: number;
  hidden: Default<boolean>;
  created_at: CreatedAt;
}

/** Today's rates as typed in (0008, RATE-2). Insert-only; the latest entry of a day counts. */
export interface MetalRatesTable {
  id: Id;
  metal: Fixed<MetalId>;
  rate: Fixed<Decimal>;
  unit: Fixed<RateUnit>;
  rate_date: Fixed<IsoDate>;
  set_by: Fixed<number>;
  set_at: CreatedAt;
}

export interface PaymentsTable {
  id: Id;
  order_id: Fixed<number>;
  /** Negative for money given back and for undo entries. */
  amount: Fixed<Decimal>;
  method: Fixed<PaymentMethod>;
  reference: FixedDefault<string>;
  received_on: Fixed<IsoDate>;
  before_go_live: FixedDefault<boolean>;
  reverses_payment_id: FixedDefault<number | null>;
  created_by: Fixed<number>;
  created_at: CreatedAt;
}

export interface OrderHistoryTable {
  id: ColumnType<string, never, never>;
  order_id: Fixed<number>;
  kind: Fixed<HistoryKind>;
  from_status: FixedDefault<OrderStatus | null>;
  to_status: FixedDefault<OrderStatus | null>;
  details: FixedDefault<Record<string, unknown>>;
  staff_id: Fixed<number>;
  at: CreatedAt;
}

/** Item photos (0004, D32). No item yet while the order is still being typed. */
export interface PhotosTable {
  id: Id;
  order_item_id: number | null;
  content_type: 'image/jpeg';
  bytes: ColumnType<Buffer, Buffer, never>;
  created_by: ColumnType<number, number, never>;
  created_at: CreatedAt;
}

/** Named counters moved on inside a save, so numbers never skip (0002). */
export interface CountersTable {
  name: Fixed<string>;
  value: number;
}

/** Shop settings the owner changes (0005), one row per setting, e.g. `paper_book` (MIG-1). */
export interface SettingsTable {
  key: string;
  value: unknown;
  updated_by: number;
  updated_at: Default<Date>;
}

export type BackupKind = 'backup' | 'restore_check';
export type BackupReason = 'start' | 'hourly' | 'stop' | 'owner' | 'weekly' | 'command';

/** Each backup and weekly restore test (0006, BAK-1…4). */
export interface BackupRunsTable {
  id: Id;
  kind: BackupKind;
  reason: BackupReason;
  started_at: Date;
  finished_at: Date;
  ok: boolean;
  message: Default<string>;
  snapshot: string | null;
  details: Default<Record<string, unknown>>;
}

export interface IdempotencyKeysTable {
  key: Fixed<string>;
  staff_id: Fixed<number>;
  request_hash: Fixed<string>;
  status_code: Fixed<number>;
  response: Fixed<unknown>;
  created_at: CreatedAt;
}

export interface Database {
  staff: StaffTable;
  sessions: SessionsTable;
  customers: CustomersTable;
  karigars: KarigarsTable;
  orders: OrdersTable;
  order_items: OrderItemsTable;
  payments: PaymentsTable;
  order_history: OrderHistoryTable;
  idempotency_keys: IdempotencyKeysTable;
  counters: CountersTable;
  photos: PhotosTable;
  settings: SettingsTable;
  backup_runs: BackupRunsTable;
  metals: MetalsTable;
  metal_rates: MetalRatesTable;
}
