import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { businessDate, metalSchema, newStaffSchema, pinSchema, RATE_UNITS, rateUnitLabel, type RateUnit } from '@jcoms/domain';
import { BookOpen, Eye, EyeOff, KeyRound, Lock, Pencil, Plus, UserMinus } from 'lucide-react';
import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { BackupNote } from '@/components/jcoms/backup-note';
import { Note, PageHeader, Section } from '@/components/jcoms/layout';
import { Button } from '@/components/ui/button';
import { ChoiceChips } from '@/components/ui/choice-chips';
import { Confirm } from '@/components/ui/confirm';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { toast } from '@/components/ui/toaster';
import { api, ApiError } from '@/lib/api';
import { newSaveKey } from '@/lib/random-id';
import { useSaveKey } from '@/lib/save-key';
import { sessionKeys, type Staff } from '@/lib/session';
import { settingsKey, useSettings, type ShopSettings } from '@/lib/settings';
import { backupLine, backupsKey, useBackups, type BackupStatus } from '@/lib/backups';
import { dateTime } from '@/lib/format';
import { rateKeys, useMetals, type Metal } from '@/lib/rates';

type StaffRow = Staff & { locked: boolean };

const pinFields = { type: 'password', inputMode: 'numeric', autoComplete: 'off', maxLength: 4, className: 'w-40' } as const;

