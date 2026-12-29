'use client';

import { useRef, useState, type KeyboardEvent } from 'react';
import { motion } from 'motion/react';
import { fmt } from '@/i18n/config';
import { useT } from '@/i18n/context';
import { bnDigits } from '@/data/trains-bn';
import { cx } from '@/lib/cx';
import { number } from '@/lib/time';

const KEYS: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

/** One coach from above. It lies along the page on wide screens and stands upright on phones. */
export function CoachMap({ coach, rows, booked, wanted, count, onToggle }: {
  coach: string; rows: string[][];
  /** Null when who has booked what is not known. */
  booked: Set<string> | null;
  wanted: string[]; count: number; onToggle: (seat: string) => void;
}) {
  const { t, locale } = useT();
  const box = useRef<HTMLDivElement>(null);
  const seats = rows.flat().filter(Boolean);
  const [focus, setFocus] = useState('');
  const stop = seats.includes(focus) ? focus : seats[0];
  const width = Math.max(...rows.map((r) => r.length));

  // Arrow keys go to the nearest seat that way on screen, so they work in both directions the coach can lie.
  function move(e: KeyboardEvent) {
    const way = KEYS[e.key];
    if (!way) return;
    e.preventDefault();
    const all = [...box.current!.querySelectorAll<HTMLButtonElement>('button')];
    const centre = (el: Element) => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; };
    const [x, y] = centre(e.target as Element);
    const best = all.map((el) => {
      const [bx, by] = centre(el);
      const along = (bx - x) * way[0] + (by - y) * way[1];
      const across = Math.abs((bx - x) * way[1]) + Math.abs((by - y) * way[0]);
      return { el, along, score: along + across * 3 };
    }).filter((c) => c.along > 4).sort((a, b) => a.score - b.score)[0];
    if (best) { setFocus(best.el.dataset.seat!); best.el.focus(); }
  }

  const wall = <span aria-hidden className="flex justify-around max-md:hidden">{rows.map((_, i) => <i key={i} className="h-1.5 w-5 rounded-[1px] bg-graph/30" />)}</span>;
  const end = (name: string) => (
    <div className="flex shrink-0 items-center justify-between gap-3 border-line-strong/40 px-3 text-xs text-soft max-md:h-9 max-md:border-dashed md:w-13 md:flex-col md:justify-center md:border-dashed md:px-1 md:[&:first-child]:border-r md:[&:last-child]:border-l max-md:[&:first-child]:border-b max-md:[&:last-child]:border-t">
      <i aria-hidden className="h-1 w-6 rounded-full bg-line-strong/50 md:hidden" /><span className="md:[writing-mode:vertical-rl]">{name}</span><i aria-hidden className="h-1 w-6 rounded-full bg-line-strong/50 md:hidden" />
    </div>
  );
  return (
    <div className="thin-scroll overflow-x-auto pt-1 pb-3">
      {/* The coach seen from above: outer wall, windows along both sides, a vestibule at each end. */}
      <div className="mx-auto flex w-max flex-col rounded-[18px] border-2 border-line-strong bg-canvas md:mx-0 md:flex-row">
        {end(t.seats.front)}
        <div className="flex flex-col justify-between gap-1.5 md:-my-[4px]">
          {wall}
          <div ref={box} role="group" aria-label={fmt(t.seats.coach, { name: coach })} onKeyDown={move} style={{ '--cols': width } as React.CSSProperties}
            className="grid grid-cols-[repeat(var(--cols),2.75rem)] gap-1.5 px-3 py-3 md:grid-flow-col md:grid-cols-none md:grid-rows-[repeat(var(--cols),2.5rem)] md:gap-1 md:px-2 md:py-1">
            {rows.flatMap((row, r) => Array.from({ length: width }, (_, c) => {
              const seat = row[c];
              if (!seat) return <span key={`${r}-${c}`} aria-hidden className="md:h-6" />;
              const isBooked = booked?.has(seat) ?? false;
              const at = wanted.indexOf(seat);
              const shown = locale === 'bn' ? bnDigits(seat) : seat;
              const look = at >= 0 ? (at < count ? 'chosen' : 'backup') : isBooked ? 'booked' : booked ? 'free' : 'unknown';
              return (
                <button key={seat} type="button" data-seat={seat} aria-pressed={at >= 0} aria-disabled={isBooked && at < 0} tabIndex={seat === stop ? 0 : -1} onFocus={() => setFocus(seat)}
                  aria-label={fmt(isBooked ? t.seats.seatBooked : booked ? t.seats.seatFree : t.seats.seatUnknown, { seat: shown }) + (at >= 0 ? `, ${fmt(t.seats.seatChoice, { n: number(locale, at + 1) })}` : '')}
                  onClick={() => { if (!isBooked || at >= 0) onToggle(seat); }} className={cx('group relative h-10 w-11 md:w-10', isBooked && at < 0 && 'cursor-not-allowed')}>
                  <Chair look={look} />
                  <span className={cx('figure absolute inset-0 grid place-items-center text-sm', at >= 0 && 'font-semibold', at >= 0 && at < count ? 'text-brand-ink' : isBooked && at < 0 ? 'text-soft' : 'text-ink')}>{shown.slice(coach.length + 1)}</span>
                  {at >= 0 && <motion.span aria-hidden initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 18 }} className="figure absolute -top-1 -right-1 grid size-4.5 place-items-center rounded-[3px] bg-[#b52f0d] text-[.7rem] leading-none font-semibold text-white">{number(locale, at + 1)}</motion.span>}
                </button>
              );
            }))}
          </div>
          {wall}
        </div>
        {end(t.seats.back)}
      </div>
    </div>
  );
}

