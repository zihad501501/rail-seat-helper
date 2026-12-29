'use client';

import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CaretDownIcon } from '@phosphor-icons/react';
import { fmt } from '@/i18n/config';
import { useT } from '@/i18n/context';
import { bnDigits } from '@/data/trains-bn';
import { cx } from '@/lib/cx';
import { stationName, stopsBetween, trainName, trainsBetween } from '@/lib/railway';
import { clock, number, travelMinutes } from '@/lib/time';

/** Shows the place of something in the order you chose it. */
export function Rank({ at }: { at: number }) {
  const { locale } = useT();
  return (
    <span aria-hidden className={cx('nums grid size-7 shrink-0 place-items-center rounded-full border-[1.5px] text-sm font-semibold transition-colors', at >= 0 ? 'border-action bg-action text-action-ink' : 'border-line-strong')}>
      {at >= 0 && <motion.span key={at} initial={{ scale: 0.4 }} animate={{ scale: 1 }}>{number(locale, at + 1)}</motion.span>}
    </span>
  );
}
export const toggle = (list: string[], item: string) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

export function TrainList({ from, to, date, chosen, onChange }: { from: string; to: string; date: string; chosen: string[]; onChange: (numbers: string[]) => void }) {
  const { t, locale } = useT();
  const [open, setOpen] = useState('');
  const trains = useMemo(() => trainsBetween(from, to, date).toSorted((a, b) => a.departs.localeCompare(b.departs)), [from, to, date]);
  if (!from || !to) return <p className="rounded-control bg-sunken px-4 py-5 text-soft">{t.trip.trainsNeed}</p>;
  if (!trains.length) return <p className="rounded-control bg-sunken px-4 py-5 text-soft">{t.trip.trainsNone}</p>;
  return (
    <div>
      <ul className="divide-y rounded-[12px] border bg-raised">
        {trains.map((train) => {
          const at = chosen.indexOf(train.number);
          const minutes = travelMinutes(train.departs, train.arrives);
          const stops = open === train.number ? stopsBetween(train.number, from, to) : [];
          const name = trainName(locale, train.name);
          return (
            <li key={train.number} className={cx('transition-colors first:rounded-t-[11px] last:rounded-b-[11px]', at >= 0 && 'bg-tint')}>
              <div className="flex items-stretch">
                <button type="button" aria-pressed={at >= 0} disabled={!train.runs} onClick={() => onChange(toggle(chosen, train.number))}
                  className="group flex min-w-0 grow items-center gap-3.5 py-3.5 pl-4 text-left disabled:opacity-60">
                  <Rank at={at} />
                  <span className="grid min-w-0 grow gap-x-6 sm:grid-cols-[1fr_auto] sm:items-center">
                    <span className="min-w-0"><span className="font-medium">{name}</span> <span className="nums text-sm text-soft">{locale === 'bn' ? bnDigits(train.number) : train.number}</span>
                      {!train.runs && <span className="block text-sm text-bad">{t.trip.offDay}</span>}
                      {at >= 0 && <span className="sr-only">, {fmt(t.trip.rank, { n: number(locale, at + 1) })}</span>}</span>
                    <span className="nums flex items-center gap-2.5 text-sm whitespace-nowrap">
                      <span className="sr-only">{t.trip.leaves}</span><b className="font-semibold">{clock(locale, train.departs)}</b>
                      <span className="flex items-center gap-1.5 text-xs text-soft"><i aria-hidden className="h-px w-3 bg-line-strong max-sm:hidden" />{fmt(t.trip.hours, { h: number(locale, Math.floor(minutes / 60)), m: number(locale, minutes % 60) })}<i aria-hidden className="h-px w-3 max-sm:hidden bg-line-strong" /></span>
                      <span className="sr-only">{t.trip.arrives}</span><b className="font-semibold">{clock(locale, train.arrives)}</b>
                    </span>
                  </span>
                </button>
                <button type="button" aria-expanded={open === train.number} aria-label={`${open === train.number ? t.trip.hideStops : t.trip.showStops}: ${name}`} onClick={() => setOpen(open === train.number ? '' : train.number)}
                  className="grid w-12 shrink-0 place-items-center text-soft hover:text-ink"><CaretDownIcon size={18} className={cx('transition-transform duration-200', open === train.number && 'rotate-180')} /></button>
              </div>
              <AnimatePresence initial={false}>
                {open === train.number && (
                  <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }} className="overflow-hidden">
                    <ol className="relative mb-4 ml-[1.8rem] border-l-2 border-line-strong pl-6 text-sm">
                      {stops.map(([station, time], i) => (
                        <li key={station} className="relative flex max-w-xs justify-between gap-6 py-1">
                          <span aria-hidden className={cx('absolute top-1/2 -left-[1.86rem] size-3 -translate-y-1/2 rounded-full border-2 border-line-strong', i === 0 || i === stops.length - 1 ? 'bg-board' : 'bg-raised')} />
                          <span className={cx((i === 0 || i === stops.length - 1) && 'font-medium')}>{stationName(locale, station)}</span><span className="nums text-soft">{clock(locale, time)}</span>
                        </li>
                      ))}
                    </ol>
                  </motion.div>
                )}
              </AnimatePresence>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-sm text-soft">{chosen.length ? t.trip.trainsOnly : t.trip.trainsAny}</p>
    </div>
  );
}

export function ClassPicker({ classes, chosen, onChange }: { classes: string[]; chosen: string[]; onChange: (classes: string[]) => void }) {
  const { t, locale } = useT();
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {classes.map((cls) => {
        const at = chosen.indexOf(cls);
        return (
          <button key={cls} type="button" aria-pressed={at >= 0} onClick={() => onChange(toggle(chosen, cls))}
            className={cx('flex min-h-14 items-center gap-3 rounded-control border px-3.5 py-2 text-left transition-colors', at >= 0 ? 'border-action bg-tint' : 'border-line-strong/50 bg-raised hover:border-line-strong')}>
            <Rank at={at} />
            <span className="leading-snug"><span className="font-medium">{cls}</span><span className="block text-sm text-soft">{t.classes[cls]}</span>{at >= 0 && <span className="sr-only">{fmt(t.trip.rank, { n: number(locale, at + 1) })}</span>}</span>
          </button>
        );
      })}
    </div>
  );
}
