'use client';

import { useRouter } from 'next/navigation';
import { ArrowsLeftRightIcon } from '@phosphor-icons/react';
import { SeatCore } from '@/engine/vendor/core';
import { fmt } from '@/i18n/config';
import { useT } from '@/i18n/context';
import { useNow } from '@/lib/hooks';
import { nextDepartures, nextOpening, stationName, STATIONS, TRAIN_COUNT, trainName, trainsBetween } from '@/lib/railway';
import { clock, dateShort, number, weekdayOf } from '@/lib/time';
import { useApp } from '@/store/app';
import { selectEngine } from '@/store/engine';
import { TrainGraph } from '../graph/train-graph';
import { StationPicker } from '../trip/station-picker';
import { SourceTag } from '../ui/bits';
import { Button, ButtonLink } from '../ui/button';
import { Countdown } from '../ui/countdown';
import { WRAP } from './header';

export function PracticeButton({ look = 'quiet', size = 'lg' }: { look?: 'quiet' | 'ghost' | 'light'; size?: 'md' | 'lg' }) {
  const { t, href } = useT();
  const router = useRouter();
  const setPrefs = useApp((s) => s.setPrefs);
  return <Button look={look} size={size} onClick={() => { setPrefs({ engine: 'practice' }); selectEngine('practice'); router.push(href('/app/trip')); }}>{t.landing.tryIt}</Button>;
}

export function Hero() {
  const { t, href } = useT();
  return (
    <section className="overflow-hidden">
      <div className={`${WRAP} grid items-end gap-x-14 gap-y-6 pt-12 pb-10 sm:pt-18 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:pb-14`}>
        <h1 className="text-4xl sm:text-5xl xl:text-6xl">{t.landing.title}</h1>
        <div>
          <p className="max-w-[46ch] text-lg text-soft">{t.landing.lead}</p>
          <div className="mt-6 flex flex-wrap gap-2.5"><ButtonLink href={href('/app/trip')} size="lg">{t.landing.open}</ButtonLink><PracticeButton /></div>
        </div>
      </div>
      <Board />
    </section>
  );
}

/** The product itself, working: today's trains for any route, the next sale, and what leaves soon. */
function Board() {
  const { t, locale, href } = useT();
  const router = useRouter();
  const now = useNow(1000);
  const trip = useApp((s) => s.trip);
  const setTrip = useApp((s) => s.setTrip);
  // Until someone chooses a route, show the busiest one.
  const [from, to] = trip.from || trip.to ? [trip.from, trip.to] : ['Dhaka', 'Chattogram'];
  const next = now === null ? null : nextOpening(now);
  const today = now === null ? undefined : SeatCore.bdDate(now);
  const direct = !!from && !!to && from !== to && trainsBetween(from, to, '2026-01-01').length > 0;
  const leaving = now === null ? null : nextDepartures(from || 'Dhaka', now, 4);
  return (
    <div className={`${WRAP} max-sm:px-0`}>
      <div className="on-deep overflow-hidden bg-deep text-deep-ink sm:rounded-t-[14px] dark:border dark:border-b-0 dark:border-deep-line">
        <form className="grid items-end gap-3 border-b border-deep-line p-4 sm:p-6 md:grid-cols-[1fr_auto_1fr_auto]" onSubmit={(e) => { e.preventDefault(); setTrip({ from, to, ...(!trip.date && next && { date: next.date }) }); router.push(href('/app/trip')); }}>
          <StationPicker label={t.trip.from} value={from} onChange={(s) => setTrip({ from: s, to })} />
          <button type="button" aria-label={t.trip.swap} title={t.trip.swap} onClick={() => setTrip({ from: to, to: from })} className="grid size-11 place-items-center rounded-control border border-deep-line hover:border-deep-soft hover:bg-white/6 max-md:hidden"><ArrowsLeftRightIcon size={18} /></button>
          <StationPicker label={t.trip.to} value={to} onChange={(s) => setTrip({ from, to: s })} />
          <Button type="submit" look="light" className="!min-h-11 md:px-6">{t.landing.planThis}</Button>
        </form>
        <div className="p-4 sm:p-6">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1"><h2 className="text-xl">{t.landing.graphTitle}</h2><p className="text-sm text-deep-soft">{t.landing.graphLead}</p></div>
          {direct ? <TrainGraph deep showNow from={from} to={to} weekday={today && weekdayOf(today)} gap={0.055} className="h-[22rem] sm:h-[30rem]" /> : <p className="grid h-60 place-items-center text-center text-deep-soft">{from && to ? t.landing.graphNone : t.trip.trainsNeed}</p>}
        </div>
        <div className="grid border-t border-deep-line bg-deep-2 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,2fr)]">
          <div className="border-deep-line p-4 max-lg:border-b sm:p-6 lg:border-r">
            <p className="text-sm text-deep-soft">{next ? fmt(t.landing.openingFor, { date: dateShort(locale, next.date) }) : ' '}</p>
            <Countdown at={next?.at ?? 0} className="mt-2 text-4xl" />
            <p className="mt-3 text-xs text-deep-soft">{fmt(t.landing.openingAt, { time: clock(locale, '08:00'), other: clock(locale, '14:00') })}</p>
          </div>
          <div className="p-4 sm:p-6">
            <h2 className="font-sans text-sm font-normal tracking-normal text-deep-soft [font-stretch:100%]">{fmt(t.landing.leavingNext, { station: stationName(locale, from || 'Dhaka') })}</h2>
            <ul className="mt-2 grid gap-x-8 sm:grid-cols-2">{(leaving ?? []).map((r) => <li key={`${r.number}${r.today}`} className="flex items-baseline gap-4 border-b border-deep-line py-2.5"><span className="figure w-24 shrink-0 font-semibold whitespace-nowrap">{clock(locale, r.departs)}</span><span className="min-w-0 text-sm"><span className="font-medium">{stationName(locale, r.to)}</span> <span className="text-deep-soft">{trainName(locale, r.name)}{!r.today && `, ${t.landing.tomorrow}`}</span></span></li>)}{!leaving && <li className="h-24" />}</ul>
            <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-deep-soft"><SourceTag kind="timetable" />{fmt(t.landing.timetable, { trains: number(locale, TRAIN_COUNT), stations: number(locale, STATIONS.length) })}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
