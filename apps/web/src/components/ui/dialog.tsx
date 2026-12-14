import { X } from 'lucide-react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

/*
 * Dialogs float: a rounded white panel with the menu shadow, on a scrim.
 * Focus stays inside, Esc closes, and focus goes back to the button that opened it.
 */
export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

export const overlayClass = 'fixed inset-0 z-(--z-dialog) bg-scrim';
export const contentClass = cn(
  'fixed top-1/2 left-1/2 z-(--z-dialog) grid w-[min(calc(100%-32px),520px)] -translate-x-1/2 -translate-y-1/2 gap-4',
  'max-h-[calc(100dvh-32px)] overflow-y-auto rounded-panel bg-surface p-6 text-ink shadow-menu',
);

export function DialogContent({
  className,
  children,
  closeLabel = 'Close',
  onEscapeKeyDown,
  ...props
}: ComponentProps<typeof DialogPrimitive.Content> & { closeLabel?: string }) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className={overlayClass} />
      <DialogPrimitive.Content
        className={cn(contentClass, className)}
        onEscapeKeyDown={(e) => {
          // Esc in a pick-or-type field (ComboField) with its list open closes the list, not the dialog.
          if (e.target instanceof Element && e.target.closest('[cmdk-root]')?.querySelector('[cmdk-list]')) e.preventDefault();
          onEscapeKeyDown?.(e);
        }}
        {...props}
      >
        {children}
        <DialogPrimitive.Close
          aria-label={closeLabel}
          className="absolute top-3 right-3 grid size-(--control-h) place-content-center rounded-control text-ink-2 hover:bg-surface-2 hover:text-ink"
        >
          <X aria-hidden className="size-[18px]" strokeWidth={1.5} />
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

export function DialogTitle({ className, ...props }: ComponentProps<typeof DialogPrimitive.Title>) {
  return <DialogPrimitive.Title className={cn('pr-10 text-heading', className)} {...props} />;
}

export function DialogDescription({ className, ...props }: ComponentProps<typeof DialogPrimitive.Description>) {
  return <DialogPrimitive.Description className={cn('text-ink-2', className)} {...props} />;
}

export function DialogFooter({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex flex-wrap items-center gap-2.5 pt-2', className)} {...props} />;
}
