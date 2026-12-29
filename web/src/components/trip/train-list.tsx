'use client';

import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CaretRightIcon } from '@phosphor-icons/react';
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
    <span aria-hidden className={cx('figure grid size-6 shrink-0 place-items-center rounded-tag text-sm font-semibold transition-colors', at >= 0 ? 'bg-brand text-brand-ink' : 'border-[1.5px] border-line-strong')}>
      {at >= 0 && <motion.span key={at} initial={{ scale: 0.4 }} animate={{ scale: 1 }}>{number(locale, at + 1)}</motion.span>}
    </span>
  );
}
export const toggle = (list: string[], item: string) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

export function TrainList({ from, to, date, chosen, onChange, active, onActive }: { from: string; to: string; date: string; chosen: string[]; onChange: (numbers: string[]) => void; active?: string; onActive?: (number: string) => void }) {
  const { t, locale } = useT();
  const [open, setOpen] = useState('');
  const trains = useMemo(() => trainsBetween(from, to, date).toSorted((a, b) => a.departs.localeCompare(b.departs)), [from, to, date]);
  if (!from || !to || !trains.length) return <p className="px-5 py-8 text-center text-soft">{!from || !to ? t.trip.trainsNeed : t.trip.trainsNone}</p>;
  const cols = 'sm:grid-cols-[minmax(0,1fr)_6.5rem_6.5rem_6rem]';
  return (
    <div>
      <div aria-hidden className={cx('hidden gap-3 border-b bg-canvas py-2 pr-12 pl-14 text-xs text-soft sm:grid', cols)}><span>{t.trip.trains}</span><span>{t.trip.leaves}</span><span>{t.trip.arrives}</span><span>{t.trip.duration}</span></div>
      <ul className="divide-y">
        {trains.map((train) => {
          const at = chosen.indexOf(train.number);
          const minutes = travelMinutes(train.departs, train.arrives);
          const stops = open === train.number ? stopsBetween(train.number, from, to) : [];
          const name = trainName(locale, train.name);
          return (
            <li key={train.number} onMouseEnter={() => onActive?.(train.number)} onMouseLeave={() => onActive?.('')} className={cx('transition-colors', at >= 0 ? 'bg-tint' : active === train.number && 'bg-canvas')}>
              <div className="flex items-stretch">
                <button type="button" aria-pressed={at >= 0} disabled={!train.runs} onClick={() => onChange(toggle(chosen, train.number))} className="flex min-w-0 grow items-center gap-3 py-3 pl-5 text-left disabled:opacity-60">
                  <Rank at={at} />
                  <span className={cx('grid min-w-0 grow gap-x-3 sm:items-center', cols)}>
                    <span className="min-w-0"><span className="font-medium">{name}</span> <span className="figure text-sm text-soft">{locale === 'bn' ? bnDigits(train.number) : train.number}</span>
                      {!train.runs && <span className="block text-sm text-bad">{t.trip.offDay}</span>}
                      {at >= 0 && <span className="sr-only">, {fmt(t.trip.rank, { n: number(locale, at + 1) })}</span>}</span>
                    <span className="figure flex flex-wrap gap-x-2 text-sm sm:contents">
                      <span><span className="sr-only">{t.trip.leaves} </span><b className="font-semibold">{clock(locale, train.departs)}</b></span>
                      <span><span aria-hidden className="mr-2 text-soft sm:hidden">–</span><span className="sr-only">{t.trip.arrives} </span><b className="font-semibold">{clock(locale, train.arrives)}</b></span>
                      <span className="font-sans text-soft">{fmt(t.trip.hours, { h: number(locale, Math.floor(minutes / 60)), m: number(locale, minutes % 60) })}</span>
                    </span>
                  </span>
                </button>
                <button type="button" aria-expanded={open === train.number} aria-label={`${open === train.number ? t.trip.hideStops : t.trip.showStops}: ${name}`} onClick={() => setOpen(open === train.number ? '' : train.number)}
                  className="grid w-12 shrink-0 place-items-center text-soft hover:text-ink"><CaretRightIcon size={16} className={cx('transition-transform duration-200', open === train.number && 'rotate-90')} /></button>
              </div>
              <AnimatePresence initial={false}>
                {open === train.number && (
                  <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }} className="overflow-hidden">
                    <ol className="mb-3 ml-14 flex flex-wrap gap-x-5 gap-y-2 pr-5 text-sm">
                      {stops.map(([station, time], i) => <li key={station} className={cx('border-l-2 pl-2 leading-snug', i === 0 || i === stops.length - 1 ? 'border-signal font-medium' : 'border-line-strong/50')}>{stationName(locale, station)}<span className="figure block text-xs font-normal text-soft">{clock(locale, time)}</span></li>)}
                    </ol>
                  </motion.div>
                )}
              </AnimatePresence>
            </li>
          );
        })}
      </ul>
      <p className="border-t bg-canvas px-5 py-2.5 text-sm text-soft">{chosen.length ? t.trip.trainsOnly : t.trip.trainsAny}</p>
    </div>
  );
}

export function ClassPicker({ classes, chosen, onChange }: { classes: string[]; chosen: string[]; onChange: (classes: string[]) => void }) {
  const { t, locale } = useT();
  return (
    <div className="grid gap-px bg-line sm:grid-cols-2 xl:grid-cols-3">
      {classes.map((cls) => {
        const at = chosen.indexOf(cls);
        return (
          <button key={cls} type="button" aria-pressed={at >= 0} onClick={() => onChange(toggle(chosen, cls))} className={cx('flex min-h-15 items-center gap-3 px-5 py-2.5 text-left transition-colors', at >= 0 ? 'bg-tint' : 'bg-surface hover:bg-canvas')}>
            <Rank at={at} />
            <span className="leading-snug"><span className="text-sm font-semibold">{cls}</span><span className="block text-sm text-soft">{t.classes[cls]}</span>{at >= 0 && <span className="sr-only">{fmt(t.trip.rank, { n: number(locale, at + 1) })}</span>}</span>
          </button>
        );
      })}
      {/* Fills the row, so the grid ends in a straight edge. */}
      {classes.length % 3 > 0 && <span aria-hidden className={cx('bg-surface max-xl:hidden', classes.length % 3 === 1 && 'col-span-2')} />}
      {classes.length % 2 > 0 && <span aria-hidden className="hidden bg-surface sm:max-xl:block" />}
    </div>
  );
}
