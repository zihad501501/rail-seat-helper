'use client';

import { useState, type ReactNode } from 'react';
import { ArrowsDownUpIcon, WarningIcon } from '@phosphor-icons/react';
import { SeatCore } from '@/engine/vendor/core';
import { fmt } from '@/i18n/config';
import { useT } from '@/i18n/context';
import { useLoaded, useNow } from '@/lib/hooks';
import { destinations } from '@/lib/railway';
import { clock, number } from '@/lib/time';
import { tripProblems } from '@/lib/trip';
import { useApp } from '@/store/app';
import { usePassengers } from '@/store/passengers';
import { DateStrip } from '../trip/date-strip';
import { StationPicker } from '../trip/station-picker';
import { ClassPicker, toggle, TrainList } from '../trip/train-list';
import { Nameboard, PageHead, PageSkeleton, SourceTag } from '../ui/bits';
import { Button, ButtonLink } from '../ui/button';
import { Check, Field, Segments } from '../ui/field';
import { PassengerForm } from './passenger-form';
import { OpeningClock, Route, TripFacts } from './trip-card';

function Part({ title, hint, tag, children }: { title: string; hint?: string; tag?: ReactNode; children: ReactNode }) {
  return (
    <section className="border-t pt-6 first:border-0 first:pt-0">
      <div className="mb-3.5"><div className="flex flex-wrap items-center gap-x-4 gap-y-1"><h2 className="text-lg">{title}</h2>{tag}</div>{hint && <p className="text-sm text-soft">{hint}</p>}</div>
      {children}
    </section>
  );
}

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
  if (!loaded || now === null) return <PageSkeleton />;
  const otherTime = pickTime || !USUAL_TIMES.includes(trip.openTime);
  const problems = tripProblems(trip, now);
  const wrongWay = !!(trip.from && trip.to && trip.from !== trip.to && !destinations(trip.from).includes(trip.to));
  const room = trip.seats - 1;

  return (
    <>
      <PageHead title={t.trip.title} lead={t.trip.lead} />
      <div className="grid gap-10 lg:grid-cols-[1.75fr_1fr]">
        <div className="min-w-0 space-y-8">
          <div className="grid items-end gap-3 sm:grid-cols-[1fr_auto_1fr]">
            <StationPicker label={t.trip.from} value={trip.from} onChange={(from) => setTrip({ from })} />
            <button type="button" aria-label={t.trip.swap} title={t.trip.swap} onClick={() => setTrip({ from: trip.to, to: trip.from })} className="mx-auto grid size-12 place-items-center rounded-full border border-line-strong/60 bg-raised transition-transform duration-200 hover:bg-sunken active:rotate-180 sm:-rotate-90 sm:active:rotate-90"><ArrowsDownUpIcon size={20} /></button>
            <StationPicker label={t.trip.to} value={trip.to} onChange={(to) => setTrip({ to })} />
          </div>
          <Part title={t.trip.date} hint={t.trip.dateHint}>
            <DateStrip value={trip.date} openTime={trip.openTime} onChange={(date) => setTrip({ date })} />
            <div className="mt-6 max-w-md">
              <h3 className="mb-1.5 text-sm font-medium">{t.trip.openTime}</h3>
              <Segments label={t.trip.openTime} value={otherTime ? '' : trip.openTime} onChange={(time) => { setPickTime(!time); if (time) setTrip({ openTime: time }); }}
                options={[...USUAL_TIMES.map((time) => ({ value: time, label: clock(locale, time) })), { value: '', label: t.trip.otherTime }]} />
              {otherTime && <Field label={t.trip.otherTime} type="time" value={trip.openTime} onChange={(e) => setTrip({ openTime: e.target.value })} className="nums mt-3 [&_input]:!w-40" />}
              <p className="mt-2 text-sm text-soft">{t.trip.openTimeHint}</p>
            </div>
          </Part>
          <Part title={t.trip.trains} hint={t.trip.trainsHint} tag={trip.from && trip.to ? <SourceTag kind="timetable" /> : undefined}>
            <TrainList from={trip.from} to={trip.to} date={trip.date} chosen={trip.trains} onChange={(trains) => setTrip({ trains })} />
          </Part>
          <Part title={t.trip.classes} hint={t.trip.classesHint}><ClassPicker classes={SeatCore.CLASSES} chosen={trip.classes} onChange={(classes) => setTrip({ classes })} /></Part>
          <Part title={t.trip.seats} hint={fmt(t.trip.seatsHint, { n: number(locale, SeatCore.MAX_SEATS) })}>
            <Segments label={t.trip.seats} className="max-w-sm" value={trip.seats} onChange={(seats) => setTrip({ seats })} options={Array.from({ length: SeatCore.MAX_SEATS }, (_, i) => ({ value: i + 1, label: <span className="text-base">{number(locale, i + 1)}</span> }))} />
            <div className="mt-3.5">
              <Check label={t.trip.fewer} checked={trip.allowFewer} onChange={(allowFewer) => setTrip({ allowFewer })} />
              <Check label={t.trip.windowSeat} checked={trip.window} onChange={(window) => setTrip({ window })} />
            </div>
          </Part>
          {room > 0 && (
            <Part title={t.trip.people} hint={t.trip.peopleHint}>
              {passengers.length ? passengers.map((p) => (
                <Check key={p.id} label={p.name} checked={companions.includes(p.id)} disabled={!companions.includes(p.id) && companions.length >= room} onChange={() => setCompanions(toggle(companions, p.id))} />
              )) : <p className="text-soft">{t.trip.peopleNone}</p>}
              {companions.length >= room && passengers.length > room && <p className="mt-1 text-sm text-soft">{fmt(t.trip.peopleTooMany, { n: number(locale, room) })}</p>}
              <Button look="quiet" className="mt-3" onClick={() => setAdding(true)}>{t.trip.peopleAdd}</Button>
            </Part>
          )}
          <Part title={t.trip.options}>
            <Check label={t.trip.autoContinue} hint={t.trip.autoContinueHint} checked={trip.autoContinue} onChange={(autoContinue) => setTrip({ autoContinue })} />
            <Check label={t.trip.notify} checked={trip.notifyOnPayment} onChange={(notifyOnPayment) => setTrip({ notifyOnPayment })} />
          </Part>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-surface bg-surface p-6 shadow-lift">
            <h2 className="mb-4 text-lg">{t.trip.summary}</h2>
            {trip.from && trip.to ? <Route from={trip.from} to={trip.to} size="sm" /> : trip.from ? <Nameboard station={trip.from} size="sm" /> : null}
            <div className="my-6"><TripFacts trip={trip} /></div>
            <OpeningClock trip={trip} />
            {wrongWay && <p className="mt-5 flex gap-2.5 rounded-control bg-warn-tint p-3.5 text-sm text-warn"><WarningIcon size={18} weight="fill" aria-hidden className="mt-0.5 shrink-0" />{t.problems.noRoute}</p>}
            {problems.length > 0 && <div className="mt-5 rounded-control bg-sunken p-4 text-sm"><p className="font-medium">{t.trip.problems}</p><ul className="mt-1.5 list-disc space-y-1 pl-4.5 text-soft">{problems.map((p) => <li key={p}>{t.problems[p]}</li>)}</ul></div>}
            <div className="mt-6 grid gap-2.5"><ButtonLink href={href('/app/seats')}>{t.trip.next}</ButtonLink><ButtonLink href={href('/app/booking')} look="quiet">{t.trip.toBooking}</ButtonLink></div>
          </div>
        </aside>
      </div>
      <PassengerForm open={adding} onClose={() => setAdding(false)} onSaved={(p) => { if (companions.length < room) setCompanions([...companions, p.id]); }} />
    </>
  );
}
