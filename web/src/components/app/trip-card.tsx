'use client';

import { SeatCore } from '@/engine/vendor/core';
import type { BookingSettings } from '@/engine/types';
import { fmt } from '@/i18n/config';
import { useT } from '@/i18n/context';
import { useNow } from '@/lib/hooks';
import { trainByNumber, trainName } from '@/lib/railway';
import { dateLong, moment } from '@/lib/time';
import { saleState } from '@/lib/trip';
import { Nameboard, Track } from '../ui/bits';
import { Countdown } from '../ui/countdown';

/** Two nameboards joined by a stretch of track. */
export function Route({ from, to, size }: { from: string; to: string; size?: 'sm' | 'md' }) {
  const { t } = useT();
  return (
    <div className="flex items-center">
      <Nameboard station={from} size={size} className="max-w-[44%]" />
      <span className="sr-only">{t.common.to}</span>
      <Track className="min-w-5 grow text-line-strong" />
      <Nameboard station={to} size={size} className="max-w-[44%]" />
    </div>
  );
}

export function TripFacts({ trip }: { trip: BookingSettings }) {
  const { t, locale } = useT();
  const rows: [string, string][] = [
    [t.trip.date, trip.date ? dateLong(locale, trip.date) : t.trip.dateHint],
    [t.trip.trains, trip.trains.length ? trip.trains.map((n) => trainName(locale, trainByNumber(n)?.name ?? n)).join(', ') : t.trip.trainsAny],
    [t.trip.classes, trip.classes.join(', ') || t.problems.classes],
    [t.trip.seats, trip.wanted.length ? trip.wanted.join(', ') : t.trip.bestTogether],
  ];
  return <dl className="space-y-3">{rows.map(([k, v]) => <div key={k} className="grid gap-x-4 sm:grid-cols-[8rem_1fr]"><dt className="text-sm text-soft sm:pt-0.5">{k}</dt><dd className="font-medium">{v}</dd></div>)}</dl>;
}

/** When tickets for the trip open, or that they likely already have. */
export function OpeningClock({ trip }: { trip: BookingSettings }) {
  const { t, locale } = useT();
  const now = useNow(1000);
  if (now === null || !trip.date) return null;
  const state = saleState(trip.date, trip.openTime, now);
  if (state === 'past') return <p className="font-medium text-bad">{t.home.passed}</p>;
  if (state === 'open') return <p className="font-medium text-good">{t.home.onSale}</p>;
  const at = SeatCore.openingTime(trip.date, trip.openTime);
  return (
    <div>
      <p className="text-sm text-soft">{t.home.opensIn}</p>
      <Countdown at={at} className="mt-1 text-3xl" />
      <p className="mt-2 text-sm text-soft">{fmt(t.trip.opensOn, { when: moment(locale, at) })}</p>
    </div>
  );
}
