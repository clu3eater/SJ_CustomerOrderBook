import { zodResolver } from '@hookform/resolvers/zod';
import { setupSchema } from '@jcoms/domain';
import { MonitorSmartphone } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Note } from '@/components/jcoms/layout';
import { PinPad, StaffTiles, timeOf } from '@/components/jcoms/pin-pad';
import { ConnectionStatus, OfflineBanner } from '@/components/shell/app-shell';
import type { Connection } from '@/components/shell/use-connection';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toaster';
import { ApiError } from '@/lib/api';
import { useSetup, useSignIn, useSignInList, type Staff } from '@/lib/session';

/** Tap your name, then the PIN (AUTH-2). Used full screen and in the Switch dialog. */
function SignInPanel({ onSignedIn, onCancel }: { onSignedIn: (staff: Staff) => void; onCancel?: () => void }) {
  const list = useSignInList();
  const signIn = useSignIn();
  const [chosen, setChosen] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (list.isPending) return <p className="text-ink-2">Loading the names…</p>;
  if (list.isError) return <p className="text-danger">{list.error.message}</p>;

  const staff = list.data.staff;
  const person = staff.find((s) => s.id === chosen);

  const choose = (id: number | null) => {
    setChosen(id);
    setError(null);
  };

  const submit = async (pin: string) => {
    if (!person) return false;
    try {
      const { staff: signedIn } = await signIn.mutateAsync({ staffId: person.id, pin });
      onSignedIn(signedIn);
      return true;
    } catch (e) {
      const err = e instanceof ApiError ? e : new ApiError(0, 'error', 'Something went wrong. Try again.');
      if (err.code === 'wrong_pin') {
        const left = Number(err.details.triesLeft);
        setError(left === 1 ? 'Wrong PIN. 1 more try before a short lock.' : `Wrong PIN. ${left} tries left.`);
      } else if (err.code === 'locked') {
        setError(`Too many wrong PINs. Try again at ${timeOf(String(err.details.until))}, or ask the owner for a new PIN.`);
        void list.refetch();
      } else if (err.code === 'not_found') {
        setChosen(null);
        void list.refetch();
        toast(err.message);
      } else {
        setError(err.message);
      }
      return false;
    }
  };

  return (
    <div className="grid gap-5">
      <StaffTiles staff={staff} chosen={chosen} onChoose={choose} />
      {person &&
        (person.lockedUntil ? (
          <p className="text-center text-danger">
            {person.name} is locked until {timeOf(person.lockedUntil)} after too many wrong PINs. The owner can set a new PIN.
          </p>
        ) : (
          <PinPad
            key={person.id}
            title={`${person.name}, enter your PIN`}
            onComplete={submit}
            onCancel={() => (onCancel ? onCancel() : choose(null))}
            error={error}
            busy={signIn.isPending}
          />
        ))}
    </div>
  );
}

/** The page every device shows until someone signs in. A new shop PC first sets up the owner. */
export function SignInScreen({ connection }: { connection: Connection }) {
  const list = useSignInList();
  let body: ReactNode;
  if (list.data?.needsSetup) {
    body = list.data.canSetUpHere ? (
      <SetupOwner />
    ) : (
      <Note icon={MonitorSmartphone}>The order book isn't set up yet. Set up the owner on the shop PC itself, then sign in here.</Note>
    );
  } else {
    body = (
      <>
        <h1 className="text-heading">Who's using this device?</h1>
        <SignInPanel onSignedIn={(s) => toast(`Signed in as ${s.name}`)} />
      </>
    );
  }
  return (
    <div className="flex min-h-dvh flex-col bg-page text-ink">
      {connection === 'offline' && <OfflineBanner />}
      <div className="grid flex-1 content-start justify-items-center px-4 py-10 tablet:content-center">
        <div className="grid w-full max-w-[520px] gap-4">
          <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <p className="text-heading font-bold tracking-[-0.01em]">
              JCOMS <span className="font-normal text-ink-2">Order book</span>
            </p>
            <ConnectionStatus connection={connection} />
          </header>
          <main className="grid gap-5 border border-ink bg-surface p-6">{body}</main>
        </div>
      </div>
    </div>
  );
}

const setupFormSchema = setupSchema
  .extend({ pinAgain: z.string() })
  .refine((v) => v.pin === v.pinAgain, { path: ['pinAgain'], message: "The two PINs don't match. Type the same 4 digits twice." });

/** Once, on a new shop PC: the first person becomes the owner. */
function SetupOwner() {
  const setup = useSetup();
  const form = useForm<z.input<typeof setupFormSchema>, unknown, z.output<typeof setupFormSchema>>({
    resolver: zodResolver(setupFormSchema),
    defaultValues: { name: '', pin: '', pinAgain: '' },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit(async ({ name, pin }) => {
    try {
      const { staff } = await setup.mutateAsync({ name, pin });
      toast(`Welcome, ${staff.name}. Add your staff in Settings.`);
    } catch (e) {
      form.setError('root', { message: e instanceof Error ? e.message : 'Something went wrong. Try again.' });
    }
  });

  const pinProps = { type: 'password', inputMode: 'numeric', autoComplete: 'off', maxLength: 4, className: 'w-40' } as const;

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <div>
        <h1 className="text-heading">Set up the order book</h1>
        <p className="mt-1 text-ink-2">You'll be the owner. You add your staff and their PINs afterwards, in Settings.</p>
      </div>
      <Field label="Your name" error={errors.name?.message} required>
        {(c) => <Input {...c} {...form.register('name')} autoComplete="off" autoFocus />}
      </Field>
      <Field label="Your PIN" hint="4 digits you'll type to sign in" error={errors.pin?.message} required>
        {(c) => <Input {...c} {...pinProps} {...form.register('pin')} />}
      </Field>
      <Field label="The same PIN again" error={errors.pinAgain?.message} required>
        {(c) => <Input {...c} {...pinProps} {...form.register('pinAgain')} />}
      </Field>
      {errors.root && <p className="text-danger">{errors.root.message}</p>}
      <div>
        <Button type="submit" variant="primary" busy={setup.isPending}>
          Set up and sign in
        </Button>
      </div>
    </form>
  );
}

/** Switch staff: two taps, your name and your PIN. The person before is signed out of this device. */
export function SwitchDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>Who's using this device?</DialogTitle>
        <DialogDescription className="sr-only">Tap your name, then enter your PIN.</DialogDescription>
        {open && (
          <SignInPanel
            onSignedIn={(s) => {
              onOpenChange(false);
              toast(`Signed in as ${s.name}`);
            }}
            onCancel={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
