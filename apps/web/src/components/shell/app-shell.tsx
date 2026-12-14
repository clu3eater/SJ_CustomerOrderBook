import { CalendarCheck, ClipboardList, Hammer, Plus, Settings, Users, UsersRound, Wifi, WifiOff, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Wordmark } from '@/components/jcoms/wordmark';
import { cn } from '@/lib/cn';
import type { ScreenId } from '@/lib/route';
import { useWide } from '@/lib/use-wide';
import { SearchBox } from './search-box';
import { ThemeMenu } from './theme-menu';
import type { Connection } from './use-connection';

export type { ScreenId };

interface ScreenLink {
  id: ScreenId;
  label: string;
  icon: LucideIcon;
  ownerOnly?: boolean;
}

const SCREENS: ScreenLink[] = [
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
  who?: string;
  /** Opens the Switch staff dialog (AUTH-2). */
  onSwitch?: () => void;
  /** The search box (SRCH-1); off where nothing can be searched, like the design page. */
  search?: boolean;
  children: ReactNode;
}

/**
 * The frame (docs/DESIGN_SYSTEM.md §8, D36). From 1000 px: the binding, a deep maroon menu down the
 * left with the name, New order, search and the screens, and who is signed in at its foot; the page
 * sits on the grey beside it. Below 1000 px the binding is a bar across the top with the same pieces.
 */
