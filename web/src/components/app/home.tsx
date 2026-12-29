'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { CheckIcon } from '@phosphor-icons/react';
import { isAgentPaired } from '@/engine/agent';
import { SeatCore } from '@/engine/vendor/core';
import { fmt } from '@/i18n/config';
import { useT } from '@/i18n/context';
import { engineText } from '@/i18n/engine-text';
import { cx } from '@/lib/cx';
import { useLoaded, useNow } from '@/lib/hooks';
import { nextOpening, stationName } from '@/lib/railway';
import { dateLong, dateShort, moment, number, weekdayOf } from '@/lib/time';
import { useApp } from '@/store/app';
import { useEngine } from '@/store/engine';
import { TrainGraph } from '../graph/train-graph';
import { PageSkeleton, Panel, Route, SourceTag, Status, type Tone } from '../ui/bits';
import { ButtonLink } from '../ui/button';
import { Countdown } from '../ui/countdown';
import { outcomeOf } from './history';
import { NoteLine } from './notifications';
import { StageTracker } from './stages';
import { OpeningClock } from './trip-card';

const more = 'inline-flex min-h-9 items-center text-sm font-medium text-link underline-offset-4 hover:underline';

export function HomePage() {
  const { t, locale, href } = useT();
  const loaded = useLoaded();
  const now = useNow(60_000);
  const trip = useApp((s) => s.trip);
  const records = useApp((s) => s.records);
  const notes = useApp((s) => s.notes);
  const { state } = useEngine();
  if (!loaded || now === null) return <PageSkeleton />;

  const hour = new Date(now + 6 * 3_600_000).getUTCHours();
  const today = SeatCore.bdDate(now);
  const planned = !!(trip.from && trip.to);
  const real = records.filter((r) => r.source === 'live');
  const upcoming = real.filter((r) => r.outcome === 'paid' && r.date >= today).toSorted((a, b) => a.date.localeCompare(b.date));
  const running = state && state.run.status !== 'idle' ? state : null;

  return (
    <>
      <header className="mb-5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h1 className="text-xl sm:text-2xl">{hour < 12 ? t.home.morning : hour < 17 ? t.home.afternoon : t.home.evening}</h1>
        <p className="text-sm text-soft">{dateLong(locale, today)}</p>
      </header>
      {planned ? <Desk /> : <Start />}

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-4">
        <Panel id="status" title={t.nav.booking} side={running ? <SourceTag kind={running.source} /> : undefined}>
          {running ? (
            <><StageTracker run={running.run} /><p className="mt-5 text-lg font-medium">{engineText(locale, running.run.message)}</p><Link href={href('/app/booking')} className={cx(more, 'mt-1')}>{t.home.follow}</Link></>
          ) : <div className="flex flex-wrap items-center justify-between gap-4"><div><p className="text-lg font-medium">{t.home.noBooking}</p><p className="text-sm text-soft">{t.home.noBookingBody}</p></div>{planned && <ButtonLink href={href('/app/booking')} look="quiet">{t.home.goBooking}</ButtonLink>}</div>}
        </Panel>
        <Panel id="recent" flush title={t.home.recent} side={!!notes.length && <Link href={href('/app/notifications')} className={more}>{t.home.seeAll}</Link>}>
          {notes.length ? <ul className="px-5 py-2">{notes.slice(0, 5).map((n) => <NoteLine key={n.id} note={n} />)}</ul> : <p className="p-5 text-sm text-soft">{t.home.recentEmpty}</p>}
        </Panel>
        <Panel id="upcoming" title={t.home.upcoming}>
          {upcoming.length ? <ul className="grid gap-x-10 gap-y-5 xl:grid-cols-2">{upcoming.map((r) => (
            <li key={r.id} className="flex flex-wrap items-start justify-between gap-4 border-l-3 border-brand pl-4"><div><Route from={r.from} to={r.to} size="sm" /><p className="mt-1 text-sm text-soft">{r.reference && fmt(t.history.reference, { ref: r.reference })}</p><SourceTag kind="you" className="mt-2" /></div><p className="text-right font-medium">{dateShort(locale, r.date)}<span className="figure block text-sm text-soft">{r.held.join(', ')}</span></p></li>
          ))}</ul> : <p className="text-sm text-soft">{t.home.upcomingEmpty}</p>}
        </Panel>
        </div>
        <div className="space-y-4">
        <Connections />
        <Panel id="attempts" flush title={t.home.attempts} side={!!records.length && <Link href={href('/app/history')} className={more}>{t.home.seeAll}</Link>}>
          <dl className="grid grid-cols-3 divide-x border-b">{([[t.home.attemptsCount, real.length], [t.home.heldCount, real.filter((r) => r.status === 'held').length], [t.home.paidCount, real.filter((r) => r.outcome === 'paid').length]] as const).map(([k, n]) => <div key={k} className="flex flex-col-reverse justify-end px-4 py-3.5"><dt className="text-xs text-soft">{k}</dt><dd className="figure text-2xl font-semibold">{number(locale, n)}</dd></div>)}</dl>
          {records.length ? <ul className="divide-y">{records.slice(0, 3).map((r) => { const o = outcomeOf(r); return <li key={r.id} className="flex items-center justify-between gap-4 px-5 py-3 text-sm"><span className="min-w-0"><span className="block truncate font-medium">{stationName(locale, r.from)} {t.common.to} {stationName(locale, r.to)}</span><span className="text-soft">{dateShort(locale, r.date)}</span></span>{o && <Status tone={o[1]} className="text-right font-normal">{t.history[o[0]]}</Status>}</li>; })}</ul> : <p className="p-5 text-sm text-soft">{t.home.attemptsEmpty}</p>}
        </Panel>
        </div>
      </div>
    </>
  );
}

