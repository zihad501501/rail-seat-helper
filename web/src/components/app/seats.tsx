'use client';

import { useState } from 'react';
import { ArrowsClockwiseIcon, XIcon } from '@phosphor-icons/react';
import { SeatCore } from '@/engine/vendor/core';
import { fmt } from '@/i18n/config';
import { useT } from '@/i18n/context';
import { engineText } from '@/i18n/engine-text';
import { cx } from '@/lib/cx';
import { useLoaded } from '@/lib/hooks';
import { trainByNumber, trainName } from '@/lib/railway';
import { number, timeOf } from '@/lib/time';
import { useApp } from '@/store/app';
import { useEngine } from '@/store/engine';
import { CoachMap, Consist, SeatLegend } from '../seats/coach-map';
import { toggle } from '../trip/train-list';
import { Alert, Empty, PageHead, PageSkeleton, SourceTag } from '../ui/bits';
import { Button, ButtonLink } from '../ui/button';
import { inputClass } from '../ui/field';
import { useAct } from './use-act';

export function SeatsPage() {
  const { t, locale, href } = useT();
  const loaded = useLoaded();
  const { trip, setTrip } = useApp();
  const { engine, state, settled } = useEngine();
  const { act, busy, problem } = useAct();
  const [coach, setCoach] = useState('');
  const [typed, setTyped] = useState('');
  if (!loaded || !settled) return <PageSkeleton />;

  const [train] = trip.trains;
  const [cls] = trip.classes;
  if (!train || !cls || !trip.from || !trip.to || !trip.date) {
    return <><PageHead title={t.seats.title} /><Empty title={t.seats.needTrain} body={t.seats.needTrainBody}><ButtonLink href={href('/app/trip')}>{t.seats.goTrip}</ButtonLink></Empty></>;
  }
  const map = state?.seatMaps[`${train}|${cls}`];
  const coaches = map ? map.all.filter((c) => map.coaches[c]) : [];
  const shown = coaches.includes(coach) ? coach : coaches.find((c) => trip.wanted.some((w) => w.startsWith(`${c}-`))) ?? coaches[0];
  // Bookings belong to one trip. For any other, only the layout is true.
  const bookedIn = (c: string) => { const b = map?.booked[c]; return b && b.trip === SeatCore.tripKey(trip) ? b : null; };
  const booked = shown ? bookedIn(shown) : null;
  const reading = state?.plan.status === 'reading';
  const failed = state?.plan.status === 'stopped' && state.plan.message;
  const canRead = !!state && !(engine?.kind === 'agent' && state.source === 'live');
  const spare = trip.wanted.length - trip.seats;
  const press = (seat: string) => setTrip({ wanted: toggle(trip.wanted, seat) });
  const read = () => act(() => engine!.readPlan(trip));

  const chosenLook = (i: number) => (i < trip.seats ? 'bg-brand text-brand-ink' : 'border-[1.5px] border-dashed border-brand bg-tint text-tint-ink');

  return (
    <>
      <PageHead title={t.seats.title} lead={t.seats.lead}>
        <p className="text-right text-sm max-sm:text-left"><span className="block text-base font-semibold">{trainName(locale, trainByNumber(train)?.name ?? train)}</span><span className="text-soft">{cls}, {t.classes[cls]}</span></p>
      </PageHead>
      {(problem || failed) && !reading && <Alert tone="bad" className="mb-4">{problem || engineText(locale, state?.plan.message)}</Alert>}
      {reading && state && (
        <div role="status" className="relative mb-4 flex flex-wrap items-center justify-between gap-4 overflow-hidden rounded-panel border bg-surface p-5">
          <div><p className="font-medium">{t.seats.reading}</p><p className="text-sm text-soft">{engineText(locale, state.plan.message)}</p></div><Button look="quiet" size="sm" onClick={() => act(() => engine!.cancelPlan())}>{t.seats.cancel}</Button>
          <span aria-hidden className="absolute inset-x-0 bottom-0 h-1 bg-line"><i className="block h-full w-1/3 animate-[sweep_1.4s_linear_infinite] bg-brand" /></span>
        </div>
      )}
      {!map && !reading && (
        <Empty title={t.seats.noPlan} body={canRead ? t.seats.noPlanBody : engine?.kind === 'agent' && state ? t.seats.liveClasses : t.seats.noPlanEngine}>
          {canRead ? <Button disabled={busy} onClick={read}>{t.seats.load}</Button> : !state && <ButtonLink href={href('/app/connect')}>{t.engine.connectNow}</ButtonLink>}
        </Empty>
      )}

      <div className={cx('grid items-start gap-4', map && 'xl:grid-cols-[minmax(0,1fr)_19rem]')}>
      {map && shown && (
        <section aria-label={t.seats.coaches} className={cx('min-w-0 rounded-panel border bg-surface transition-opacity', reading && 'pointer-events-none opacity-50')}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 pt-3 pb-1 sm:px-5">
            <Consist shown={shown} onShow={setCoach} coaches={coaches.map((c) => { const b = bookedIn(c); const seats = map.coaches[c].flat().filter(Boolean); return { name: c, seats: seats.length, free: b ? seats.filter((s) => !b.seats.includes(s)).length : null, mine: trip.wanted.filter((w) => w.startsWith(`${c}-`)).length }; })} />
          </div>
          <div className="p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
              <SeatLegend known={!!booked} backup={spare > 0} />
              <div className="flex flex-wrap items-center gap-3">{state && <SourceTag kind={state.source} at={booked?.at} />}{canRead && !reading && <Button look="quiet" size="sm" disabled={busy} icon={<ArrowsClockwiseIcon size={15} aria-hidden />} onClick={read}>{t.seats.refresh}</Button>}</div>
            </div>
            <CoachMap coach={shown} rows={map.coaches[shown]} booked={booked ? new Set(booked.seats) : null} wanted={trip.wanted} count={trip.seats} onToggle={press} />
            <p className="mt-2 text-sm text-soft">{state?.source === 'simulated' ? t.seats.notLive : booked ? fmt(t.seats.asOf, { time: timeOf(locale, booked.at) }) : t.seats.layoutOnly}</p>
          </div>
        </section>
      )}

      <section aria-labelledby="chosen" className={cx('grid min-w-0 gap-px overflow-hidden rounded-panel border bg-line lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_auto]', map ? 'xl:grid-cols-1' : 'mt-4')}>
        <div className="bg-surface p-5">
          <div className="flex min-h-9 items-center justify-between"><h2 id="chosen" className="text-lg">{t.seats.chosen}</h2>{!!trip.wanted.length && <Button look="plain" size="sm" onClick={() => setTrip({ wanted: [] })}>{t.seats.clear}</Button>}</div>
          {trip.wanted.length ? <ol className="mt-2 flex flex-wrap gap-2">{trip.wanted.map((s, i) => (
            <li key={s}><button type="button" onClick={() => press(s)} aria-label={`${t.common.remove}: ${s}`} className={cx('figure flex min-h-10 items-center gap-2 rounded-control px-3 text-sm font-semibold', chosenLook(i))}>{s}<XIcon size={13} aria-hidden /></button></li>
          ))}</ol> : <p className="mt-1 text-sm text-soft">{t.seats.none}</p>}
          {trip.wanted.length > 0 && spare !== 0 && <p className="mt-3 text-sm text-soft">{spare > 0 ? fmt(t.seats.backup, { n: number(locale, spare) }) : fmt(t.seats.short, { n: number(locale, -spare) })}</p>}
        </div>
        <form className="bg-surface p-5" onSubmit={(e) => { e.preventDefault(); const more = SeatCore.parseSeats(typed).filter((s) => !trip.wanted.includes(s)); if (more.length) setTrip({ wanted: [...trip.wanted, ...more] }); setTyped(''); }}>
          <label htmlFor="typed" className="mb-1.5 block text-sm font-medium">{t.seats.typed}</label>
          <div className="flex gap-2"><input id="typed" value={typed} onChange={(e) => setTyped(e.target.value)} aria-describedby="typed-hint" autoCapitalize="characters" autoComplete="off" className={inputClass()} /><Button type="submit" look="quiet" className="!min-h-11">{t.common.add}</Button></div>
          <p id="typed-hint" className="mt-1.5 text-sm text-soft">{t.seats.typedHint}</p>
        </form>
        <div className="flex items-center bg-surface p-5"><ButtonLink href={href('/app/booking')} size="lg" className="w-full">{t.trip.toBooking}</ButtonLink></div>
      </section>
      </div>
    </>
  );
}