type Look = 'free' | 'booked' | 'unknown' | 'chosen' | 'backup';
const LOOKS: Record<Look, string> = {
  free: 'fill-raised stroke-brand group-hover:fill-tint', booked: 'fill-sunken stroke-line dark:fill-line dark:stroke-line', unknown: 'fill-raised stroke-line-strong [stroke-dasharray:2_2] group-hover:fill-tint', chosen: 'fill-brand stroke-brand', backup: 'fill-tint stroke-brand [stroke-dasharray:4_3]',
};
/** A seat from above: cushion between two armrests, with the backrest at the edge. */
function Chair({ look }: { look: Look }) {
  return (
    <svg aria-hidden viewBox="0 0 40 40" className={cx('size-full transition-transform duration-150 group-active:scale-90', LOOKS[look])} strokeWidth="1.6">
      <rect x="6" y="6" width="31" height="28" rx="5" className="transition-[fill]" />
      <rect x="11" y="3" width="21" height="5" rx="2.5" /><rect x="11" y="32" width="21" height="5" rx="2.5" /><rect x="3" y="8" width="6" height="24" rx="3" />
    </svg>
  );
}

export function SeatLegend({ known, backup }: { known: boolean; backup?: boolean }) {
  const { t } = useT();
  const items: [Look, string][] = [...(known ? [['free', t.seats.legendFree], ['booked', t.seats.legendBooked]] as [Look, string][] : [['unknown', t.seats.legendLayout]] as [Look, string][]), ['chosen', t.seats.legendChosen], ...(backup ? [['backup', t.seats.legendBackup]] as [Look, string][] : [])];
  return <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">{items.map(([look, name]) => <li key={name} className="flex items-center gap-2"><span className="size-5"><Chair look={look} /></span>{name}</li>)}</ul>;
}

/** The coaches of this class coupled in train order, each filled as far as it is booked. */
export function Consist({ coaches, shown, onShow }: { coaches: { name: string; seats: number; free: number | null; mine: number }[]; shown: string; onShow: (coach: string) => void }) {
  const { t, locale } = useT();
  return (
    <div role="group" aria-label={t.seats.coaches} className="thin-scroll flex items-end overflow-x-auto p-1 pb-3">
      <svg aria-hidden viewBox="0 0 92 56" className="h-14 shrink-0 text-line-strong"><path d="M2 46V20h26V9q0-3 3-3h19q3 0 3 3v11h38v26z" fill="var(--sunken)" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /><path d="M33 12h15v10H33z" fill="var(--surface)" stroke="currentColor" strokeWidth="1.3" /><path d="M2 34h90M9 25v5M15 25v5M21 25v5M61 25v5M68 25v5M75 25v5M82 25v5" stroke="currentColor" strokeWidth="1.3" />{[14, 25, 68, 79].map((x) => <circle key={x} cx={x} cy="49" r="4.5" fill="currentColor" />)}</svg>
      {coaches.map((c) => (
        <span key={c.name} className="flex shrink-0 items-center">
          <i aria-hidden className="h-1 w-2.5 bg-line-strong" />
          <button type="button" aria-pressed={c.name === shown} onClick={() => onShow(c.name)} className={cx('relative h-14 min-w-31 overflow-hidden rounded-[5px] border-[1.5px] px-3 text-left transition-colors', c.name === shown ? 'border-brand bg-tint text-tint-ink' : 'border-line-strong bg-surface hover:bg-canvas')}>
            <span className="flex items-center justify-between gap-2 text-sm font-semibold">{fmt(t.seats.coach, { name: c.name })}{c.mine > 0 && <span className="figure rounded-tag bg-brand px-1.5 text-xs text-brand-ink">{fmt(t.seats.yours, { n: number(locale, c.mine) })}</span>}</span>
            <span className="block text-xs">{c.free === null ? t.seats.freeUnknown : fmt(t.seats.free, { n: number(locale, c.free) })}</span>
            <span aria-hidden className="absolute inset-x-0 bottom-0 h-1 bg-line"><i className="block h-full bg-line-strong" style={{ width: c.free === null ? 0 : `${(1 - c.free / Math.max(1, c.seats)) * 100}%` }} /></span>
          </button>
        </span>
      ))}
    </div>
  );
}
