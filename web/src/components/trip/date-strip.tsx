'use client';

import { useId } from 'react';
import { SeatCore } from '@/engine/vendor/core';
import { fmt } from '@/i18n/config';
import { useT } from '@/i18n/context';
import { cx } from '@/lib/cx';
import { useNow } from '@/lib/hooks';
import { addDays, dateLong, dayParts, moment } from '@/lib/time';
import { saleState } from '@/lib/trip';
import { inputClass } from '../ui/field';
import { Skeleton } from '../ui/bits';

/** Two weeks as a small calendar. A bar under each day shows whether the railway has likely opened it. */
export function DateStrip({ value, openTime, onChange }: { value: string; openTime: string; onChange: (iso: string) => void }) {
  const { t, locale } = useT();
  const now = useNow(60_000);
  const id = useId();
  if (now === null) return <Skeleton className="h-48" />;
  const today = SeatCore.bdDate(now);
  const dates = Array.from({ length: 14 }, (_, i) => addDays(today, i));
  const states = dates.map((d) => saleState(d, openTime, now));
  const next = states.indexOf('next') >= 0 ? states.indexOf('next') : states.indexOf('later');
  const state = value ? saleState(value, openTime, now) : '';
  const key = (look: string, name: string) => <span className="flex items-center gap-1.5"><i aria-hidden className={cx('h-1 w-3.5 rounded-full', look)} />{name}</span>;
  return (
    <div>
      <div role="radiogroup" aria-label={t.trip.date} className="grid grid-cols-7 gap-px overflow-hidden rounded-control border border-line-strong/55 bg-line">
        {dates.slice(0, 7).map((iso) => <span key={iso} aria-hidden className="bg-canvas py-1 text-center text-xs text-soft">{dayParts(locale, iso).weekday}</span>)}
        {dates.map((iso, i) => {
          const part = dayParts(locale, iso);
          const on = iso === value;
          const label = i === next ? t.trip.opensNext : states[i] === 'open' ? t.trip.onSaleNow : '';
          return (
            <label key={iso} className={cx('relative flex min-h-14 flex-col items-center justify-center pb-1.5 transition-colors has-focus-visible:z-10 has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-link', on ? 'bg-brand text-brand-ink' : 'bg-raised hover:bg-tint')}>
              <input type="radio" name={id} className="sr-only" checked={on} onChange={() => onChange(iso)} aria-label={`${dateLong(locale, iso)}${label ? `, ${label}` : ''}`} />
              <span aria-hidden className="figure text-lg leading-tight font-semibold">{part.day}</span>
              <span aria-hidden className={cx('text-[.7rem] leading-tight', !on && 'text-soft')}>{i === 0 ? t.trip.today : i === 7 || part.day === dayParts(locale, `${iso.slice(0, 8)}01`).day ? part.month : ' '}</span>
              <i aria-hidden className={cx('absolute inset-x-2 bottom-1 h-1 rounded-full', on && 'ring-1 ring-brand-ink/70', i === next ? 'bg-signal' : states[i] === 'open' ? 'bg-good' : 'bg-line')} />
            </label>
          );
        })}
      </div>
      <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-soft">{key('bg-good', t.trip.openNow)}{key('bg-signal', t.trip.opensNext)}{key('bg-line-strong/40', t.trip.opensLater)}</div>
      <p className="mt-3 text-sm text-soft">{value ? <><span className="font-medium text-ink">{dateLong(locale, value)}</span>{state === 'past' ? `, ${t.home.passed}` : state === 'open' ? `, ${t.trip.onSaleNow}` : `. ${fmt(t.trip.opensOn, { when: moment(locale, SeatCore.openingTime(value, openTime)) })}`}</> : t.trip.dateHint}</p>
      <label className="mt-3 flex items-center justify-between gap-3 text-sm"><span>{t.trip.otherDate}</span><input type="date" min={today} value={value} onChange={(e) => { if (e.target.value) onChange(e.target.value); }} className={cx(inputClass(), 'nums !min-h-10 !w-auto !text-sm')} /></label>
    </div>
  );
}
