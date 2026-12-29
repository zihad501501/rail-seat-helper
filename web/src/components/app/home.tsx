'use client';

import Link from 'next/link';
import { CheckCircleIcon, CircleIcon } from '@phosphor-icons/react';
import { SeatCore } from '@/engine/vendor/core';
import { fmt } from '@/i18n/config';
import { useT } from '@/i18n/context';
import { engineText } from '@/i18n/engine-text';
import { cx } from '@/lib/cx';
import { useLoaded, useNow } from '@/lib/hooks';
import { nextOpening } from '@/lib/railway';
import { dateShort, moment } from '@/lib/time';
import { useApp } from '@/store/app';
import { useEngine } from '@/store/engine';
import { Empty, PageHead, PageSkeleton, SourceTag } from '../ui/bits';
import { ButtonLink } from '../ui/button';
import { Countdown } from '../ui/countdown';
import { StageTracker } from './stages';
import { NoteLine } from './notifications';
import { OpeningClock, Route, TripFacts } from './trip-card';

export function HomePage() {
  const { t, locale, href } = useT();
  const loaded = useLoaded();
  const now = useNow(60_000);
  const trip = useApp((s) => s.trip);
  const records = useApp((s) => s.records);
  const notes = useApp((s) => s.notes);
  const { state, settled, engine } = useEngine();
  if (!loaded || now === null) return <PageSkeleton />;

  const hour = new Date(now + 6 * 3_600_000).getUTCHours();
  const today = SeatCore.bdDate(now);
  const planned = !!(trip.from && trip.to);
  const next = nextOpening(now);
  const upcoming = records.filter((r) => r.outcome === 'paid' && r.source === 'live' && r.date >= today).toSorted((a, b) => a.date.localeCompare(b.date));
  const running = state && state.run.status !== 'idle';
  const checks: [boolean, string, string, string?][] = [
    [planned && !!trip.date && !!trip.classes.length, t.home.checkTrip, '/app/trip'],
    [planned, trip.wanted.length ? t.home.checkSeats : t.home.checkSeatsAny, '/app/seats'],
    [!!state, t.home.checkEngine, '/app/connect'],
    ...(engine?.kind === 'extension' ? [[!!state?.login.saved, t.home.checkLogin, '/app/connect', t.home.checkLoginHint] as [boolean, string, string, string]] : []),
  ];

  return (
    <>
      <PageHead title={hour < 12 ? t.home.morning : hour < 17 ? t.home.afternoon : t.home.evening} />
      <div className="grid gap-x-10 gap-y-10 lg:grid-cols-[1.7fr_1fr]">
        <div className="min-w-0 space-y-10">
          {planned ? (
            <section aria-labelledby="trip" className="rounded-surface bg-surface p-5 shadow-lift sm:p-8">
              <h2 id="trip" className="sr-only">{t.home.nextTrip}</h2>
              <Route from={trip.from} to={trip.to} />
              <div className="mt-7 grid gap-8 sm:grid-cols-[1.3fr_1fr]"><TripFacts trip={trip} /><OpeningClock trip={trip} /></div>
              <div className="mt-8 flex flex-wrap gap-3"><ButtonLink href={href('/app/booking')}>{t.home.goBooking}</ButtonLink><ButtonLink href={href('/app/trip')} look="quiet">{t.home.change}</ButtonLink></div>
            </section>
          ) : <Empty title={t.home.noTripTitle} body={t.home.noTripBody}><ButtonLink href={href('/app/trip')}>{t.home.planTrip}</ButtonLink></Empty>}

          {running && (
            <section aria-labelledby="status">
              <div className="mb-4 flex flex-wrap items-center gap-3"><h2 id="status" className="text-xl">{t.home.status}</h2><SourceTag kind={state.source} /></div>
              <StageTracker run={state.run} />
              <p className="mt-4 text-soft">{engineText(locale, state.run.message)}</p>
            </section>
          )}

          <section aria-labelledby="upcoming">
            <h2 id="upcoming" className="mb-4 text-xl">{t.home.upcoming}</h2>
            {upcoming.length ? <ul className="space-y-4">{upcoming.map((r) => (
              <li key={r.id} className="rounded-surface border bg-surface p-5"><Route from={r.from} to={r.to} size="sm" />
                <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2"><b className="font-medium">{dateShort(locale, r.date)}</b><span>{r.held.join(', ')}</span>{r.reference && <span className="text-soft">{fmt(t.history.reference, { ref: r.reference })}</span>}<SourceTag kind="you" /></p></li>
            ))}</ul> : <p className="text-soft">{t.home.upcomingEmpty}</p>}
          </section>
        </div>

        <div className="space-y-10">
          {!planned && (
            <section className="rounded-surface bg-board p-6 text-board-ink">
              <h2 className="text-base font-medium">{t.home.newOpening}</h2>
              <p className="mt-1 text-2xl font-semibold">{dateShort(locale, next.date)}</p>
              <Countdown at={next.at} className="mt-5 text-2xl" />
              <p className="mt-3 text-sm">{fmt(t.trip.opensOn, { when: moment(locale, next.at) })}</p>
            </section>
          )}
          <section aria-labelledby="checks">
            <h2 id="checks" className="text-xl">{t.home.checklist}</h2>
            <ul className="mt-3 divide-y border-y">
              {checks.map(([done, label, to, hint]) => {
                const Icon = done ? CheckCircleIcon : CircleIcon;
                return (
                  <li key={to + label}><Link href={href(to)} className="flex min-h-13 items-center gap-3 py-2 underline-offset-4 hover:underline">
                    <Icon size={22} weight={done ? 'fill' : 'regular'} aria-hidden className={cx('shrink-0', done ? 'text-good' : 'text-line-strong')} />
                    <span className={cx(!done && 'text-soft')}>{label}{hint && !done && <span className="block text-sm">{settled ? hint : ''}</span>}</span></Link></li>
                );
              })}
            </ul>
          </section>
          <section aria-labelledby="recent">
            <div className="flex items-baseline justify-between"><h2 id="recent" className="text-xl">{t.home.recent}</h2>{!!notes.length && <Link href={href('/app/notifications')} className="py-2 text-sm font-medium text-link underline underline-offset-4">{t.home.seeAll}</Link>}</div>
            {notes.length ? <ul className="mt-2 divide-y">{notes.slice(0, 4).map((n) => <NoteLine key={n.id} note={n} />)}</ul> : <p className="mt-2 text-soft">{t.home.recentEmpty}</p>}
          </section>
        </div>
      </div>
    </>
  );
}
