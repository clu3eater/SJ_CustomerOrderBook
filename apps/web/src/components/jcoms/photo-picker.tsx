import { Camera, Trash2 } from 'lucide-react';
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button, type ButtonProps } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { photoUrl, sendPhoto, shrinkPhoto } from '@/lib/photo';

/*
 * PhotoPicker (docs/DESIGN_SYSTEM.md §9): "Add photo" opens the iPad camera or library (a file on a PC).
 * The photo is shrunk and sent at once; the form's save button waits while any is still on its way.
 */

const Sending = createContext<{ count: number; change: (by: number) => void }>({ count: 0, change: () => {} });

/** Wrap a form that has photo pickers, so its save button knows when photos are still being sent. */
export function PhotoSending({ children }: { children: ReactNode }) {
  const [count, setCount] = useState(0);
  const change = useCallback((by: number) => setCount((c) => c + by), []);
  const value = useMemo(() => ({ count, change }), [count, change]);
  return <Sending.Provider value={value}>{children}</Sending.Provider>;
}

/** A save button that waits for photos still being sent: "Adding photo…". */
export function SaveButton(props: ButtonProps) {
  const { count } = useContext(Sending);
  return count > 0 ? <Button {...props} busy busyLabel="Adding photo…" /> : <Button {...props} />;
}

export function PhotoPicker({ value, onChange, label }: { value: number | null; onChange: (id: number | null) => void; label: string }) {
  const { change } = useContext(Sending);
  const input = useRef<HTMLInputElement>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const take = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setSending(true);
    change(1);
    try {
      onChange(await sendPhoto(await shrinkPhoto(file)));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The photo was not saved. Try again.');
    } finally {
      setSending(false);
      change(-1);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-label text-ink-2">Photo (optional)</span>
      <div className="flex flex-wrap items-center gap-2.5">
        {value !== null && <PhotoThumb id={value} label={label} />}
        <Button busy={sending} busyLabel="Adding photo…" onClick={() => input.current?.click()}>
          <Camera aria-hidden strokeWidth={1.5} />
          {value === null ? 'Add photo' : 'Change photo'}
          <span className="sr-only"> for {label}</span>
        </Button>
        {value !== null && !sending && (
          <Button variant="quiet" onClick={() => onChange(null)}>
            <Trash2 aria-hidden strokeWidth={1.5} />
            Remove photo<span className="sr-only"> of {label}</span>
          </Button>
        )}
        {/* No `capture`: the iPad then offers the camera or the photo library. */}
        <input ref={input} type="file" accept="image/*" hidden onChange={(e) => void take(e.target.files?.[0])} />
      </div>
      {error && <p className="text-small text-danger">{error}</p>}
    </div>
  );
}

/** A small square of the photo; tapping it shows it large. */
export function PhotoThumb({ id, label, size = 'size-16' }: { id: number; label: string; size?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`${size} shrink-0 overflow-hidden rounded-control border border-rule bg-surface-2`} aria-label={`Show the photo of ${label}`}>
        <img src={photoUrl(id)} alt="" className="size-full object-cover" />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="w-[min(calc(100%-32px),900px)]">
          <DialogTitle>{label}</DialogTitle>
          <img src={photoUrl(id)} alt={`Photo of ${label}`} className="max-h-[75dvh] w-full object-contain" />
        </DialogContent>
      </Dialog>
    </>
  );
}
