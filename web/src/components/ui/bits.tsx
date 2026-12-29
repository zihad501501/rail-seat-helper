'use client';

import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import { fmt } from '@/i18n/config';
import { useT } from '@/i18n/context';
import { stationBn, stationEn, TIMETABLE_DATE } from '@/lib/railway';
import { dateShort, timeOf } from '@/lib/time';
import { cx } from '@/lib/cx';

export type Tone = 'good' | 'warn' | 'bad' | 'info' | 'idle' | 'now';
const DOTS: Record<Tone, string> = { good: 'bg-good', warn: 'bg-warn', bad: 'bg-bad', info: 'bg-brand', idle: 'bg-line-strong', now: 'bg-signal' };

/** A signal lamp. A live one pulses. */
export function Lamp({ tone, live, className }: { tone: Tone; live?: boolean; className?: string }) {
  return <span aria-hidden className={cx('relative inline-block size-2 shrink-0 rounded-full', DOTS[tone], className)}>{live && <span className={cx('absolute inset-0 animate-ping rounded-full', DOTS[tone])} />}</span>;
}
export function Status({ tone, live, children, className }: { tone: Tone; live?: boolean; children: ReactNode; className?: string }) {
  return <span className={cx('inline-flex items-center gap-2 text-sm font-medium', className)}><Lamp tone={tone} live={live} />{children}</span>;
}

/** Says where a piece of information came from. Shown beside anything that could be mistaken for live railway data. */
export function SourceTag({ kind, at, className }: { kind: 'live' | 'simulated' | 'timetable' | 'you'; at?: number; className?: string }) {
  const { t, locale } = useT();
  const [text, look] = {
    live: [t.source.live, 'border-good/35 bg-good-tint text-good'],
    simulated: [t.source.practice, 'border-warn/45 bg-warn-tint text-warn'],
    timetable: [fmt(t.source.timetable, { date: dateShort(locale, TIMETABLE_DATE) }), 'bg-surface text-soft'],
    you: [t.source.you, 'border-transparent bg-tint text-tint-ink'],
  }[kind];
  return <span className={cx('inline-flex items-center gap-1.5 rounded-tag border px-2 py-0.5 text-xs font-medium', look, className)}>{kind === 'simulated' && <i aria-hidden className="hatch -my-0.5 -ml-2 w-3 self-stretch border-r border-warn/45" />}{text}{at ? <span className="font-normal">{fmt(t.source.saved, { time: timeOf(locale, at) })}</span> : null}</span>;
}

