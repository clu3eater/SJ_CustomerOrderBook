import { Toaster as Sonner } from 'sonner';

export { toast } from 'sonner';

/** Short confirmations ("Payment saved"): ink on page colours, square, bottom centre. */
export function Toaster() {
  return (
    <Sonner
      position="bottom-center"
      gap={8}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            'flex w-full items-center gap-2 rounded-card border border-ink bg-ink px-4 py-3 text-body text-page shadow-menu [&_svg]:size-[18px]',
          title: 'font-medium',
          description: 'text-small text-page',
          actionButton: 'ml-auto rounded-control border border-page px-3 py-1 font-medium text-page',
          error: 'border-danger',
        },
      }}
      style={{ zIndex: 'var(--z-toast)' }}
    />
  );
}
