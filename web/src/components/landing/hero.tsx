'use client';

import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useState, type CSSProperties } from 'react';
import { ArrowsLeftRightIcon } from '@phosphor-icons/react';
import { fmt } from '@/i18n/config';
import { useT } from '@/i18n/context';
import { useNow } from '@/lib/hooks';
import { nextOpening, TIMETABLE_DATE } from '@/lib/railway';
import { clock, dateShort } from '@/lib/time';
import { useApp } from '@/store/app';
import view from '../../../public/photos/monsoon-sky.webp';
import { Countdown } from '../ui/countdown';
import { Button } from '../ui/button';
import { StationPicker } from '../trip/station-picker';

/** The side of a coach: three windows on one view, a painted stripe with the next opening, and the planner below it. */
export function Hero() {
  const { t, locale } = useT();
  return (
    <section className="on-coach relative bg-coach pb-8 text-coach-ink sm:pb-10">
      <div className="mx-auto grid max-w-7xl gap-x-12 gap-y-4 px-4 pt-6 pb-7 sm:px-8 sm:pt-9 sm:pb-9 lg:grid-cols-[1.25fr_1fr] lg:items-end">
        <h1 className="max-w-[13ch] text-4xl sm:text-5xl">{t.landing.title}</h1>
        <p className="max-w-[52ch] text-coach-ink/88 sm:text-lg lg:pb-1.5">{t.landing.lead}</p>
      </div>
      <figure className="mx-auto max-w-[100rem] px-4 sm:px-8">
        <div className="@container"><div className="flex gap-(--gap) [--gap:14px] [--n:2] md:[--gap:26px] md:[--n:3]">
          {[0, 1, 2].map((i) => (
            <div key={i} style={{ '--i': i } as CSSProperties} className="relative h-[clamp(11rem,34vh,22rem)] flex-1 overflow-hidden rounded-window bg-linear-to-b from-[#4f83b5] via-[#b9cbd6] via-60% to-[#4c6a2c] to-75% dark:brightness-[.6] max-md:last:hidden">
              <div className="absolute inset-y-0 left-[calc(var(--i)*-1*(100cqw+var(--gap))/var(--n))] w-[116cqw]">
                <div className="scenery size-full" style={{ '--travel': '-13.8%' } as CSSProperties}>
                  <Image src={view} alt={i ? '' : t.credits.items.sky} loading="eager" fetchPriority={i ? 'auto' : 'high'} placeholder="blur" sizes="116vw" className="size-full object-cover object-[50%_74%] dark:brightness-[.8] dark:contrast-110 dark:saturate-[.75]" />
                </div>
              </div>
              <span aria-hidden className="window-pane absolute inset-0 rounded-window" />
              <span aria-hidden className="shutter absolute inset-0 rounded-window" style={{ animationDelay: `${0.15 + i * 0.13}s` }} />
            </div>
          ))}
        </div></div>
      </figure>
      <Stripe key={locale} />
      <Planner />
    </section>
  );
}

function Stripe() {
  const { t, locale } = useT();
  const now = useNow(1000);
  const next = now === null ? null : nextOpening(now);
  return (
    <div className="mt-7 bg-board text-board-ink sm:mt-9">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-10 gap-y-2 px-4 py-3.5 sm:px-8">
        <p className="min-w-60 text-base font-medium sm:text-lg">{next ? fmt(t.landing.openingFor, { date: dateShort(locale, next.date) }) : ' '}</p>
        <Countdown at={next?.at ?? 0} className="text-3xl" />
        <p className="text-sm sm:ml-auto">{fmt(t.landing.openingAt, { time: clock(locale, '08:00'), other: clock(locale, '14:00') })}</p>
      </div>
    </div>
  );
}

function Planner() {
  const { t, locale, href } = useT();
  const router = useRouter();
  const trip = useApp((s) => s.trip);
  const setTrip = useApp((s) => s.setTrip);
  const [turned, setTurned] = useState(0);
  return (
    <form className="mx-auto mt-7 max-w-7xl px-4 sm:px-8" onSubmit={(e) => {
      e.preventDefault();
      if (!trip.date) setTrip({ date: nextOpening(Date.now()).date });
      router.push(href('/app/trip'));
    }}>
      <div className="grid items-end gap-3 md:grid-cols-[1fr_auto_1fr_auto]">
        <StationPicker label={t.trip.from} value={trip.from} onChange={(from) => setTrip({ from })} />
        <button type="button" aria-label={t.trip.swap} title={t.trip.swap} onClick={() => { setTrip({ from: trip.to, to: trip.from }); setTurned(turned + 180); }}
          className="mx-auto grid size-12 place-items-center rounded-full border border-coach-soft/50 transition-colors hover:bg-white/10 max-md:hidden"><ArrowsLeftRightIcon size={20} style={{ transform: `rotate(${turned}deg)`, transition: 'transform .35s cubic-bezier(.2,.8,.2,1)' }} /></button>
        <StationPicker label={t.trip.to} value={trip.to} onChange={(to) => setTrip({ to })} />
        <Button type="submit" look="board" size="lg" className="!min-h-12 md:ml-2 md:px-9">{t.landing.find}</Button>
      </div>
      <p className="mt-3 text-sm text-coach-soft">{fmt(t.source.timetable, { date: dateShort(locale, TIMETABLE_DATE) })}</p>
    </form>
  );
}
