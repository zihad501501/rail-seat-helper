'use client';

import { useState } from 'react';
import { ArrowsDownUpIcon } from '@phosphor-icons/react';
import { SeatCore } from '@/engine/vendor/core';
import { fmt } from '@/i18n/config';
import { useT } from '@/i18n/context';
import { useLoaded, useNow } from '@/lib/hooks';
import { destinations } from '@/lib/railway';
import { clock, dateShort, number, weekdayOf } from '@/lib/time';
import { tripProblems } from '@/lib/trip';
import { useApp } from '@/store/app';
import { usePassengers } from '@/store/passengers';
import { DateStrip } from '../trip/date-strip';
import { StationPicker } from '../trip/station-picker';
import { ClassPicker, toggle, TrainList } from '../trip/train-list';
import { TrainGraph } from '../graph/train-graph';
import { Alert, PageHead, PageSkeleton, Panel, Route, SourceTag } from '../ui/bits';
import { Button, ButtonLink } from '../ui/button';
import { Check, Field, Segments } from '../ui/field';
import { PassengerForm } from './passenger-form';

/** When the western and eastern routes usually open. */
const USUAL_TIMES = ['08:00', '14:00'];

export function TripPage() {
  const { t, locale, href } = useT();
  const loaded = useLoaded();
  const now = useNow(60_000);
  const { trip, setTrip, companions, setCompanions } = useApp();
  const passengers = usePassengers((s) => s.list);
  const [adding, setAdding] = useState(false);
  const [pickTime, setPickTime] = useState(false);
  const [active, setActive] = useState('');
  if (!loaded || now === null) return <PageSkeleton />;
  const otherTime = pickTime || !USUAL_TIMES.includes(trip.openTime);
  const problems = tripProblems(trip, now);
  const wrongWay = !!(trip.from && trip.to && trip.from !== trip.to && !destinations(trip.from).includes(trip.to));
  const room = trip.seats - 1;

  const hint = 'mb-3 text-sm text-soft';

  return (
    <>
      <PageHead title={t.trip.title} lead={t.trip.lead} />
      <div className="grid items-start gap-4 lg:grid-cols-[22.5rem_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <Panel id="route" title={t.trip.route}>
            <div className="space-y-3">
              <StationPicker label={t.trip.from} value={trip.from} onChange={(from) => setTrip({ from })} />
              <div className="relative">
                <button type="button" aria-label={t.trip.swap} title={t.trip.swap} onClick={() => setTrip({ from: trip.to, to: trip.from })} className="absolute -top-1.5 right-0 z-10 grid size-8 place-items-center rounded-control border bg-raised text-soft transition-transform duration-200 hover:text-ink active:rotate-180"><ArrowsDownUpIcon size={17} /></button>
                <StationPicker label={t.trip.to} value={trip.to} onChange={(to) => setTrip({ to })} />
              </div>
              {wrongWay && <Alert tone="warn">{t.problems.noRoute}</Alert>}
            </div>
          </Panel>
          <Panel id="date" title={t.trip.date}>
            <DateStrip value={trip.date} openTime={trip.openTime} onChange={(date) => setTrip({ date })} />
            <div className="mt-5 border-t pt-4">
              <h3 className="mb-2 text-sm font-medium">{t.trip.openTime}</h3>
              <Segments label={t.trip.openTime} value={otherTime ? '' : trip.openTime} onChange={(time) => { setPickTime(!time); if (time) setTrip({ openTime: time }); }}
                options={[...USUAL_TIMES.map((time) => ({ value: time, label: clock(locale, time) })), { value: '', label: t.trip.otherTime }]} />
              {otherTime && <Field label={t.trip.otherTime} type="time" value={trip.openTime} onChange={(e) => setTrip({ openTime: e.target.value })} className="nums mt-3 [&_input]:!w-40" />}
              <p className="mt-2 text-xs text-soft">{t.trip.openTimeHint}</p>
            </div>
          </Panel>
          <Panel id="count" title={t.trip.seats}>
            <p className={hint}>{fmt(t.trip.seatsHint, { n: number(locale, SeatCore.MAX_SEATS) })}</p>
            <Segments label={t.trip.seats} value={trip.seats} onChange={(seats) => setTrip({ seats })} options={Array.from({ length: SeatCore.MAX_SEATS }, (_, i) => ({ value: i + 1, label: <span className="figure text-base">{number(locale, i + 1)}</span> }))} />
            <div className="mt-3">
              <Check label={t.trip.fewer} checked={trip.allowFewer} onChange={(allowFewer) => setTrip({ allowFewer })} />
              <Check label={t.trip.windowSeat} checked={trip.window} onChange={(window) => setTrip({ window })} />
            </div>
            {room > 0 && (
              <div className="mt-4 border-t pt-4">
                <h3 className="text-sm font-medium">{t.trip.people}</h3><p className={hint}>{t.trip.peopleHint}</p>
                {passengers.length ? passengers.map((p) => (
                  <Check key={p.id} label={p.name} checked={companions.includes(p.id)} disabled={!companions.includes(p.id) && companions.length >= room} onChange={() => setCompanions(toggle(companions, p.id))} />
                )) : <p className="text-sm text-soft">{t.trip.peopleNone}</p>}
                {companions.length >= room && passengers.length > room && <p className="mt-1 text-sm text-soft">{fmt(t.trip.peopleTooMany, { n: number(locale, room) })}</p>}
                <Button look="quiet" size="sm" className="mt-3" onClick={() => setAdding(true)}>{t.trip.peopleAdd}</Button>
              </div>
            )}
          </Panel>
        </div>

        <div className="min-w-0 space-y-4">
          <Panel id="trains" flush title={t.trip.trains} side={trip.from && trip.to ? <SourceTag kind="timetable" /> : undefined}>
            {trip.from && trip.to && !wrongWay && <div className="border-b p-5"><TrainGraph from={trip.from} to={trip.to} weekday={trip.date ? weekdayOf(trip.date) : undefined} chosen={trip.trains} active={active} onActive={setActive} className="h-64 sm:h-80" /></div>}
            <p className="border-b px-5 py-3 text-sm text-soft">{t.trip.trainsHint}</p>
            <TrainList from={trip.from} to={trip.to} date={trip.date} chosen={trip.trains} onChange={(trains) => setTrip({ trains })} active={active} onActive={setActive} />
          </Panel>
          <Panel id="classes" flush title={t.trip.classes} side={<span className="text-sm text-soft">{t.trip.classesHint}</span>}>
            <div className="overflow-hidden rounded-b-panel"><ClassPicker classes={SeatCore.CLASSES} chosen={trip.classes} onChange={(classes) => setTrip({ classes })} /></div>
          </Panel>
          <Panel id="options" title={t.trip.options}>
            <div className="grid gap-x-8 md:grid-cols-2">
              <Check label={t.trip.autoContinue} hint={t.trip.autoContinueHint} checked={trip.autoContinue} onChange={(autoContinue) => setTrip({ autoContinue })} />
              <Check label={t.trip.notify} checked={trip.notifyOnPayment} onChange={(notifyOnPayment) => setTrip({ notifyOnPayment })} />
            </div>
          </Panel>
        </div>
      </div>

      <aside aria-labelledby="summary" className="on-deep z-20 mt-4 flex flex-wrap items-center gap-x-8 gap-y-4 rounded-panel bg-deep px-5 py-4 text-deep-ink shadow-high lg:sticky lg:bottom-4 dark:border dark:border-deep-line">
        <h2 id="summary" className="sr-only">{t.trip.summary}</h2>
        {trip.from && <Route from={trip.from} to={trip.to} size="sm" />}
        {!problems.length && <p className="text-sm text-deep-soft">{[trip.date && dateShort(locale, trip.date), trip.classes.join(', '), trip.wanted.join(', ') || t.trip.bestTogether].filter(Boolean).join(', ')}</p>}
        {problems.length > 0 && <div className="flex min-w-0 grow basis-60 flex-wrap gap-x-3 text-sm"><p className="font-medium">{t.trip.problems}</p><ul className="flex flex-wrap gap-x-3 text-deep-soft">{problems.map((p) => <li key={p}>{t.problems[p]}</li>)}</ul></div>}
        <div className="flex flex-wrap gap-2.5 lg:ml-auto"><ButtonLink href={href('/app/booking')} look="ghost">{t.trip.toBooking}</ButtonLink><ButtonLink href={href('/app/seats')} look="light">{t.trip.next}</ButtonLink></div>
      </aside>
      <PassengerForm open={adding} onClose={() => setAdding(false)} onSaved={(p) => { if (companions.length < room) setCompanions([...companions, p.id]); }} />
    </>
  );
}