export function AppShell({ current, connection, isOwner, who, onSwitch, search = false, children }: AppShellProps) {
  const wide = useWide();
  const screens = SCREENS.filter((s) => isOwner || !s.ownerOnly);
  const role = isOwner ? 'Owner' : 'Staff';

  return (
    <div className="min-h-dvh bg-page text-ink pc:grid pc:grid-cols-[var(--sidebar-w)_minmax(0,1fr)]">
      <a href="#main" className="sr-only z-(--z-menu) rounded-control bg-surface px-4 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
        Skip to the page
      </a>

      {wide ? (
        // The column is maroon all the way down; the menu in it stays in view while the page scrolls.
        <div className="bg-binding">
          <aside className="sticky top-0 flex h-dvh flex-col gap-5 overflow-y-auto px-4 pt-5 pb-4 text-on-binding">
            <a href="#today" className="rounded-control px-1">
              <Wordmark tone="binding" />
            </a>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-2.5">
              <NewOrderLink className="h-11 w-full">
                <kbd className="ml-auto rounded-[6px] border border-binding/25 px-1.5 font-sans text-small font-medium">F2</kbd>
              </NewOrderLink>
              {search && <SearchBox />}
            </div>

            <nav aria-label="Main" className="grid gap-0.5">
              {screens.map((link) => (
                <MenuLink key={link.id} link={link} current={current} />
              ))}
            </nav>

            <div className="mt-auto grid gap-1 border-t border-on-binding/15 pt-3">
              {who && (
                <div className="flex items-center gap-3 px-1 py-1">
                  <div className="min-w-0 flex-1 leading-tight">
                    <b className="block truncate">{who}</b>
                    <span className="text-small text-binding-ink-2">{role}</span>
                  </div>
                  {onSwitch && (
                    <button
                      type="button"
                      onClick={onSwitch}
                      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-control px-2.5 text-small font-medium text-binding-ink-2 hover:bg-binding-hi hover:text-on-binding"
                    >
                      <UsersRound aria-hidden className="size-4" strokeWidth={1.75} />
                      Switch
                      <span className="sr-only">staff</span>
                    </button>
                  )}
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <ConnectionStatus connection={connection} tone="binding" />
                <ThemeMenu compact />
              </div>
            </div>
          </aside>
        </div>
      ) : (
        <header className="grid gap-3 bg-binding px-3 pt-3 pb-3 text-on-binding tablet:px-4">
          <div className="flex items-center gap-2">
            <a href="#today" className="rounded-control">
              <Wordmark tone="binding" sub={false} />
            </a>
            <span className="ml-auto" />
            <ConnectionStatus connection={connection} tone="binding" compact />
            {who && onSwitch && (
              <button
                type="button"
                onClick={onSwitch}
                className="inline-flex h-(--control-h) items-center gap-2 rounded-control px-2.5 font-medium hover:bg-binding-hi"
              >
                <UsersRound aria-hidden className="size-[18px]" strokeWidth={1.75} />
                <span className="max-w-32 truncate max-tablet:sr-only">{who}</span>
                <span className="sr-only">: switch staff</span>
              </button>
            )}
            <ThemeMenu compact />
          </div>
          <nav aria-label="Main" className="-mx-3 flex gap-1 overflow-x-auto px-3 [scrollbar-width:none] tablet:-mx-4 tablet:px-4">
            {screens.map((link) => (
              <MenuLink key={link.id} link={link} current={current} />
            ))}
          </nav>
          <div className="flex items-center gap-2">
            {search && <SearchBox className="min-w-0 flex-1" />}
            <NewOrderLink className={cn('h-(--control-h) shrink-0', !search && 'ml-auto')} />
          </div>
        </header>
      )}

      <div className="min-w-0">
        {connection === 'offline' && <OfflineBanner />}
        <main
          id="main"
          tabIndex={-1}
          className="mx-auto grid max-w-[1360px] content-start gap-6 px-3 pt-5 pb-12 outline-none tablet:px-6 tablet:pt-7 pc:px-9 pc:pt-9"
        >
          {children}
        </main>
      </div>
    </div>
  );
}

/** The one light button on the binding. */
function NewOrderLink({ className, children }: { className?: string; children?: ReactNode }) {
  return (
    <a
      href="#new"
      className={cn(
        'inline-flex items-center gap-2 rounded-control bg-on-binding px-4 font-semibold text-binding transition-transform hover:bg-on-binding/85 active:scale-[0.98]',
        className,
      )}
    >
      <Plus aria-hidden className="size-[18px]" strokeWidth={2.25} />
      New order
      {children}
    </a>
  );
}

function MenuLink({ link: { id, label, icon: Icon }, current }: { link: ScreenLink; current: ScreenId }) {
  return (
    <a
      href={`#${id}`}
      aria-current={id === current ? 'page' : undefined}
      className={cn(
        'flex h-(--control-h) shrink-0 items-center gap-3 rounded-control px-3 font-medium whitespace-nowrap text-binding-ink-2',
        'hover:bg-binding-hi hover:text-on-binding',
        'aria-[current=page]:bg-binding-hi aria-[current=page]:font-semibold aria-[current=page]:text-on-binding',
        'pc:aria-[current=page]:shadow-[inset_3px_0_0_var(--on-binding)]',
      )}
    >
      <Icon aria-hidden className="size-[18px] shrink-0" strokeWidth={1.75} />
      {label}
    </a>
  );
}

/**
 * Whether this device reaches the shop PC. `binding`: quiet text on the maroon menu, the red pill
 * when the PC can't be reached.
 */
export function ConnectionStatus({ connection, compact = false, tone = 'page' }: { connection: Connection; compact?: boolean; tone?: 'page' | 'binding' }) {
  const off = connection === 'offline';
  const Icon = off ? WifiOff : Wifi;
  const text = {
    checking: 'Checking…',
    connected: 'Connected',
    offline: 'Not connected',
  }[connection];
  return (
    <span
      className={cn(
        'inline-flex h-7 w-fit items-center gap-1.5 rounded-full px-2.5 text-small whitespace-nowrap',
        tone === 'page' && (off ? 'bg-danger-tint text-danger' : 'bg-success-tint text-success'),
        tone === 'binding' && (off ? 'bg-danger-tint font-semibold text-danger' : 'px-1 text-binding-ink-2'),
      )}
      role="status"
    >
      <Icon aria-hidden className="size-3.5" strokeWidth={2} />
      <span className={cn(compact && 'max-tablet:sr-only')}>{text}</span>
    </span>
  );
}

export function OfflineBanner() {
  return (
    <div className="flex items-center gap-2 bg-danger-tint px-4 py-2.5 text-ink tablet:px-6 pc:px-9" role="status">
      <WifiOff aria-hidden className="size-[18px] shrink-0 text-danger" strokeWidth={1.5} />
      Can't reach the shop PC. Saving is paused until it's back. Nothing you've typed is lost.
    </div>
  );
}