/** The trip in hand, over the day's trains, with what is still missing before the opening along the bottom. */
function Desk() {
  const { t, locale, href } = useT();
  const trip = useApp((s) => s.trip);
  const { engine, state } = useEngine();
  const checks: [boolean, string, string, string?][] = [
    [!!trip.date && !!trip.classes.length, t.home.checkTrip, '/app/trip'],
    [true, trip.wanted.length ? t.home.checkSeats : t.home.checkSeatsAny, '/app/seats'],
    [!!state, t.home.checkEngine, '/app/connect'],
    ...(engine?.kind === 'extension' ? [[!!state?.login.saved, t.home.checkLogin, '/app/connect', t.home.checkLoginHint] as [boolean, string, string, string]] : []),
  ];
  return (
    <section aria-labelledby="trip" className="on-deep overflow-hidden rounded-panel bg-deep text-deep-ink dark:border dark:border-deep-line">
      <h2 id="trip" className="sr-only">{t.home.nextTrip}</h2>
      <div className="grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1.6fr)]">
        <div className="flex flex-col justify-between gap-8 p-5 sm:p-7">
          <div><Route from={trip.from} to={trip.to} className="[&_.display]:sm:text-2xl" />{trip.date && <p className="mt-3 text-deep-soft">{dateLong(locale, trip.date)}</p>}</div>
          <OpeningClock trip={trip} deep size="text-[clamp(1.6rem,8vw,2.25rem)]" />
          <div className="flex flex-wrap gap-2.5"><ButtonLink href={href('/app/booking')} look="light">{t.home.goBooking}</ButtonLink><ButtonLink href={href('/app/trip')} look="ghost">{t.home.change}</ButtonLink></div>
        </div>
        <div className="flex min-w-0 flex-col border-deep-line p-5 max-lg:border-t sm:p-7 lg:border-l">
          <h3 className="mb-3 text-sm font-medium">{t.home.graph}</h3>
          <TrainGraph deep from={trip.from} to={trip.to} weekday={trip.date ? weekdayOf(trip.date) : undefined} chosen={trip.trains} className="h-64 grow" />
        </div>
      </div>
      <div className="border-t border-deep-line bg-deep-2">
        <h3 className="sr-only">{t.home.checklist}</h3>
        <ul className="grid divide-deep-line max-lg:divide-y sm:max-lg:grid-cols-2 lg:auto-cols-fr lg:grid-flow-col lg:divide-x">
          {checks.map(([done, label, to, hint]) => (
            <li key={to + label}><Link href={href(to)} className="flex h-full min-h-14 items-center gap-3 px-5 py-2.5 text-sm transition-colors hover:bg-white/5">
              <span aria-hidden className={cx('grid size-5 shrink-0 place-items-center rounded-full', done ? 'bg-white text-[#0f1531]' : 'border-[1.5px] border-dashed border-deep-soft')}>{done && <CheckIcon size={12} weight="bold" />}</span>
              <span className={cx(!done && 'text-deep-soft')}>{label}{hint && !done && <span className="block text-xs">{hint}</span>}</span></Link></li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Start() {
  const { t, locale, href } = useT();
  const now = useNow(60_000);
  const next = nextOpening(now ?? 0);
  return (
    <section className="on-deep grid overflow-hidden rounded-panel bg-deep text-deep-ink lg:grid-cols-[1.4fr_1fr] dark:border dark:border-deep-line">
      <div className="p-6 sm:p-10">
        <h2 className="text-3xl sm:text-4xl">{t.home.noTripTitle}</h2>
        <p className="mt-3 max-w-[44ch] text-deep-soft">{t.home.noTripBody}</p>
        <ButtonLink href={href('/app/trip')} look="light" size="lg" className="mt-8">{t.home.planTrip}</ButtonLink>
      </div>
      <div className="border-deep-line bg-deep-2 p-6 max-lg:border-t sm:p-10 lg:border-l">
        <h3 className="text-sm text-deep-soft">{t.home.newOpening}</h3>
        <p className="display mt-1 text-2xl">{dateShort(locale, next.date)}</p>
        <Countdown at={next.at} className="mt-6 text-3xl" />
        <p className="mt-3 text-sm text-deep-soft">{fmt(t.trip.opensOn, { when: moment(locale, next.at) })}</p>
      </div>
    </section>
  );
}

/** Each part between this page and the railway, with a lamp for how it is doing. */
function Connections() {
  const { t, href } = useT();
  const { engine, state, settled } = useEngine();
  const tool = (kind: 'extension' | 'agent'): [Tone, ReactNode] => (engine?.kind !== kind ? ['idle', kind === 'agent' && isAgentPaired() ? `${t.connect.paired}. ${t.home.notInUse}` : t.home.notInUse]
    : !settled ? ['idle', t.common.loading] : !state ? ['bad', t.home.waiting] : state.source === 'simulated' ? ['warn', t.home.simulation] : ['good', t.home.connected]);
  const rows: [string, Tone, ReactNode][] = [
    [t.home.website, 'good', t.home.websiteOk],
    [t.engine.extension, ...tool('extension')],
    [t.engine.agent, ...tool('agent')],
    ...(engine?.kind === 'practice' ? [[t.engine.practice, 'warn', t.connect.current] as [string, Tone, ReactNode]] : []),
    [t.home.signin, state?.login.saved ? 'good' : 'idle', state?.login.saved ? fmt(t.connect.extLogin, { phone: state.login.maskedPhone }) : state ? t.home.signinHand : t.home.signinUnknown],
  ];
  return (
    <Panel id="system" flush title={t.home.system} side={<Link href={href('/app/connect')} className={more}>{t.home.manage}</Link>}>
      <dl className="px-5 py-1.5 text-sm">{rows.map(([name, tone, text]) => <div key={name} className="flex items-center justify-between gap-4 py-2"><dt>{name}</dt><dd><Status tone={tone} className="text-right font-normal text-soft">{text}</Status></dd></div>)}</dl>
    </Panel>
  );
}
