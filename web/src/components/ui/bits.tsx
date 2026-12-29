'use client';

import type { ReactNode } from 'react';
import { BroadcastIcon, ClockCounterClockwiseIcon, FlaskIcon, UserIcon } from '@phosphor-icons/react';
import { motion } from 'motion/react';
import { fmt } from '@/i18n/config';
import { useT } from '@/i18n/context';
import { stationBn, stationEn, TIMETABLE_DATE } from '@/lib/railway';
import { dateShort, timeOf } from '@/lib/time';
import { cx } from '@/lib/cx';

/** Says where a piece of information came from. Shown beside anything that could be mistaken for live railway data. */
export function SourceTag({ kind, at, className }: { kind: 'live' | 'simulated' | 'timetable' | 'you'; at?: number; className?: string }) {
  const { t, locale } = useT();
  const [Icon, text, look] = {
    live: [BroadcastIcon, t.source.live, 'bg-good-tint text-good'] as const,
    simulated: [FlaskIcon, t.source.practice, 'bg-warn-tint text-warn'] as const,
    timetable: [ClockCounterClockwiseIcon, fmt(t.source.timetable, { date: dateShort(locale, TIMETABLE_DATE) }), 'bg-sunken text-soft'] as const,
    you: [UserIcon, t.source.you, 'bg-tint text-tint-ink'] as const,
  }[kind];
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-board px-2 py-0.5 text-xs font-medium', look, className)}>
      <Icon size={14} weight="bold" aria-hidden />{text}{at ? <span className="font-normal">{fmt(t.source.saved, { time: timeOf(locale, at) })}</span> : null}
    </span>
  );
}

/** A station's painted nameboard. Always in both languages, as on the platform. */
export function Nameboard({ station, className, size = 'md' }: { station: string; className?: string; size?: 'sm' | 'md' }) {
  const { locale } = useT();
  const [big, small] = locale === 'bn' ? [stationBn(station), stationEn(station)] : [stationEn(station), stationBn(station)];
  return (
    <span className={cx('inline-flex min-w-0 flex-col items-center justify-center rounded-board bg-board text-center text-board-ink outline-2 -outline-offset-[5px] outline-board-ink', size === 'sm' ? 'px-4 py-2.5' : 'px-6 py-4', className)}>
      <span className={cx('max-w-full font-semibold [overflow-wrap:anywhere]', size === 'sm' ? 'text-base leading-tight' : 'text-xl leading-tight sm:text-2xl')}>{big}</span>
      <span lang={locale === 'bn' ? 'en' : 'bn'} className={cx('max-w-full', size === 'sm' ? 'text-xs' : 'text-sm')}>{small}</span>
    </span>
  );
}

export function PageHead({ title, lead, children }: { title: string; lead?: string; children?: ReactNode }) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 sm:mb-9">
      <div><h1 className="text-2xl sm:text-3xl">{title}</h1>{lead && <p className="mt-1.5 max-w-[62ch] text-soft">{lead}</p>}</div>
      {children}
    </header>
  );
}

/** An empty place: a stretch of track with nothing on it yet, and what to do about that. */
export function Empty({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-surface border border-dashed border-line-strong/60 px-6 py-9 sm:px-9">
      <Track className="mb-2 w-44 text-line-strong" />
      <h2 className="text-lg">{title}</h2>
      <p className="max-w-[56ch] text-soft">{body}</p>
      {children && <div className="mt-2 flex flex-wrap gap-3">{children}</div>}
    </div>
  );
}
export function Track({ className }: { className?: string }) { return <div aria-hidden className={cx('track h-[18px]', className)} />; }

export function Skeleton({ className }: { className?: string }) { return <div aria-hidden className={cx('skeleton', className)} />; }
export function PageSkeleton() {
  const { t } = useT();
  return (
    <div role="status" aria-label={t.common.loading} className="space-y-5">
      <Skeleton className="h-10 w-56" /><Skeleton className="h-4 w-80 max-w-full" />
      <div className="grid gap-5 pt-5 lg:grid-cols-[1.6fr_1fr]"><Skeleton className="h-64 rounded-surface" /><Skeleton className="h-64 rounded-surface" /></div>
    </div>
  );
}

/** One digit that rolls when it changes. */
function Digit({ value }: { value: string }) {
  return (
    <span className="relative inline-block overflow-hidden text-center" style={{ width: '.64em', height: '1.16em' }}>
      <motion.span key={value} className="absolute inset-0" initial={{ y: '-85%', opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 32 }}>{value}</motion.span>
    </span>
  );
}
export function Rolling({ text }: { text: string }) {
  return <span aria-hidden className="nums inline-flex leading-[1.16]">{[...text].map((c, i) => (/\p{Nd}/u.test(c) ? <Digit key={i} value={c} /> : <span key={i} className="px-[.05em] opacity-60">{c}</span>))}</span>;
}
