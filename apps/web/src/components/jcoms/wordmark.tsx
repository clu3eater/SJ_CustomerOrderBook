import mark from '@/assets/sj-mark.png';
import { cn } from '@/lib/cn';

/**
 * The shop's mark and the app's name (docs/DESIGN_SYSTEM.md §8, D40): the gold swan "S" with its "j"
 * from Shahane Jewellers' logo (docs/brand/sj-logo-original.png), and "SJ Order Book" with the shop's
 * name under it. `binding`: the gold swan straight on the maroon menu; `page`: the swan in a maroon
 * square and the name in ink, as on the sign-in screen.
 */
export function Wordmark({ tone, sub = true, className }: { tone: 'binding' | 'page'; sub?: boolean; className?: string }) {
  const onBinding = tone === 'binding';
  return (
    <span className={cn('flex items-center gap-3', className)}>
      {onBinding ? (
        <img src={mark} alt="" width={38} height={44} className="h-11 w-auto shrink-0" />
      ) : (
        <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-control bg-binding">
          <img src={mark} alt="" width={30} height={35} className="h-[35px] w-auto" />
        </span>
      )}
      <span className="grid leading-none">
        <b className={cn('text-[21px] font-extrabold tracking-[-0.03em] whitespace-nowrap', onBinding ? 'text-on-binding' : 'text-ink')}>
          SJ Order Book
        </b>
        {sub && <span className={cn('mt-1 text-small whitespace-nowrap', onBinding ? 'text-binding-ink-2' : 'text-ink-2')}>Shahane Jewellers</span>}
      </span>
    </span>
  );
}
