import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { formatMobile, karigarSchema, type KarigarInput } from '@jcoms/domain';
import { Pencil, Plus, UserMinus } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { EmptyState, PageHeader, Section } from '@/components/jcoms/layout';
import { Button } from '@/components/ui/button';
import { Confirm } from '@/components/ui/confirm';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { toast } from '@/components/ui/toaster';
import { api, ApiError } from '@/lib/api';
import { orderKeys, useKarigars, type Karigar } from '@/lib/orders';
import { newSaveKey } from '@/lib/random-id';
import { useSaveKey } from '@/lib/save-key';

/**
 * Karigars (KAR-1): name and phone. Everyone sees the list; only the owner adds, changes or
 * removes (AUTH-3: staff don't see those buttons). A name opens what they have now (KAR-2).
 */
export function KarigarsScreen({ isOwner }: { isOwner: boolean }) {
  const queryClient = useQueryClient();
  const karigars = useKarigars();
  const [editing, setEditing] = useState<Karigar | 'new' | null>(null);
  const [removing, setRemoving] = useState<{ karigar: Karigar; key: string } | null>(null);
  const changed = () => void queryClient.invalidateQueries({ queryKey: orderKeys.karigars });

  const remove = useMutation({
    mutationFn: ({ karigar, key }: { karigar: Karigar; key: string }) => api<void>('DELETE', `/karigars/${karigar.id}`, undefined, { saveKey: key }),
    onSuccess: (_, { karigar }) => {
      changed();
      toast(`${karigar.name} removed. Orders they had keep their name.`);
    },
    onError: (e) => toast(e.message),
  });

  return (
    <>
      <PageHeader
        title="Karigars"
        action={
          isOwner && (
            <Button onClick={() => setEditing('new')}>
              <Plus aria-hidden strokeWidth={1.5} />
              Add karigar
            </Button>
          )
        }
      />
      <Section title="On the list">
        {karigars.isError ? (
          <EmptyState>{karigars.error.message}</EmptyState>
        ) : karigars.data?.length === 0 ? (
          <EmptyState>{isOwner ? 'No karigars yet. Add the ones you send work to.' : 'No karigars yet. The owner adds them here.'}</EmptyState>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Name</Th>
                <Th>Phone</Th>
                {isOwner && (
                  <Th>
                    <span className="sr-only">Actions</span>
                  </Th>
                )}
              </tr>
            </thead>
            <tbody>
              {karigars.data?.map((k) => (
                <Tr key={k.id}>
                  <Td>
                    <a href={`#karigars/${k.id}`} className="font-semibold text-ink underline underline-offset-2 hover:text-brand-ink">
                      {k.name}
                    </a>
                  </Td>
                  <Td className="tabular-nums">{k.phone ? formatMobile(k.phone) : <span className="text-ink-2">—</span>}</Td>
                  {isOwner && (
                    <Td className="text-right whitespace-nowrap">
                      <Button variant="quiet" onClick={() => setEditing(k)}>
                        <Pencil aria-hidden strokeWidth={1.5} />
                        Change<span className="sr-only"> {k.name}</span>
                      </Button>
                      <Button variant="quiet" className="text-danger" onClick={() => setRemoving({ karigar: k, key: newSaveKey() })}>
                        <UserMinus aria-hidden strokeWidth={1.5} />
                        Remove<span className="sr-only"> {k.name}</span>
                      </Button>
                    </Td>
                  )}
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Section>

      {isOwner && <KarigarDialog editing={editing} onClose={() => setEditing(null)} onSaved={changed} />}
      <Confirm
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={`Remove ${removing?.karigar.name ?? ''}?`}
        description="They can't be picked for new orders any more. Orders they have now keep their name."
        confirmLabel="Yes, remove"
        keepLabel="Keep them"
        danger
        onConfirm={() => removing && remove.mutate(removing)}
      />
    </>
  );
}

function KarigarDialog({ editing, onClose, onSaved }: { editing: Karigar | 'new' | null; onClose: () => void; onSaved: () => void }) {
  const form = useForm<KarigarInput, unknown, z.output<typeof karigarSchema>>({ resolver: zodResolver(karigarSchema), values: valuesFor(editing) });
  const { errors, isSubmitting } = form.formState;
  const saveKey = useSaveKey();
  const isNew = editing === 'new';

  const close = () => {
    form.reset();
    saveKey.renew();
    onClose();
  };

  const onSubmit = form.handleSubmit(async (input) => {
    if (!editing) return;
    try {
      const { karigar } = await api<{ karigar: Karigar }>(isNew ? 'POST' : 'PUT', isNew ? '/karigars' : `/karigars/${editing.id}`, input, { saveKey: saveKey.key });
      onSaved();
      close();
      toast(isNew ? `${karigar.name} added.` : `${karigar.name} saved.`);
    } catch (e) {
      const field = e instanceof ApiError && Array.isArray(e.details.path) ? (e.details.path[0] as 'name' | 'phone') : 'root';
      form.setError(field, { message: e instanceof Error ? e.message : 'Something went wrong. Try again.' });
    }
  });

  return (
    <Dialog open={editing !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent>
        <DialogTitle>{isNew ? 'Add karigar' : 'Change karigar'}</DialogTitle>
        <DialogDescription>Staff pick them when an order goes out for making.</DialogDescription>
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          <Field label="Name" hint="Add a surname or place if two have the same name" error={errors.name?.message} required>
            {(c) => <Input {...c} {...form.register('name')} autoComplete="off" />}
          </Field>
          <Field label="Phone (optional)" error={errors.phone?.message}>
            {(c) => <Input {...c} {...form.register('phone')} type="tel" inputMode="tel" autoComplete="off" />}
          </Field>
          {errors.root && <p className="text-danger">{errors.root.message}</p>}
          <DialogFooter>
            <Button type="submit" variant="primary" busy={isSubmitting}>
              {isNew ? 'Add karigar' : 'Save'}
            </Button>
            <Button onClick={close}>Back without saving</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const valuesFor = (editing: Karigar | 'new' | null): KarigarInput =>
  editing && editing !== 'new' ? { name: editing.name, phone: editing.phone ? formatMobile(editing.phone) : '' } : { name: '', phone: '' };
