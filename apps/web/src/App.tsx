import { Wrench } from 'lucide-react';
import { EmptyState, Note, PageHeader } from '@/components/jcoms/layout';
import { AppShell, type ScreenId } from '@/components/shell/app-shell';
import { useConnection } from '@/components/shell/use-connection';
import { useHash } from '@/lib/use-hash';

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
  const hash = useHash().slice(1);
  const screen = (hash in TITLES ? hash : 'today') as ScreenId | 'new';

  return (
    <AppShell current={screen === 'new' ? 'orders' : screen} connection={connection} isOwner>
      <PageHeader title={TITLES[screen]} sub={businessDate ? dayInWords(businessDate) : undefined} />
      <Note icon={Wrench}>
        Development build. The screens arrive milestone by milestone; see docs/DEVELOPMENT_PLAN.md.
      </Note>
      <EmptyState>Nothing here yet.</EmptyState>
    </AppShell>
  );
}
