'use client';

import { useRef, useState, type KeyboardEvent } from 'react';
import { motion } from 'motion/react';
import { fmt } from '@/i18n/config';
import { useT } from '@/i18n/context';
import { bnDigits } from '@/data/trains-bn';
import { coachLetter } from '@/data/coaches';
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

  return (
    <div className="thin-scroll overflow-x-auto pb-2">
      <div className="mx-auto flex w-max flex-col rounded-[22px] bg-coach p-2.5 text-coach-ink md:mx-0 md:flex-row md:rounded-l-[30px]">
        <div className="flex items-center justify-between gap-3 px-3 pt-1 pb-3 md:w-20 md:flex-col md:justify-center md:px-1 md:py-0">
          <span aria-hidden lang="bn" className={cx('font-semibold leading-none text-board', coachLetter(coach) === coach ? 'text-lg' : 'text-4xl')}>{coachLetter(coach)}</span>
          <span className="text-xs text-coach-soft">{t.seats.front}</span>
        </div>
        <div className="rounded-[14px] bg-surface p-2.5 text-ink outline-2 -outline-offset-1 outline-dashed outline-coach-soft/50">
          <div ref={box} role="group" aria-label={fmt(t.seats.coach, { name: coach })} onKeyDown={move} style={{ '--cols': width } as React.CSSProperties}
            className="on-seats grid grid-cols-[repeat(var(--cols),2.75rem)] gap-1.5 md:grid-flow-col md:grid-cols-none md:grid-rows-[repeat(var(--cols),2.5rem)] md:gap-1">
            {rows.flatMap((row, r) => Array.from({ length: width }, (_, c) => {
              const seat = row[c];
              if (!seat) return <span key={`${r}-${c}`} aria-hidden className="md:h-5" />;
              const isBooked = booked?.has(seat) ?? false;
              const at = wanted.indexOf(seat);
              const shown = locale === 'bn' ? bnDigits(seat) : seat;
              return (
                <button key={seat} type="button" data-seat={seat} aria-pressed={at >= 0} aria-disabled={isBooked && at < 0} tabIndex={seat === stop ? 0 : -1} onFocus={() => setFocus(seat)}
                  aria-label={fmt(isBooked ? t.seats.seatBooked : booked ? t.seats.seatFree : t.seats.seatUnknown, { seat: shown }) + (at >= 0 ? `, ${fmt(t.seats.seatChoice, { n: number(locale, at + 1) })}` : '')}
                  onClick={() => { if (!isBooked || at >= 0) onToggle(seat); }}
                  className={cx('nums relative grid h-10 w-11 place-items-center text-sm transition-[background-color,border-color,color,transform] duration-150 active:scale-90 md:w-10',
                    // The thick edge is the backrest.
                    'rounded-[7px] border-[1.5px] border-t-[5px] md:border-t-[1.5px] md:border-l-[5px]',
                    at >= 0 ? (at < count ? 'border-action bg-action font-semibold text-action-ink' : 'border-dashed border-action bg-board-soft font-semibold text-ink')
                      : isBooked ? 'cursor-not-allowed border-transparent bg-sunken text-soft line-through decoration-1' : booked ? 'border-good bg-good-tint text-good hover:brightness-95' : 'border-line-strong bg-raised hover:bg-sunken')}>
                  {shown.slice(coach.length + 1)}
                  {at >= 0 && <motion.span aria-hidden initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 18 }} className="absolute -top-2.5 -right-1.5 grid size-4.5 place-items-center rounded-full bg-ink text-[.68rem] leading-none text-surface">{number(locale, at + 1)}</motion.span>}
                </button>
              );
            }))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function SeatLegend({ known, backup }: { known: boolean; backup?: boolean }) {
  const { t } = useT();
  const items: [string, string][] = [
    ...(known ? [['border-good bg-good-tint', t.seats.legendFree], ['border-transparent bg-sunken', t.seats.legendBooked]] as [string, string][] : [['border-line-strong bg-raised', t.seats.legendLayout]] as [string, string][]),
    ['border-action bg-action', t.seats.legendChosen], ...(backup ? [['border-dashed border-action bg-board-soft', t.seats.legendBackup]] as [string, string][] : []),
  ];
  return <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">{items.map(([look, name]) => <li key={name} className="flex items-center gap-2"><i aria-hidden className={cx('h-4 w-4.5 rounded-[4px] border-[1.5px] border-l-4', look)} />{name}</li>)}</ul>;
}
