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
import { CoachMap, SeatLegend } from '../seats/coach-map';
import { toggle } from '../trip/train-list';
import { Empty, PageHead, PageSkeleton, SourceTag } from '../ui/bits';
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

  return (
    <>
      <PageHead title={t.seats.title} lead={t.seats.lead} />
      <div className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-3 border-b pb-5">
        <p className="mr-auto"><span className="text-lg font-semibold">{trainName(locale, trainByNumber(train)?.name ?? train)}</span> <span className="text-soft">{cls}, {t.classes[cls]}</span></p>
        {map && state && <SourceTag kind={state.source} at={booked?.at} />}
        {map && canRead && !reading && <Button look="quiet" disabled={busy} icon={<ArrowsClockwiseIcon size={17} aria-hidden />} onClick={read}>{t.seats.refresh}</Button>}
      </div>

      {reading && state && (
        <div role="status" className="mb-7 rounded-surface bg-surface p-5 shadow-lift">
          <div className="flex items-center justify-between gap-4"><div><p className="font-medium">{t.seats.reading}</p><p className="text-sm text-soft">{engineText(locale, state.plan.message)}</p></div><Button look="quiet" size="sm" onClick={() => act(() => engine!.cancelPlan())}>{t.seats.cancel}</Button></div>
          <div aria-hidden className="mt-4 h-1 overflow-hidden rounded-full bg-sunken"><i className="block h-full w-1/3 animate-[running-light_1.4s_linear_infinite] rounded-full bg-link" /></div>
        </div>
      )}
      {(problem || failed) && !reading && <p role="alert" className="mb-6 rounded-control bg-bad-tint p-4 text-bad">{problem || engineText(locale, state?.plan.message)}</p>}

      {!map && !reading && (
        <Empty title={t.seats.noPlan} body={canRead ? t.seats.noPlanBody : engine?.kind === 'agent' && state ? t.seats.liveClasses : t.seats.noPlanEngine}>
          {canRead ? <Button disabled={busy} onClick={read}>{t.seats.load}</Button> : !state && <ButtonLink href={href('/app/connect')}>{t.engine.connectNow}</ButtonLink>}
        </Empty>
      )}

      {map && shown && (
        <div className={cx('transition-opacity', reading && 'pointer-events-none opacity-50')}>
          <div role="group" aria-label={t.seats.coaches} className="thin-scroll -mx-1 mb-5 flex gap-2 overflow-x-auto px-1 py-1">
            {coaches.map((c) => {
              const b = bookedIn(c);
              const free = b ? map.coaches[c].flat().filter((s) => s && !b.seats.includes(s)).length : null;
              const mine = trip.wanted.filter((w) => w.startsWith(`${c}-`)).length;
              return (
                <button key={c} type="button" aria-pressed={c === shown} onClick={() => setCoach(c)} className={cx('relative min-w-28 shrink-0 rounded-control border px-3.5 py-2 text-left transition-colors', c === shown ? 'border-action bg-tint text-tint-ink' : 'border-line-strong/50 bg-raised hover:border-line-strong')}>
                  <span className="block font-medium">{fmt(t.seats.coach, { name: c })}</span>
                  <span className="text-sm opacity-80">{free === null ? t.seats.freeUnknown : fmt(t.seats.free, { n: number(locale, free) })}</span>
                  {mine > 0 && <span aria-hidden className="absolute top-2 right-2 size-2.5 rounded-full bg-board outline-1 outline-board-ink/40" />}
                </button>
              );
            })}
          </div>
          <CoachMap coach={shown} rows={map.coaches[shown]} booked={booked ? new Set(booked.seats) : null} wanted={trip.wanted} count={trip.seats} onToggle={press} />
          <div className="mt-4 flex flex-wrap justify-between gap-x-8 gap-y-3"><SeatLegend known={!!booked} backup={spare > 0} />
            <p className="text-sm text-soft">{state?.source === 'simulated' ? t.seats.notLive : booked ? fmt(t.seats.asOf, { time: timeOf(locale, booked.at) }) : t.seats.layoutOnly}</p></div>
        </div>
      )}

      <section aria-labelledby="chosen" className="mt-9 grid gap-x-12 gap-y-6 rounded-surface bg-surface p-6 shadow-lift lg:grid-cols-[1.4fr_1fr]">
        <div>
          <div className="flex min-h-9 items-center justify-between"><h2 id="chosen" className="text-lg">{t.seats.chosen}</h2>{!!trip.wanted.length && <Button look="plain" size="sm" onClick={() => setTrip({ wanted: [] })}>{t.seats.clear}</Button>}</div>
          {trip.wanted.length ? <ol className="mt-3 flex flex-wrap gap-2">{trip.wanted.map((s, i) => (
            <li key={s}><button type="button" onClick={() => press(s)} aria-label={`${t.common.remove}: ${s}`} className={cx('nums flex min-h-11 items-center gap-2 rounded-control px-3.5 text-sm font-medium', i < trip.seats ? 'bg-action text-action-ink' : 'border-[1.5px] border-dashed border-action bg-board-soft')}>{s}<XIcon size={14} aria-hidden /></button></li>
          ))}</ol> : <p className="mt-2 text-soft">{t.seats.none}</p>}
          {trip.wanted.length > 0 && spare !== 0 && <p className="mt-3 text-sm text-soft">{spare > 0 ? fmt(t.seats.backup, { n: number(locale, spare) }) : fmt(t.seats.short, { n: number(locale, -spare) })}</p>}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); const more = SeatCore.parseSeats(typed).filter((s) => !trip.wanted.includes(s)); if (more.length) setTrip({ wanted: [...trip.wanted, ...more] }); setTyped(''); }}>
          <label htmlFor="typed" className="mb-1.5 block text-sm font-medium">{t.seats.typed}</label>
          <div className="flex gap-2"><input id="typed" value={typed} onChange={(e) => setTyped(e.target.value)} aria-describedby="typed-hint" autoCapitalize="characters" autoComplete="off" className={inputClass()} /><Button type="submit" look="quiet" className="!min-h-12">{t.common.add}</Button></div>
          <p id="typed-hint" className="mt-1.5 text-sm text-soft">{t.seats.typedHint}</p>
        </form>
        <ButtonLink href={href('/app/booking')} className="lg:justify-self-start">{t.trip.toBooking}</ButtonLink>
      </section>
    </>
  );
}
