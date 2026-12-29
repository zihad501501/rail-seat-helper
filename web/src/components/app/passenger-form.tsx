'use client';

import { useId, useState } from 'react';
import { fmt } from '@/i18n/config';
import { useT } from '@/i18n/context';
import { checkPassenger, usePassengers, type Passenger } from '@/store/passengers';
import { useToasts } from '@/store/toasts';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Field, Segments } from '../ui/field';

const blank = (): Passenger => ({ id: crypto.randomUUID(), name: '', kind: 'adult', gender: '', phone: '', nid: '' });

export function PassengerForm({ open, onClose, editing, onSaved }: { open: boolean; onClose: () => void; editing?: Passenger; onSaved?: (p: Passenger) => void }) {
  const { t } = useT();
  const id = useId();
  return (
    <Dialog open={open} onClose={onClose} title={editing ? t.passengers.editTitle : t.passengers.add}
      footer={<><Button look="quiet" onClick={onClose}>{t.common.cancel}</Button><Button type="submit" form={id}>{t.common.save}</Button></>}>
      <Form id={id} start={editing} onDone={(p) => { onSaved?.(p); onClose(); }} />
    </Dialog>
  );
}

function Form({ id, start, onDone }: { id: string; start?: Passenger; onDone: (p: Passenger) => void }) {
  const { t } = useT();
  const save = usePassengers((s) => s.save);
  const show = useToasts((s) => s.show);
  const [p, setP] = useState<Passenger>(() => start ?? blank());
  const [tried, setTried] = useState(false);
  const [failed, setFailed] = useState(false);
  const problems = tried ? checkPassenger(p) : {};
  const say = (key?: keyof typeof t.passengers) => (key ? t.passengers[key] : undefined);
  const set = (patch: Partial<Passenger>) => setP({ ...p, ...patch });

  return (
    <form id={id} noValidate className="space-y-5 pt-2" onSubmit={async (e) => {
      e.preventDefault();
      setTried(true);
      const first = Object.keys(checkPassenger(p))[0];
      if (first) { (e.currentTarget.elements.namedItem(first) as HTMLElement | null)?.focus(); return; }
      try { await save(p); } catch { setFailed(true); return; }
      show({ tone: 'good', title: fmt(t.passengers.saved, { name: p.name.trim() }) });
      onDone(p);
    }}>
      <Field name="name" label={t.passengers.name} hint={t.passengers.nameHint} value={p.name} onChange={(e) => set({ name: e.target.value })} error={say(problems.name)} autoComplete="off" required />
      <Segments label={t.passengers.kind} value={p.kind} onChange={(kind) => set({ kind })} options={[{ value: 'adult', label: t.passengers.adult }, { value: 'child', label: t.passengers.child }]} />
      <Field name="phone" label={t.passengers.phone} note={t.common.optional} inputMode="tel" value={p.phone} onChange={(e) => set({ phone: e.target.value })} error={say(problems.phone)} autoComplete="off" />
      <Field name="nid" label={t.passengers.nid} note={t.common.optional} inputMode="numeric" value={p.nid} onChange={(e) => set({ nid: e.target.value })} error={say(problems.nid)} autoComplete="off" />
      <div><p className="mb-1.5 text-sm font-medium">{t.passengers.gender} <span className="font-normal text-soft">({t.common.optional})</span></p>
        <Segments label={t.passengers.gender} value={p.gender} onChange={(gender) => set({ gender })} options={(['female', 'male', 'other'] as const).map((g) => ({ value: g as Passenger['gender'], label: t.passengers[g] }))} /></div>
      <p className="text-sm text-soft">{t.passengers.onlyName}</p>
      {failed && <p role="alert" className="text-sm text-bad">{t.passengers.vaultError}</p>}
    </form>
  );
}
