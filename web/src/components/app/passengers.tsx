'use client';

import { useState } from 'react';
import { CopyIcon, PencilSimpleIcon, TrashIcon, UserPlusIcon } from '@phosphor-icons/react';
import { fmt } from '@/i18n/config';
import { useT } from '@/i18n/context';
import { bnDigits } from '@/data/trains-bn';
import { useApp } from '@/store/app';
import { usePassengers, type Passenger } from '@/store/passengers';
import { useToasts } from '@/store/toasts';
import { Alert, Empty, PageHead, PageSkeleton, Panel } from '../ui/bits';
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
    <>
      <PageHead title={t.passengers.title} lead={t.passengers.lead}>{!!list.length && add}</PageHead>
      {status === 'failed' && <Alert tone="bad" className="mb-4">{t.passengers.vaultError}</Alert>}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        {list.length ? (
          <ul className="grid gap-4 xl:grid-cols-2">
            {list.map((p) => (
              <li key={p.id} className="flex flex-col rounded-panel border bg-surface">
                <div className="flex grow items-start gap-4 p-5">
                  <span aria-hidden className="display grid size-12 shrink-0 place-items-center rounded-control bg-tint text-xl text-tint-ink">{[...p.name.trim()][0]}</span>
                  <div className="min-w-0"><p className="text-lg leading-tight font-semibold [overflow-wrap:anywhere]">{p.name}</p><p className="mt-1 text-sm text-soft">{[t.passengers[p.kind], p.gender && t.passengers[p.gender]].filter(Boolean).join(', ')}</p></div>
                </div>
                {(p.phone || p.nid) && <dl className="border-t px-5 py-2.5 text-sm">{([['phone', t.passengers.phone], ['nid', t.passengers.nid]] as const).map(([k, name]) => p[k] && <div key={k} className="flex justify-between gap-4 py-1"><dt className="text-soft">{name}</dt><dd className="figure shrink-0">{tail(p[k])}</dd></div>)}</dl>}
                <div className="flex items-center justify-end gap-1 border-t px-3 py-1.5">
                  {p.nid && <Button look="plain" size="sm" className="mr-auto" aria-label={`${t.passengers.copyNid}: ${p.name}`} icon={<CopyIcon size={16} aria-hidden />} onClick={async () => { await navigator.clipboard.writeText(p.nid); show({ tone: 'good', title: t.passengers.copied }); }}>{t.passengers.copyNid}</Button>}
                  <IconButton label={`${t.common.edit}: ${p.name}`} onClick={() => setForm({ open: true, editing: p })}><PencilSimpleIcon size={18} /></IconButton>
                  <IconButton label={`${t.common.remove}: ${p.name}`} onClick={() => setGoing(p)}><TrashIcon size={18} /></IconButton>
                </div>
              </li>
            ))}
          </ul>
        ) : <Empty title={t.passengers.empty} body={t.passengers.emptyBody}>{add}</Empty>}
        <Panel id="who" flush title={t.passengers.privacyTitle}><dl className="divide-y px-5 text-sm">{([[t.passengers.name, t.passengers.privacyName], [t.passengers.phone, t.passengers.privacyPhone], [t.passengers.nid, t.passengers.privacyNid]] as const).map(([k, v]) => <div key={k} className="py-3"><dt className="font-medium">{k}</dt><dd className="text-soft">{v}</dd></div>)}</dl></Panel>
      </div>

      <PassengerForm open={form.open} editing={form.editing} onClose={() => setForm({ ...form, open: false })} />
      <Dialog open={!!going} onClose={() => setGoing(null)} title={fmt(t.passengers.removeSure, { name: going?.name ?? '' })}
        footer={<><Button look="quiet" onClick={() => setGoing(null)}>{t.common.cancel}</Button><Button look="danger" onClick={async () => {
          const gone = going!;
          await remove(gone.id);
          setCompanions(companions.filter((id) => id !== gone.id));
          setGoing(null);
          show({ tone: 'info', title: fmt(t.passengers.removed, { name: gone.name }), action: { label: t.passengers.undo, run: () => void save(gone) } });
        }}>{t.common.remove}</Button></>}><p className="text-soft">{t.passengers.removeBody}</p></Dialog>
    </>
  );
}