/** Where a trip starts and ends, in large letters, with each name in the other script beneath. */
export function Route({ from, to, size = 'md', className }: { from: string; to: string; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const { t, locale } = useT();
  const big = { sm: 'text-base', md: 'text-xl', lg: 'text-2xl sm:text-3xl lg:text-4xl' }[size];
  const end = (station: string) => {
    const [name, other] = locale === 'bn' ? [stationBn(station), stationEn(station)] : [stationEn(station), stationBn(station)];
    return <span className="min-w-0"><span className={cx('display block [overflow-wrap:anywhere]', big)}>{name}</span>{size !== 'sm' && <span lang={locale === 'bn' ? 'en' : 'bn'} className="mt-1 block text-sm opacity-65">{other}</span>}</span>;
  };
  return (
    <div className={cx('flex items-start', size === 'sm' ? 'gap-2.5' : 'gap-3 sm:gap-5', className)}>
      {end(from)}
      <span className="sr-only">{t.common.to}</span>
      <svg aria-hidden viewBox="0 0 48 12" className={cx('shrink-0 text-signal', { sm: 'mt-[.45rem] w-7', md: 'mt-2.5 w-10', lg: 'mt-2.5 w-9 sm:mt-4 sm:w-14' }[size])}><path d="M1 6h42" stroke="currentColor" strokeWidth="1.8" strokeDasharray="4 3" /><path d="m39 1.5 6.5 4.5L39 10.5z" fill="currentColor" /></svg>
      {to && end(to)}
    </div>
  );
}

export function PageHead({ title, lead, children }: { title: string; lead?: string; children?: ReactNode }) {
  return (
    <header className="mb-7 flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
      <div><h1 className="text-2xl sm:text-3xl">{title}</h1>{lead && <p className="mt-1.5 max-w-[64ch] text-soft">{lead}</p>}</div>
      {children && <div className="flex flex-wrap items-center gap-2.5">{children}</div>}
    </header>
  );
}

/** A bordered area with a title bar. `flush` lets lists and charts reach the edges. */
export function Panel({ title, id, side, children, className, flush }: { title?: ReactNode; id?: string; side?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <section aria-labelledby={id} className={cx('min-w-0 rounded-panel border bg-surface shadow-lift', className)}>
      {title && <header className="flex min-h-13 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b px-5 py-1.5"><h2 id={id} className="font-sans text-base font-semibold tracking-normal [font-stretch:100%]">{title}</h2>{side}</header>}
      <div className={flush ? '' : 'p-5'}>{children}</div>
    </section>
  );
}

/** An empty place: a graph with no trains on it yet, and what to do about that. */
export function Empty({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  return (
    <div className="relative isolate overflow-hidden rounded-panel border bg-surface px-6 py-12 sm:px-10 sm:py-16">
      <svg aria-hidden className="absolute inset-y-0 right-0 -z-10 h-full w-3/5 text-line max-sm:opacity-40 [mask-image:linear-gradient(90deg,transparent,#000)]" preserveAspectRatio="none" viewBox="0 0 100 60">
        {[10, 25, 40, 55, 70, 85, 100].map((x) => <path key={x} d={`M${x} 0V60`} stroke="currentColor" vectorEffect="non-scaling-stroke" />)}{[10, 20, 30, 40, 50].map((y) => <path key={y} d={`M0 ${y}H100`} stroke="currentColor" vectorEffect="non-scaling-stroke" />)}
        <path d="M30 60 62 28l14-4L100 0" fill="none" stroke="var(--brand)" strokeWidth="1.5" strokeDasharray="5 5" vectorEffect="non-scaling-stroke" opacity=".7" />
      </svg>
      <h2 className="text-xl">{title}</h2>
      <p className="mt-2 max-w-[50ch] text-soft">{body}</p>
      {children && <div className="mt-6 flex flex-wrap gap-2.5">{children}</div>}
    </div>
  );
}

export function Alert({ tone, children, className }: { tone: 'bad' | 'warn'; children: ReactNode; className?: string }) {
  return <p role={tone === 'bad' ? 'alert' : undefined} className={cx('rounded-control border-l-3 px-4 py-3 text-sm', tone === 'bad' ? 'border-bad bg-bad-tint text-bad' : 'border-warn bg-warn-tint text-warn', className)}>{children}</p>;
}

export function Skeleton({ className }: { className?: string }) { return <div aria-hidden className={cx('skeleton', className)} />; }
export function PageSkeleton() {
  const { t } = useT();
  return (
    <div role="status" aria-label={t.common.loading} className="space-y-4">
      <Skeleton className="h-9 w-64" /><Skeleton className="h-4 w-96 max-w-full" />
      <Skeleton className="!mt-8 h-56 rounded-panel" /><div className="grid gap-4 md:grid-cols-3"><Skeleton className="h-44 rounded-panel" /><Skeleton className="h-44 rounded-panel" /><Skeleton className="h-44 rounded-panel" /></div>
    </div>
  );
}

/** One digit that rolls when it changes. */
function Digit({ value }: { value: string }) {
  return (
    <span className="relative inline-block overflow-hidden text-center" style={{ width: /[০-৯]/.test(value) ? '.72em' : '.57em', height: '1.16em' }}>
      <motion.span key={value} className="absolute inset-0" initial={{ y: '-70%', opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 36 }}>{value}</motion.span>
    </span>
  );
}
export function Rolling({ text }: { text: string }) {
  return <span aria-hidden className="figure inline-flex leading-[1.16]">{[...text].map((c, i) => (/\p{Nd}/u.test(c) ? <Digit key={i} value={c} /> : <span key={i}>{c}</span>))}</span>;
}
