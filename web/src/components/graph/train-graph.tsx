'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { bnDigits } from '@/data/trains-bn';
import { fmt } from '@/i18n/config';
import { useT } from '@/i18n/context';
import { cx } from '@/lib/cx';
import { labelled, trainGraph, type GraphLine } from '@/lib/graph';
import { useNow } from '@/lib/hooks';
import { stationName, trainName } from '@/lib/railway';
import { clock, number } from '@/lib/time';

const DAY = 1440;
const y = (place: number) => 4 + place * 92;

/** A day of trains between two stations. `chosen` trains are drawn in vermilion, the rest stay quiet behind them. */
export function TrainGraph({ from, to, weekday, chosen = [], active, onActive, deep, showNow, className, gap = 0.09, legend = true, children }: {
  from: string; to: string; weekday?: string; chosen?: string[]; active?: string; onActive?: (number: string) => void; deep?: boolean; showNow?: boolean; className?: string; gap?: number; legend?: boolean; children?: ReactNode;
}) {
  const { t, locale } = useT();
  const now = useNow(60_000);
  const [own, setOwn] = useState('');
  const graph = useMemo(() => trainGraph(from, to, weekday), [from, to, weekday]);
  const names = useMemo(() => labelled(graph.stations, gap), [graph, gap]);
  const minute = now === null ? null : ((now / 60_000) + 360) % DAY;
  const at = active ?? own;
  const point = (n: string) => { setOwn(n); onActive?.(n); };
  const lit = (n: string) => chosen.includes(n) || at === n;
  const lines = graph.lines.toSorted((a, b) => Number(lit(a.number)) - Number(lit(b.number)));
  const shown = graph.lines.find((l) => l.number === at) ?? (chosen.length ? graph.lines.find((l) => l.number === chosen[0]) : undefined);
  const hour = (h: number) => { const s = String(h).padStart(2, '0'); return locale === 'bn' ? bnDigits(s) : s; };
  const quiet = deep ? 'text-deep-soft' : 'text-soft';
  const colour = (l: GraphLine) => (lit(l.number) ? 'stroke-graph-on' : l.back ? (deep ? 'stroke-deep-soft' : 'stroke-line-strong') : deep ? 'stroke-graph-deep' : 'stroke-graph');
  const key = (name: string, look: string, dashed?: boolean) => <span className="flex items-center gap-2"><svg aria-hidden width="20" height="4" className={look}><path d="M0 2h20" strokeWidth="2.5" strokeDasharray={dashed ? '3 2.5' : undefined} /></svg>{name}</span>;

  return (
    <figure className={cx('flex min-w-0 flex-col', className)}>
      {legend && (
        <figcaption className={cx('mb-3 flex min-h-6 flex-wrap items-center gap-x-5 gap-y-1 text-xs', quiet)}>
          {key(fmt(t.graph.towards, { station: stationName(locale, to) }), deep ? 'stroke-graph-deep' : 'stroke-graph')}
          {key(fmt(t.graph.towards, { station: stationName(locale, from) }), deep ? 'stroke-deep-soft' : 'stroke-line-strong', true)}
          {shown && <span className={cx('flex items-center gap-2 sm:ml-auto', deep ? 'text-deep-ink' : 'text-ink')}><svg aria-hidden width="20" height="4" className="stroke-graph-on"><path d="M0 2h20" strokeWidth="3" /></svg><b className="font-medium">{trainName(locale, shown.name)}</b><span className="figure">{clock(locale, shown.departs)} – {clock(locale, shown.arrives)}</span></span>}
        </figcaption>
      )}
      <div className="grid min-h-0 grow grid-cols-[auto_1fr] grid-rows-[1fr_auto] gap-x-3">
        <div aria-hidden className={cx('relative w-20 text-right text-xs sm:w-26', quiet)}>
          {names.map((s) => <span key={s.key} className="absolute right-0 max-w-full -translate-y-1/2 truncate" style={{ top: `${y(s.place)}%` }}>{stationName(locale, s.key)}</span>)}
        </div>
        <div className="relative min-w-0 overflow-hidden" onMouseLeave={() => point('')}>
          <svg role="img" aria-label={fmt(t.graph.label, { n: number(locale, graph.lines.length), a: stationName(locale, from), b: stationName(locale, to) })} viewBox={`0 0 ${DAY} 100`} preserveAspectRatio="none" className="absolute inset-0 size-full">
            <g className={deep ? 'text-deep-line' : 'text-line'} stroke="currentColor">
              {names.map((s) => <path key={s.key} d={`M0 ${y(s.place)}H${DAY}`} vectorEffect="non-scaling-stroke" />)}
              {Array.from({ length: 25 }, (_, h) => <path key={h} d={`M${h * 60} 0V100`} vectorEffect="non-scaling-stroke" strokeOpacity={h % 6 ? 0.45 : 1} />)}
            </g>
            <g key={`${from}${to}`} className="draw" fill="none" strokeLinejoin="round">
              {/* A train that runs past midnight also shows on the left, as the end of yesterday's. */}
              {lines.flatMap((l) => [0, -DAY].filter((shift) => l.points.at(-1)![0] + shift > 0).map((shift) => {
                const d = `M${l.points.map(([m, p]) => `${m + shift} ${y(p).toFixed(2)}`).join('L')}`;
                const on = lit(l.number);
                return (
                  <g key={`${l.number}${shift}`} onMouseEnter={() => point(l.number)}>
                    <path d={d} vectorEffect="non-scaling-stroke" className={cx('transition-[stroke,stroke-opacity] duration-200', colour(l))} strokeWidth={on ? 3 : l.back ? 1.25 : 2} strokeDasharray={l.back && !on ? '4 3' : undefined} strokeOpacity={on ? 1 : chosen.length || at ? 0.45 : l.back ? 0.6 : 1} />
                    <path d={d} vectorEffect="non-scaling-stroke" stroke="transparent" strokeWidth={14} />
                  </g>
                );
              }))}
            </g>
          </svg>
          {showNow && minute !== null && <span aria-hidden className="pointer-events-none absolute inset-y-0 w-px bg-graph-on" style={{ left: `${(minute / DAY) * 100}%` }}><span className={cx('absolute top-0 rounded-b-[3px] bg-[#b52f0d] px-1.5 text-xs font-medium whitespace-nowrap text-white', minute > 1250 ? 'right-0' : 'left-0')}>{t.graph.now}</span></span>}
          {children}
        </div>
        <span />
        <div aria-hidden className={cx('figure relative mt-1.5 h-5 text-xs', quiet)}>{[0, 3, 6, 9, 12, 15, 18, 21, 24].map((h) => <span key={h} className={cx('absolute', h === 24 ? '-translate-x-full' : h > 0 && '-translate-x-1/2', h % 6 > 0 && 'max-sm:hidden')} style={{ left: `${(h / 24) * 100}%` }}>{hour(h)}</span>)}</div>
      </div>
    </figure>
  );
}
