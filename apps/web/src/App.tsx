import { Wrench } from 'lucide-react';
import { useState } from 'react';
import { EmptyState, Note, PageHeader } from '@/components/jcoms/layout';
import { AppShell, type ScreenId } from '@/components/shell/app-shell';
import { SignInScreen, SwitchDialog } from '@/components/shell/sign-in';
import { useConnection } from '@/components/shell/use-connection';
import { useHash } from '@/lib/use-hash';
import { useMe } from '@/lib/session';
import { SettingsScreen } from '@/screens/settings-screen';

const TITLES: Record<ScreenId | 'new', string> = {
  today: 'Today',
  orders: 'Orders',
  customers: 'Customers',
  karigars: 'Karigars',
  settings: 'Settings',
  new: 'New order',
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
  const hash = useHash().slice(1);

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
  let screen = (hash in TITLES ? hash : 'today') as ScreenId | 'new';
  if (screen === 'settings' && !isOwner) screen = 'today'; // AUTH-3: staff never reach owner-only screens

  return (
    <AppShell
      current={screen === 'new' ? 'orders' : screen}
      connection={connection}
      isOwner={isOwner}
      who={me.data.name}
      onSwitch={() => setSwitching(true)}
    >
      {screen === 'settings' ? (
        <SettingsScreen me={me.data} />
      ) : (
        <>
          <PageHeader title={TITLES[screen]} sub={businessDate ? dayInWords(businessDate) : undefined} />
          <Note icon={Wrench}>Development build. The screens arrive milestone by milestone; see docs/DEVELOPMENT_PLAN.md.</Note>
          <EmptyState>Nothing here yet.</EmptyState>
        </>
      )}
      <SwitchDialog open={switching} onOpenChange={setSwitching} />
    </AppShell>
  );
}
