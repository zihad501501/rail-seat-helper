'use client';

import { SeatCore } from '@/engine/vendor/core';
import type { BookingSettings } from '@/engine/types';
import { fmt } from '@/i18n/config';
import { useT } from '@/i18n/context';
import { useNow } from '@/lib/hooks';
import { trainByNumber, trainName } from '@/lib/railway';
import { dateLong, moment } from '@/lib/time';
import { saleState } from '@/lib/trip';
import { cx } from '@/lib/cx';
import { Lamp } from '../ui/bits';
import { Countdown } from '../ui/countdown';

export function TripFacts({ trip, deep, className }: { trip: BookingSettings; deep?: boolean; className?: string }) {
  const { t, locale } = useT();
  const rows: [string, string][] = [
    [t.trip.date, trip.date ? dateLong(locale, trip.date) : t.trip.dateHint],
    [t.trip.trains, trip.trains.length ? trip.trains.map((n) => trainName(locale, trainByNumber(n)?.name ?? n)).join(', ') : t.trip.trainsAny],
    [t.trip.classes, trip.classes.join(', ') || t.problems.classes],
    [t.trip.seats, trip.wanted.length ? trip.wanted.join(', ') : t.trip.bestTogether],
  ];
  return <dl className={cx('divide-y text-sm', deep && 'divide-deep-line', className)}>{rows.map(([k, v]) => <div key={k} className="flex justify-between gap-6 py-2.5"><dt className={deep ? 'text-deep-soft' : 'text-soft'}>{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}</dl>;
}

/** When tickets for the trip open, or that they likely already have. */
export function OpeningClock({ trip, deep, size = 'text-3xl' }: { trip: BookingSettings; deep?: boolean; size?: string }) {
  const { t, locale } = useT();
  const now = useNow(1000);
  if (now === null || !trip.date) return null;
  const state = saleState(trip.date, trip.openTime, now);
  if (state === 'past' || state === 'open') return <p className="flex items-center gap-2.5 text-lg font-medium"><Lamp tone={state === 'past' ? 'bad' : 'good'} live={state === 'open'} />{state === 'past' ? t.home.passed : t.home.onSale}</p>;
  const at = SeatCore.openingTime(trip.date, trip.openTime);
  const quiet = cx('text-sm', deep ? 'text-deep-soft' : 'text-soft');
  return (
    <div>
      <p className={quiet}>{t.home.opensIn}</p>
      <Countdown at={at} className={cx('my-2', size)} />
      <p className={quiet}>{fmt(t.trip.opensOn, { when: moment(locale, at) })}</p>
    </div>
  );
}
