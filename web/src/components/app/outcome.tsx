'use client';

import { useState } from 'react';
import { useT } from '@/i18n/context';
import { useApp, type AttemptRecord } from '@/store/app';
import { Button } from '../ui/button';
import { Field } from '../ui/field';

/** Only the person who paid knows that they did, so they say so here. */
export function Outcome({ record, onDone }: { record: AttemptRecord; onDone?: () => void }) {
  const { t } = useT();
  const mark = useApp((s) => s.markOutcome);
  const [paying, setPaying] = useState(record.outcome === 'paid');
  const [reference, setReference] = useState(record.reference);
  const finish = (outcome: AttemptRecord['outcome'], ref = '') => { mark(record.id, outcome, ref); setPaying(false); onDone?.(); };
  return (
    <section>
      <h3 className="text-lg font-semibold">{t.booking.didYouPay}</h3>
      {paying ? (
        <form className="mt-3 flex max-w-md flex-col gap-3" onSubmit={(e) => { e.preventDefault(); finish('paid', reference.trim().slice(0, 40)); }}>
          <Field label={t.booking.reference} note={t.common.optional} hint={t.booking.referenceHint} value={reference} maxLength={40} autoComplete="off" onChange={(e) => setReference(e.target.value)} />
          <div className="flex gap-2.5"><Button type="submit">{t.common.save}</Button><Button look="quiet" onClick={() => setPaying(false)}>{t.common.back}</Button></div>
        </form>
      ) : <div className="mt-3 flex flex-wrap gap-2.5"><Button look="quiet" onClick={() => setPaying(true)}>{t.booking.paid}</Button><Button look="quiet" onClick={() => finish('not-paid')}>{t.booking.notPaid}</Button></div>}
    </section>
  );
}