/** Settings, owner only (AUTH-1): staff and their PINs, metal types (RATE-1), entering old orders (MIG-1) and backups (BAK-4). */
export function SettingsScreen({ me }: { me: Staff }) {
  const queryClient = useQueryClient();
  const staff = useQuery({ queryKey: sessionKeys.staff, queryFn: () => api<{ staff: StaffRow[] }>('GET', '/staff') });
  const [adding, setAdding] = useState(false);
  const [pinFor, setPinFor] = useState<StaffRow | null>(null);
  const [removing, setRemoving] = useState<{ person: StaffRow; key: string } | null>(null);

  const changed = () => {
    void queryClient.invalidateQueries({ queryKey: sessionKeys.staff });
    void queryClient.invalidateQueries({ queryKey: sessionKeys.signIn });
  };

  const remove = useMutation({
    mutationFn: ({ person, key }: { person: StaffRow; key: string }) => api<void>('DELETE', `/staff/${person.id}`, undefined, { saveKey: key }),
    onSuccess: (_, { person }) => {
      changed();
      toast(`${person.name} removed. Their past work still shows their name.`);
    },
    onError: (e) => toast(e.message),
  });

  return (
    <>
      <PageHeader title="Settings" />
      <Section
        title="Staff"
        hint="Each person signs in by tapping their name and typing their PIN"
        action={
          <Button onClick={() => setAdding(true)}>
            <Plus aria-hidden strokeWidth={1.5} />
            Add staff
          </Button>
        }
      >
        {staff.isError ? (
          <p className="py-3 text-danger">{staff.error.message}</p>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Name</Th>
                <Th>Role</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {staff.data?.staff.map((s) => (
                <Tr key={s.id}>
                  <Td>
                    <b>{s.name}</b>
                    {s.id === me.id && <span className="text-ink-2"> (you)</span>}
                    {s.locked && (
                      <span className="mt-0.5 flex items-center gap-1 text-small text-danger">
                        <Lock aria-hidden className="size-3.5" strokeWidth={1.5} />
                        Locked after wrong PINs. A new PIN unlocks it.
                      </span>
                    )}
                  </Td>
                  <Td>{s.role === 'owner' ? 'Owner' : 'Staff'}</Td>
                  <Td className="whitespace-nowrap">
                    {/* Pulled up so the button words line up with the name beside them. */}
                    <div className="-my-2.5 flex justify-end gap-1">
                      <Button variant="quiet" onClick={() => setPinFor(s)}>
                        <KeyRound aria-hidden strokeWidth={1.5} />
                        New PIN<span className="sr-only"> for {s.name}</span>
                      </Button>
                      {s.role !== 'owner' && (
                        <Button variant="quiet" className="text-danger" onClick={() => setRemoving({ person: s, key: newSaveKey() })}>
                          <UserMinus aria-hidden strokeWidth={1.5} />
                          Remove<span className="sr-only"> {s.name}</span>
                        </Button>
                      )}
                    </div>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Section>

      <MetalsSection />
      <PaperBookSection />
      <BackupsSection />

      <AddStaffDialog open={adding} onOpenChange={setAdding} onAdded={changed} />
      <NewPinDialog person={pinFor} onClose={() => setPinFor(null)} onChanged={changed} />
      <Confirm
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={`Remove ${removing?.person.name ?? ''}?`}
        description="They can't sign in any more, and are signed out of every device. Orders and payments they saved keep their name."
        confirmLabel="Yes, remove"
        keepLabel="Keep them"
        danger
        onConfirm={() => removing && remove.mutate(removing)}
      />
    </>
  );
}

/**
 * Metal types (RATE-1, D39): what staff pick for each item, and the unit its rate is written in.
 * Hidden, never deleted: orders keep the metal they were booked in.
 */
function MetalsSection() {
  const queryClient = useQueryClient();
  const metals = useMetals();
  const [editing, setEditing] = useState<Metal | 'new' | null>(null);
  const changed = () => {
    void queryClient.invalidateQueries({ queryKey: rateKeys.metals });
    void queryClient.invalidateQueries({ queryKey: rateKeys.board });
  };
  const toggle = useMutation({
    mutationFn: ({ metal, key }: { metal: Metal; key: string }) =>
      api<{ metal: Metal }>('PUT', `/metals/${metal.id}`, { name: metal.name, unit: metal.unit, hidden: !metal.hidden }, { saveKey: key }),
    onSuccess: ({ metal }) => {
      changed();
      toast(metal.hidden ? `${metal.name} hidden. Orders that have it keep it.` : `${metal.name} is on the list again.`);
    },
    onError: (e) => toast(e.message),
  });

  return (
    <Section
      title="Metals"
      hint="What staff pick for each item, and how its rate is written"
      action={
        <Button onClick={() => setEditing('new')}>
          <Plus aria-hidden strokeWidth={1.5} />
          Add metal
        </Button>
      }
    >
      {metals.isError ? (
        <p className="py-3 text-danger">{metals.error.message}</p>
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Name</Th>
              <Th>Rate written</Th>
              <Th>
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {(metals.data ?? []).map((m) => (
              <Tr key={m.id}>
                <Td>
                  <span className={m.hidden ? 'text-ink-2' : 'font-semibold'}>{m.name}</span>
                  {m.hidden && <span className="text-ink-2"> (hidden)</span>}
                </Td>
                <Td className={m.hidden ? 'text-ink-2' : undefined}>{rateUnitLabel(m.unit)}</Td>
                <Td className="whitespace-nowrap">
                  {/* Pulled up so the button words line up with the name beside them. */}
                  <div className="-my-2.5 flex justify-end gap-1">
                    <Button variant="quiet" onClick={() => setEditing(m)}>
                      <Pencil aria-hidden strokeWidth={1.5} />
                      Change<span className="sr-only"> {m.name}</span>
                    </Button>
                    <Button variant="quiet" busy={toggle.isPending && toggle.variables?.metal.id === m.id} onClick={() => toggle.mutate({ metal: m, key: newSaveKey() })}>
                      {m.hidden ? <Eye aria-hidden strokeWidth={1.5} /> : <EyeOff aria-hidden strokeWidth={1.5} />}
                      {m.hidden ? 'Show' : 'Hide'}
                      <span className="sr-only"> {m.name}</span>
                    </Button>
                  </div>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
      <MetalDialog editing={editing} onClose={() => setEditing(null)} onSaved={changed} />
    </Section>
  );
}

const UNIT_CHOICES = RATE_UNITS.map((u) => ({ value: u.id, label: u.label }));

function MetalDialog({ editing, onClose, onSaved }: { editing: Metal | 'new' | null; onClose: () => void; onSaved: () => void }) {
  const isNew = editing === 'new';
  return (
    <Dialog open={editing !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>{isNew ? 'Add metal' : 'Change metal'}</DialogTitle>
        <DialogDescription>
          {isNew
            ? 'Staff can pick it for items straight away, and type its rate on Today.'
            : 'Rates and orders already saved keep the unit they were written in.'}
        </DialogDescription>
        {/* A fresh form each time it opens. */}
        {editing !== null && <MetalForm editing={editing} onClose={onClose} onSaved={onSaved} />}
      </DialogContent>
    </Dialog>
  );
}

function MetalForm({ editing, onClose, onSaved }: { editing: Metal | 'new'; onClose: () => void; onSaved: () => void }) {
  const isNew = editing === 'new';
  const saveKey = useSaveKey();
  const unitLabel = useId();
  const [name, setName] = useState(isNew ? '' : editing.name);
  const [unit, setUnit] = useState<RateUnit | undefined>(isNew ? undefined : editing.unit);
  const [errors, setErrors] = useState<{ name?: string; unit?: string; root?: string }>({});
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const input = metalSchema.safeParse({ name, unit, hidden: isNew ? false : editing.hidden });
    if (!input.success) {
      const by = (field: string) => input.error.issues.find((i) => i.path[0] === field)?.message;
      setErrors({ name: by('name'), unit: by('unit') });
      return;
    }
    setBusy(true);
    setErrors({});
    try {
      const { metal } = await api<{ metal: Metal }>(isNew ? 'POST' : 'PUT', isNew ? '/metals' : `/metals/${editing.id}`, input.data, { saveKey: saveKey.key });
      onSaved();
      onClose();
      toast(isNew ? `${metal.name} added.` : `${metal.name} saved.`);
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Something went wrong. Try again.';
      setErrors(e instanceof ApiError && Array.isArray(e.details.path) && e.details.path[0] === 'name' ? { name: message } : { root: message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <Field label="Name" hint="As staff say it: Platinum, Gold 20K…" error={errors.name} required>
        {(c) => <Input {...c} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />}
      </Field>
      <div className="flex flex-col gap-1.5">
        <span id={unitLabel} className="text-label">
          Rate written
        </span>
        <ChoiceChips aria-labelledby={unitLabel} choices={UNIT_CHOICES} value={unit} onValueChange={setUnit} />
        {errors.unit && <p className="text-small text-danger">{errors.unit}</p>}
      </div>
      {errors.root && <p className="text-danger">{errors.root}</p>}
      <DialogFooter>
        <Button type="submit" variant="primary" busy={busy}>
          {isNew ? 'Add metal' : 'Save'}
        </Button>
        <Button onClick={onClose}>Back without saving</Button>
      </DialogFooter>
    </form>
  );
}

/**
 * Entering old orders before go-live (MIG-1, MIG-2; `paperBook` in the code): while it's on,
 * New order on every device asks for the step each order is at and the advance already paid.
 * Not called "paper book" on screen: staff still write every new order in the paper book first.
 */
function PaperBookSection() {
  const queryClient = useQueryClient();
  const settings = useSettings();
  const on = settings.data?.paperBook ?? false;
  const [confirmOff, setConfirmOff] = useState(false);
  const save = useMutation({
    mutationFn: (next: boolean) => api<ShopSettings>('PUT', '/settings/paper-book', { on: next }, { saveKey: newSaveKey() }),
    onSuccess: (data) => {
      queryClient.setQueryData(settingsKey, data);
      toast(data.paperBook ? 'Entering old orders is on, on every device.' : 'Entering old orders is off. New orders start at Booked.');
    },
    onError: (e) => toast(e.message),
  });

  return (
    <Section title="Old orders" hint="Before go-live">
      <div className="grid gap-3 py-2">
        {on ? (
          <Note icon={BookOpen} tone="warning">
            <b>On.</b> New order asks which step each order is at now, and marks its advance as paid before go-live. Switch it off
            on the go-live day, once the old orders are in.
          </Note>
        ) : (
          <p className="text-ink-2">
            Before go-live, switch this on to type in the orders that are already open, with New order, on any device. Each order
            starts at the step it's at now.
          </p>
        )}
        <div>
          <Button variant={on ? 'secondary' : 'primary'} busy={save.isPending} disabled={settings.isPending} onClick={() => (on ? setConfirmOff(true) : save.mutate(true))}>
            {on ? 'Switch off: old orders are done' : 'Start entering old orders'}
          </Button>
        </div>
      </div>
      <Confirm
        open={confirmOff}
        onOpenChange={setConfirmOff}
        title="Switch off entering old orders?"
        description="New orders will start at Booked again, with the advance taken today. Orders already entered stay as they are."
        confirmLabel="Yes, switch off"
        keepLabel="Keep it on"
        onConfirm={() => save.mutate(false)}
      />
    </Section>
  );
}

/** Backups on this PC (BAK-1…4): the last copy, the weekly check, and Back up now. */
function BackupsSection() {
  const queryClient = useQueryClient();
  const backups = useBackups(true);
  const today = businessDate(new Date());
  const now = useMutation({
    mutationFn: () => api<{ ok: boolean; status: BackupStatus }>('POST', '/backups'),
    onSuccess: ({ ok, status }) => {
      queryClient.setQueryData(backupsKey, status);
      toast(ok ? 'Backup made.' : 'The backup failed. See Backups in Settings.');
    },
    onError: (e) => toast(e.message),
  });
  const status = backups.data;
  const line = status ? backupLine(status, today) : null;

  return (
    <Section title="Backups" hint="Kept on this PC, encrypted, every hour">
      <div className="grid gap-3 py-2">
        {backups.isError && <p className="text-danger">{backups.error.message}</p>}
        {status && !line && <p className="text-ink-2">Backups are off on this computer.</p>}
        {line && <BackupNote line={line} />}
        {status?.lastCheck && (
          <p className="text-small text-ink-2">
            Weekly check: the latest copy was restored and checked {dateTime(status.lastCheck.at, today)},{' '}
            {status.lastCheck.ok ? 'it matched.' : 'it failed.'}
          </p>
        )}
        {status?.setUp && (
          <div>
            <Button busy={now.isPending || status.busy} onClick={() => now.mutate()}>
              Back up now
            </Button>
          </div>
        )}
      </div>
    </Section>
  );
}

const addSchema = newStaffSchema;

function AddStaffDialog({ open, onOpenChange, onAdded }: { open: boolean; onOpenChange: (open: boolean) => void; onAdded: () => void }) {
  const form = useForm<z.input<typeof addSchema>, unknown, z.output<typeof addSchema>>({
    resolver: zodResolver(addSchema),
    defaultValues: { name: '', pin: '' },
  });
  const { errors, isSubmitting } = form.formState;
  const saveKey = useSaveKey();

  const close = (next: boolean) => {
    if (!next) {
      form.reset();
      saveKey.renew();
    }
    onOpenChange(next);
  };

  const onSubmit = form.handleSubmit(async (input) => {
    try {
      const { staff } = await api<{ staff: Staff }>('POST', '/staff', input, { saveKey: saveKey.key });
      onAdded();
      close(false);
      toast(`${staff.name} added. Tell them their PIN.`);
    } catch (e) {
      form.setError('root', { message: e instanceof Error ? e.message : 'Something went wrong. Try again.' });
    }
  });

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogTitle>Add staff</DialogTitle>
        <DialogDescription>They sign in by tapping their name and typing this PIN.</DialogDescription>
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          <Field label="Name" hint="As they're called in the shop" error={errors.name?.message} required>
            {(c) => <Input {...c} {...form.register('name')} autoComplete="off" />}
          </Field>
          <Field label="PIN" hint="4 digits" error={errors.pin?.message} required>
            {(c) => <Input {...c} {...pinFields} {...form.register('pin')} />}
          </Field>
          {errors.root && <p className="text-danger">{errors.root.message}</p>}
          <DialogFooter>
            <Button type="submit" variant="primary" busy={isSubmitting}>
              Add staff
            </Button>
            <Button onClick={() => close(false)}>Cancel</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const newPinSchema = z.object({ pin: pinSchema });

function NewPinDialog({ person, onClose, onChanged }: { person: StaffRow | null; onClose: () => void; onChanged: () => void }) {
  const form = useForm<z.input<typeof newPinSchema>>({ resolver: zodResolver(newPinSchema), defaultValues: { pin: '' } });
  const { errors, isSubmitting } = form.formState;
  const saveKey = useSaveKey();

  const close = () => {
    form.reset();
    saveKey.renew();
    onClose();
  };

  const onSubmit = form.handleSubmit(async ({ pin }) => {
    if (!person) return;
    try {
      await api<void>('PUT', `/staff/${person.id}/pin`, { pin }, { saveKey: saveKey.key });
      onChanged();
      close();
      toast(`New PIN set for ${person.name}.`);
    } catch (e) {
      form.setError('root', { message: e instanceof Error ? e.message : 'Something went wrong. Try again.' });
    }
  });

  return (
    <Dialog open={person !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent>
        <DialogTitle>New PIN for {person?.name}</DialogTitle>
        <DialogDescription>The old PIN stops working straight away. This also unlocks them after wrong PINs.</DialogDescription>
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          <Field label="New PIN" hint="4 digits" error={errors.pin?.message} required>
            {(c) => <Input {...c} {...pinFields} {...form.register('pin')} />}
          </Field>
          {errors.root && <p className="text-danger">{errors.root.message}</p>}
          <DialogFooter>
            <Button type="submit" variant="primary" busy={isSubmitting}>
              Set PIN
            </Button>
            <Button onClick={close}>Cancel</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
