'use client';

import { useEffect, useId, useRef } from 'react';
import { SeatCore } from '@/engine/vendor/core';
import { fmt } from '@/i18n/config';
import { useT } from '@/i18n/context';
import { cx } from '@/lib/cx';
import { useNow } from '@/lib/hooks';
import { addDays, dateLong, dayParts, moment } from '@/lib/time';
import { saleState } from '@/lib/trip';
import { inputClass } from '../ui/field';
import { Skeleton } from '../ui/bits';

/** Two weeks of dates, marked by whether the railway has likely opened them. */
export function DateStrip({ value, openTime, onChange }: { value: string; openTime: string; onChange: (iso: string) => void }) {
  const { t, locale } = useT();
  const now = useNow(60_000);
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const today = now === null ? '' : SeatCore.bdDate(now);
  useEffect(() => {
    const row = box.current;
    const on = row?.querySelector<HTMLElement>('[data-on]') ?? row?.querySelector<HTMLElement>('[data-next]');
    if (row && on) row.scrollLeft = on.offsetLeft - row.clientWidth / 2 + on.clientWidth / 2;
  }, [today]);
  if (now === null) return <Skeleton className="h-28" />;
  const dates = Array.from({ length: 14 }, (_, i) => addDays(today, i));
  const states = dates.map((d) => saleState(d, openTime, now));
  const next = states.indexOf('next') >= 0 ? states.indexOf('next') : states.indexOf('later');
  return (
    <div>
      <div ref={box} role="radiogroup" aria-label={t.trip.date} className="thin-scroll relative -mx-1 flex gap-1.5 overflow-x-auto px-1 pt-1 pb-3">
        {dates.map((iso, i) => {
          const part = dayParts(locale, iso);
          const on = iso === value;
          const label = i === next ? t.trip.opensNext : states[i] === 'open' ? t.trip.onSaleNow : '';
          return (
            <label key={iso} data-on={on || undefined} data-next={i === next || undefined} className={cx(
              'relative flex w-[4.9rem] shrink-0 flex-col items-center rounded-control border px-1 pt-2 pb-1.5 text-center transition-[background-color,border-color,transform] duration-150 active:scale-[.97] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-link',
              on ? 'border-action bg-action text-action-ink' : i === next ? 'border-board bg-board-soft' : 'border-line-strong/50 bg-raised hover:border-line-strong')}>
              <input type="radio" name={id} className="sr-only" checked={on} onChange={() => onChange(iso)} aria-label={`${dateLong(locale, iso)}${label ? `, ${label}` : ''}`} />
              <span aria-hidden className={cx('text-xs', !on && 'text-soft')}>{i === 0 ? t.trip.today : part.weekday}</span>
              <span aria-hidden className="nums text-xl font-semibold">{part.day}</span>
              <span aria-hidden className={cx('text-xs', !on && 'text-soft')}>{part.month}</span>
              <span aria-hidden className={cx('mt-0.5 min-h-[1.4em] text-[.72rem] leading-snug', on ? '' : i === next ? 'font-medium' : 'text-good')}>{label}</span>
            </label>
          );
        })}
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 text-sm">
        <p className="text-soft">{value ? <><span className="font-medium text-ink">{dateLong(locale, value)}</span>{saleState(value, openTime, now) === 'past' ? `, ${t.home.passed}` : saleState(value, openTime, now) === 'open' ? `, ${t.trip.onSaleNow}` : `. ${fmt(t.trip.opensOn, { when: moment(locale, SeatCore.openingTime(value, openTime)) })}`}</> : t.trip.dateHint}</p>
        <label className="flex items-center gap-2.5"><span className="text-soft">{t.trip.otherDate}</span><input type="date" min={today} value={value} onChange={(e) => { if (e.target.value) onChange(e.target.value); }} className={cx(inputClass(), 'nums !min-h-10 !w-auto !text-sm')} /></label>
      </div>
    </div>
  );
}
