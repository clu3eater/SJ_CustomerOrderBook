import { AlertDialog } from 'radix-ui';
import type { ReactNode } from 'react';
import { buttonVariants } from './button';
import { contentClass, overlayClass } from './dialog';

export interface ConfirmProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** A question: "Cancel this order?" */
  title: ReactNode;
  /** What happens, in plain words. */
  description: ReactNode;
  /** Names the action: "Yes, cancel it". Never "OK". */
  confirmLabel: string;
  /** Names staying put: "Keep the order". */
  keepLabel: string;
  danger?: boolean;
  onConfirm: () => void;
}

/** Asks before something that can't simply be undone (Cancel order, Undo payment). */
export function Confirm({ open, onOpenChange, title, description, confirmLabel, keepLabel, danger, onConfirm }: ConfirmProps) {
  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className={overlayClass} />
        <AlertDialog.Content className={contentClass}>
          <AlertDialog.Title className="text-heading">{title}</AlertDialog.Title>
          <AlertDialog.Description className="text-ink-2">{description}</AlertDialog.Description>
          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <AlertDialog.Action className={buttonVariants({ variant: danger ? 'danger' : 'primary' })} onClick={onConfirm}>
              {confirmLabel}
            </AlertDialog.Action>
            <AlertDialog.Cancel className={buttonVariants({ variant: 'secondary' })}>{keepLabel}</AlertDialog.Cancel>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
