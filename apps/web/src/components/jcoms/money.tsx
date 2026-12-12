import { formatGrams, formatINR, type Mg, type Paise } from '@jcoms/domain';
import { cn } from '@/lib/cn';

/** Every amount on screen goes through here: ₹1,13,300 or ₹1,13,300.50, figures lined up. */
export function Money({ value, className }: { value: Paise; className?: string }) {
  return <span className={cn('whitespace-nowrap tabular-nums', className)}>{formatINR(value)}</span>;
}

/** Every weight on screen goes through here, always with 3 decimals: 10.456 g. */
export function Weight({ value, className }: { value: Mg; className?: string }) {
  return <span className={cn('whitespace-nowrap tabular-nums', className)}>{formatGrams(value)}</span>;
}
