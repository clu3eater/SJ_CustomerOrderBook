import { businessDate as dateAt } from '@jcoms/domain';
import { Wrench } from 'lucide-react';
import { useEffect, useState } from 'react';
import { EmptyState, Note, PageHeader } from '@/components/jcoms/layout';
import { AppShell } from '@/components/shell/app-shell';
import { SignInScreen, SwitchDialog } from '@/components/shell/sign-in';
import { useConnection } from '@/components/shell/use-connection';
import { routeOf, type Route, type ScreenId } from '@/lib/route';
import { useHash } from '@/lib/use-hash';
import { useMe } from '@/lib/session';
import { CustomerScreen, CustomersScreen } from '@/screens/customer-screens';
import { EditOrderScreen } from '@/screens/edit-order-screen';
import { KarigarsScreen } from '@/screens/karigars-screen';
import { NewOrderScreen } from '@/screens/new-order-screen';
import { OrderScreen } from '@/screens/order-screen';
import { OrdersScreen } from '@/screens/orders-screen';
import { SettingsScreen } from '@/screens/settings-screen';

const TITLES: Record<ScreenId, string> = {
  today: 'Today',
  orders: 'Orders',
  customers: 'Customers',
  karigars: 'Karigars',
  settings: 'Settings',
};

/** "2026-12-11" → "Friday 11 December". */
function dayInWords(isoDate: string): string {
  return new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
    .format(new Date(`${isoDate}T00:00:00Z`))
    .replace(',', '');
}

export function App() {
  const { connection, businessDate } = useConnection();
  const me = useMe();
  const [switching, setSwitching] = useState(false);
  const route = routeOf(useHash());

  // F2 opens New order from anywhere, as the menu shows.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        window.location.hash = '#new';
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (me.isPending) return null;
  if (me.isError) {
    return (
      <div className="grid min-h-dvh place-content-center bg-page p-6 text-ink">
        <p>Can't reach the shop PC. Check it's on and the order book is started. This page carries on by itself once it's back.</p>
      </div>
    );
  }
  if (!me.data) return <SignInScreen connection={connection} />;

  const isOwner = me.data.role === 'owner';
  const offline = connection === 'offline';
  // The shop PC's date decides "today"; this device's clock only until the first answer.
  const today = businessDate ?? dateAt(new Date());
  // AUTH-3: staff never reach owner-only screens.
  const shown: Route = route.screen === 'settings' && !isOwner ? { screen: 'today' } : route;

  let page;
  switch (shown.screen) {
    case 'settings':
      page = <SettingsScreen me={me.data} />;
      break;
    case 'new':
      // A fresh form for each customer it was opened for.
      page = <NewOrderScreen key={shown.for?.customerId ?? 'new'} today={today} offline={offline} forCustomer={shown.for} />;
      break;
    case 'order':
      page = <OrderScreen key={shown.orderNo} orderNo={shown.orderNo} me={me.data} offline={offline} />;
      break;
    case 'edit':
      page = <EditOrderScreen key={shown.orderNo} orderNo={shown.orderNo} offline={offline} />;
      break;
    case 'orders':
      page = <OrdersScreen />;
      break;
    case 'customers':
      page = <CustomersScreen />;
      break;
    case 'customer':
      page = <CustomerScreen key={shown.customerId} customerId={shown.customerId} />;
      break;
    case 'karigars':
      page = <KarigarsScreen isOwner={isOwner} />;
      break;
    default:
      page = (
        <>
          <PageHeader title={TITLES[shown.screen]} sub={businessDate ? dayInWords(businessDate) : undefined} />
          <Note icon={Wrench}>Development build. The screens arrive milestone by milestone; see docs/DEVELOPMENT_PLAN.md.</Note>
          <EmptyState>Nothing here yet.</EmptyState>
        </>
      );
  }

  return (
    <AppShell
      current={shown.screen === 'customer' ? 'customers' : shown.screen === 'new' || shown.screen === 'order' || shown.screen === 'edit' ? 'orders' : shown.screen}
      connection={connection}
      isOwner={isOwner}
      who={me.data.name}
      onSwitch={() => setSwitching(true)}
    >
      {page}
      <SwitchDialog open={switching} onOpenChange={setSwitching} />
    </AppShell>
  );
}
