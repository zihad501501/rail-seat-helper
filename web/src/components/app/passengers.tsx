'use client';

import { useState } from 'react';
import { CopyIcon, PencilSimpleIcon, TrashIcon, UserPlusIcon } from '@phosphor-icons/react';
import { fmt } from '@/i18n/config';
import { useT } from '@/i18n/context';
import { bnDigits } from '@/data/trains-bn';
import { useApp } from '@/store/app';
import { usePassengers, type Passenger } from '@/store/passengers';
import { useToasts } from '@/store/toasts';
import { Empty, PageHead, PageSkeleton } from '../ui/bits';
import { Button, IconButton } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { PassengerForm } from './passenger-form';

export function PassengersPage() {
  const { t, locale } = useT();
  const { list, status, remove, save } = usePassengers();
  const { companions, setCompanions } = useApp();
  const show = useToasts((s) => s.show);
  const [form, setForm] = useState<{ open: boolean; editing?: Passenger }>({ open: false });
  const [going, setGoing] = useState<Passenger | null>(null);
  if (status === 'loading') return <PageSkeleton />;

  const tail = (digits: string) => { const end = digits.slice(-3); return fmt(t.passengers.hidden, { end: locale === 'bn' ? bnDigits(end) : end }); };
  const add = <Button icon={<UserPlusIcon size={18} aria-hidden />} onClick={() => setForm({ open: true })}>{t.passengers.add}</Button>;
  return (
    <div className="max-w-3xl">
      <PageHead title={t.passengers.title} lead={t.passengers.lead}>{!!list.length && add}</PageHead>
      {status === 'failed' && <p role="alert" className="mb-6 rounded-control bg-bad-tint p-4 text-bad">{t.passengers.vaultError}</p>}
      {list.length ? (
        <ul className="divide-y border-y">
          {list.map((p) => (
            <li key={p.id} className="flex items-center gap-2 py-4">
              <div className="min-w-0 grow">
                <p className="text-lg font-medium [overflow-wrap:anywhere]">{p.name}</p>
                <p className="flex flex-wrap gap-x-5 text-sm text-soft"><span>{t.passengers[p.kind]}</span>{p.gender && <span>{t.passengers[p.gender]}</span>}{p.phone && <span>{t.passengers.phone} {tail(p.phone)}</span>}{p.nid && <span>{t.passengers.nid} {tail(p.nid)}</span>}</p>
              </div>
              {p.nid && <IconButton label={`${t.passengers.copyNid}: ${p.name}`} onClick={async () => { await navigator.clipboard.writeText(p.nid); show({ tone: 'good', title: t.passengers.copied }); }}><CopyIcon size={19} /></IconButton>}
              <IconButton label={`${t.common.edit}: ${p.name}`} onClick={() => setForm({ open: true, editing: p })}><PencilSimpleIcon size={19} /></IconButton>
              <IconButton label={`${t.common.remove}: ${p.name}`} onClick={() => setGoing(p)}><TrashIcon size={19} /></IconButton>
            </li>
          ))}
        </ul>
      ) : <Empty title={t.passengers.empty} body={t.passengers.emptyBody}>{add}</Empty>}
      <p className="mt-6 text-sm text-soft">{t.passengers.onlyName}</p>

      <PassengerForm open={form.open} editing={form.editing} onClose={() => setForm({ ...form, open: false })} />
      <Dialog open={!!going} onClose={() => setGoing(null)} title={fmt(t.passengers.removeSure, { name: going?.name ?? '' })}
        footer={<><Button look="quiet" onClick={() => setGoing(null)}>{t.common.cancel}</Button><Button look="danger" onClick={async () => {
          const gone = going!;
          await remove(gone.id);
          setCompanions(companions.filter((id) => id !== gone.id));
          setGoing(null);
          show({ tone: 'info', title: fmt(t.passengers.removed, { name: gone.name }), action: { label: t.passengers.undo, run: () => void save(gone) } });
        }}>{t.common.remove}</Button></>}><p className="text-soft">{t.passengers.removeBody}</p></Dialog>
    </div>
  );
}
