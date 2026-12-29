'use client';

import { useMemo } from 'react';
import type { BookingSettings, Way } from '@/engine/types';
import { Railway } from '@/engine/vendor/railway';
import { RAILWAY_DATA } from '@/engine/vendor/railway-data';
import { fmt } from '@/i18n/config';
import { useT } from '@/i18n/context';
import { engineText } from '@/i18n/engine-text';
import { stationName, trainName } from '@/lib/railway';
import { clock, dateShort, number, taka, timeOf } from '@/lib/time';
import { useApp } from '@/store/app';
import { useEngine } from '@/store/engine';
import { Alert, Panel, SourceTag } from '../ui/bits';
import { Button } from '../ui/button';
import { useAct } from './use-act';

/** Longer tickets and joined tickets on the same trains, once the direct one is sold out. */
export function Ways({ trip, early, className }: { trip: BookingSettings; early: boolean; className?: string }) {
  const { t, locale } = useT();
  const { engine, state } = useEngine();
  const setTrip = useApp((s) => s.setTrip);
  const { act, busy, problem } = useAct();
  const job = state?.ways;
  const found = useMemo(() => (job?.trip && job.results ? Railway.rankWays(RAILWAY_DATA, job.trip, job.results) : []), [job]);
  if (!engine?.findWays) return null;
  const reading = job?.status === 'reading';

  const title = (w: Way) => {
    const [a, b] = w.legs;
    if (w.kind === 'direct') return t.booking.wayDirect;
    if (w.kind === 'split') return fmt(t.booking.waySplit, { stop: stationName(locale, a.to) });
    return job!.trip!.from !== a.from ? fmt(t.booking.wayLongerFrom, { start: stationName(locale, a.from), stop: stationName(locale, job!.trip!.from) }) : fmt(t.booking.wayLongerTo, { end: stationName(locale, (b ?? a).to), stop: stationName(locale, job!.trip!.to) });
  };
  return (
    <Panel id="ways" className={className} title={t.booking.waysTitle}>
      <p className="max-w-[60ch] text-sm text-soft">{t.booking.waysBody}</p>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        {reading ? <><p role="status">{engineText(locale, job?.message)}</p><Button look="quiet" size="sm" onClick={() => act(() => engine.cancelWays?.())}>{t.booking.stop}</Button></>
          : <Button look="quiet" disabled={busy || early} onClick={() => act(() => engine.findWays!(trip))}>{t.booking.waysFind}</Button>}
        {early && <p className="text-sm text-soft">{t.booking.waysOnSale}</p>}
      </div>
      {(problem || (job?.status === 'stopped' && job.message)) && <Alert tone="bad" className="mt-4">{problem || engineText(locale, job?.message)}</Alert>}
      {job?.status === 'done' && !found.length && <p className="mt-4">{t.booking.waysNone}</p>}
      {!!found.length && <><p className="mt-6"><SourceTag kind="live" />{job?.checkedAt ? <span className="ml-3 text-sm text-soft">{fmt(t.source.saved, { time: timeOf(locale, job.checkedAt) })}</span> : null}</p>
        <ul className="mt-2 -mx-5 divide-y border-t">{found.slice(0, 8).map((w) => (
          <li key={JSON.stringify(w.legs)} className="px-5 py-4 last:pb-0"><p className="font-medium">{title(w)}</p><p className="text-sm text-soft">{trainName(locale, w.name)}. {fmt(t.booking.each, { fare: taka(locale, w.fare) })}</p>
            <ul className="mt-3 space-y-2">{w.legs.map((l) => (
              <li key={l.from + l.cls} className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm"><span className="grow">{stationName(locale, l.from)} {t.common.to} {stationName(locale, l.to)}, {dateShort(locale, l.date)}, {clock(locale, l.departs)}, {l.cls}, {fmt(t.booking.left, { n: number(locale, l.available) })}</span>
                <Button size="sm" look="quiet" onClick={() => { setTrip({ from: l.from, to: l.to, date: l.date, trains: [w.number], classes: [l.cls], wanted: [] }); scrollTo({ top: 0, behavior: 'smooth' }); }}>{t.booking.waysUse}</Button></li>
            ))}</ul></li>
        ))}</ul></>}
    </Panel>
  );
}
