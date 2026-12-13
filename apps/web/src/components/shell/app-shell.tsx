import { CalendarCheck, ClipboardList, Hammer, Plus, Settings, Users, UsersRound, Wifi, WifiOff, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import type { ScreenId } from '@/lib/route';
import { SearchBox } from './search-box';
import { ThemeMenu } from './theme-menu';
import type { Connection } from './use-connection';

export type { ScreenId };

const SCREENS: { id: ScreenId; label: string; icon: LucideIcon; ownerOnly?: boolean }[] = [
  { id: 'today', label: 'Today', icon: CalendarCheck },
  { id: 'orders', label: 'Orders', icon: ClipboardList },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'karigars', label: 'Karigars', icon: Hammer },
  { id: 'settings', label: 'Settings', icon: Settings, ownerOnly: true },
];

export interface AppShellProps {
  current: ScreenId;
  connection: Connection;
  /** Owner-only screens are hidden from staff, never shown disabled. */
  isOwner: boolean;
  /** Who is signed in. */
  who?: ReactNode;
  /** Opens the Switch staff dialog (AUTH-2). */
  onSwitch?: () => void;
  /** The search box (SRCH-1); off where nothing can be searched, like the design page. */
  search?: boolean;
  children: ReactNode;
}

/**
 * The frame (docs/DESIGN_SYSTEM.md §8): an oxblood menu on the left from 1000 px,
 * a row across the top below that; the header holds the connection status.
 */
export function AppShell({ current, connection, isOwner, who, onSwitch, search = false, children }: AppShellProps) {
  const screens = SCREENS.filter((s) => isOwner || !s.ownerOnly);

  return (
    <div className="grid min-h-dvh grid-cols-1 grid-rows-[auto_minmax(0,1fr)] bg-page text-ink pc:grid-cols-[var(--sidebar-w)_minmax(0,1fr)] pc:grid-rows-1">
      <a
        href="#main"
        className="sr-only z-(--z-menu) bg-surface px-4 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to the page
      </a>

      <aside className="flex min-h-14 items-center gap-1 overflow-x-auto bg-sidebar px-2 text-sidebar-ink pc:sticky pc:top-0 pc:h-dvh pc:flex-col pc:items-stretch pc:gap-0.5 pc:overflow-visible pc:px-3 pc:py-5">
        <div className="shrink-0 px-3 text-heading font-bold tracking-[-0.01em] pc:px-2">
          JCOMS
          <span className="hidden text-small font-normal tracking-normal text-sidebar-ink-2 pc:block">Order book</span>
        </div>

        <a
          href="#new"
          className="mt-4 mb-3 hidden h-11 items-center gap-2 bg-sidebar-ink px-3 font-semibold text-sidebar focus-visible:outline-gold pc:flex"
        >
          <Plus aria-hidden className="size-[18px]" strokeWidth={1.5} />
          New order
          <kbd className="ml-auto font-sans text-small">F2</kbd>
        </a>

        <nav aria-label="Main" className="flex shrink-0 gap-0.5 pc:flex-col">
          {screens.map(({ id, label, icon: Icon }) => (
            <a
              key={id}
              href={`#${id}`}
              aria-current={id === current ? 'page' : undefined}
              className={cn(
                'relative flex h-14 shrink-0 items-center gap-2.5 px-3 font-medium whitespace-nowrap text-sidebar-ink pc:h-10',
                'hover:bg-sidebar-current focus-visible:outline-gold',
                'aria-[current=page]:bg-sidebar-current aria-[current=page]:font-semibold',
                'aria-[current=page]:before:absolute aria-[current=page]:before:bg-gold',
                'aria-[current=page]:before:inset-x-3 aria-[current=page]:before:bottom-0 aria-[current=page]:before:h-[3px]',
                'pc:aria-[current=page]:before:inset-x-auto pc:aria-[current=page]:before:inset-y-2 pc:aria-[current=page]:before:left-0 pc:aria-[current=page]:before:h-auto pc:aria-[current=page]:before:w-[3px]',
              )}
            >
              <Icon aria-hidden className="hidden size-[18px] tablet:block" strokeWidth={1.5} />
              {label}
            </a>
          ))}
        </nav>

        <div className="mt-auto hidden border-t border-sidebar-current px-2 pt-3 text-small text-sidebar-ink-2 pc:block">
          {who && (
            <div className="mb-3">
              Signed in as
              <b className="block text-body text-sidebar-ink">{who}</b>
              {onSwitch && (
                <button
                  type="button"
                  onClick={onSwitch}
                  className="mt-2 inline-flex h-8 items-center gap-1.5 border border-sidebar-ink-2 px-2.5 text-sidebar-ink hover:bg-sidebar-current focus-visible:outline-gold"
                >
                  <UsersRound aria-hidden className="size-4" strokeWidth={1.5} />
                  Switch
                </button>
              )}
            </div>
          )}
          <ThemeMenu />
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-rule bg-surface px-5 py-2.5 pc:px-8">
          {search && <SearchBox className="max-w-[480px] min-w-0 flex-[1_1_240px]" />}
          <ConnectionStatus connection={connection} />
          <a
            href="#new"
            className="ml-auto inline-flex h-(--control-h) items-center gap-2 border border-brand bg-brand px-4 font-medium text-on-brand hover:bg-brand-hover pc:hidden"
          >
            <Plus aria-hidden className="size-[18px]" strokeWidth={1.5} />
            New order
          </a>
          {who && onSwitch && (
            <button
              type="button"
              onClick={onSwitch}
              className="inline-flex h-(--control-h) items-center gap-1.5 border border-field bg-surface px-3 text-ink hover:bg-surface-2 pc:hidden"
            >
              <UsersRound aria-hidden className="size-[18px]" strokeWidth={1.5} />
              {who}
              <span className="sr-only">: switch staff</span>
            </button>
          )}
          <ThemeMenu className="border-field text-ink pc:hidden" />
        </header>
        {connection === 'offline' && <OfflineBanner />}
        <main id="main" tabIndex={-1} className="grid content-start gap-7 px-5 pt-5 pb-10 outline-none pc:px-8 pc:pt-7">
          {children}
        </main>
      </div>
    </div>
  );
}

export function ConnectionStatus({ connection }: { connection: Connection }) {
  const off = connection === 'offline';
  const Icon = off ? WifiOff : Wifi;
  const text = { checking: 'Checking…', connected: 'Connected', offline: 'Not connected' }[connection];
  return (
    <span className="inline-flex items-center gap-1.5 text-small font-normal text-ink-2" role="status">
      <Icon aria-hidden className={cn('size-4', off ? 'text-danger' : 'text-success')} strokeWidth={1.5} />
      {text}
    </span>
  );
}

export function OfflineBanner() {
  return (
    <div className="flex items-center gap-2 border-b border-rule bg-danger-tint px-5 py-2.5 pc:px-8" role="status">
      <WifiOff aria-hidden className="size-[18px] shrink-0 text-danger" strokeWidth={1.5} />
      Can't reach the shop PC. Saving is paused until it's back. Nothing you've typed is lost.
    </div>
  );
}
