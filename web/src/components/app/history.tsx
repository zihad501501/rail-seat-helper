'use client';

import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CaretDownIcon, MagnifyingGlassIcon } from '@phosphor-icons/react';
import { fmt } from '@/i18n/config';
import { useT } from '@/i18n/context';
import { engineText } from '@/i18n/engine-text';
import { cx } from '@/lib/cx';
import { useLoaded } from '@/lib/hooks';
import { stationBn, stationEn, stationName } from '@/lib/railway';
import { dateShort, moment, timeWithSeconds } from '@/lib/time';
import { useApp, type AttemptRecord } from '@/store/app';
import { useToasts } from '@/store/toasts';
import { Empty, PageHead, PageSkeleton, SourceTag } from '../ui/bits';
import { Button, ButtonLink } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { inputClass } from '../ui/field';
import { Outcome } from './outcome';

const FILTERS = {
  all: () => true, live: (r: AttemptRecord) => r.source === 'live', paid: (r: AttemptRecord) => r.outcome === 'paid',
  held: (r: AttemptRecord) => r.status === 'held' && r.source === 'live', stopped: (r: AttemptRecord) => r.status === 'stopped', practice: (r: AttemptRecord) => r.source === 'simulated',
};
type Filter = keyof typeof FILTERS;

/** Everything worth searching, in both languages, so a search works in either. */
const haystack = (r: AttemptRecord) => [r.from, r.to].flatMap((s) => [stationEn(s), stationBn(s)]).concat(r.held, r.message, engineText('bn', r.message), r.reference, r.date).join(' ').toLowerCase();

export function HistoryPage() {
  const { t, href } = useT();
  const loaded = useLoaded();
  const { records, clearRecords } = useApp();
  const show = useToasts((s) => s.show);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [asking, setAsking] = useState(false);
  if (!loaded) return <PageSkeleton />;
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = records.filter(FILTERS[filter]).filter((r) => { const h = haystack(r); return words.every((w) => h.includes(w)); });

  return (
    <div className="max-w-4xl">
      <PageHead title={t.history.title} lead={t.history.lead}>{!!records.length && <Button look="quiet" onClick={() => setAsking(true)}>{t.history.clear}</Button>}</PageHead>
      {records.length ? (
        <>
          <div className="relative mb-4"><MagnifyingGlassIcon size={18} aria-hidden className="absolute top-1/2 left-3.5 -translate-y-1/2 text-soft" /><input type="search" aria-label={t.history.search} placeholder={t.history.search} value={query} onChange={(e) => setQuery(e.target.value)} className={cx(inputClass(), 'pl-10.5')} /></div>
          <div role="group" aria-label={t.history.filter} className="no-scrollbar -mx-4 mb-6 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:px-0">
            {(Object.keys(FILTERS) as Filter[]).map((f) => <button key={f} type="button" aria-pressed={f === filter} onClick={() => setFilter(f)} className={cx('min-h-10 shrink-0 rounded-full border px-4 text-sm font-medium transition-colors', f === filter ? 'border-action bg-action text-action-ink' : 'border-line-strong/50 hover:border-line-strong')}>{t.history[f]}</button>)}
          </div>
          {shown.length ? <ul className="divide-y border-y">{shown.map((r) => <Entry key={r.id} record={r} />)}</ul> : <Empty title={t.history.noMatch} body={t.history.noMatchBody} />}
        </>
      ) : <Empty title={t.history.empty} body={t.history.emptyBody}><ButtonLink href={href('/app/trip')}>{t.home.planTrip}</ButtonLink></Empty>}
      <Dialog open={asking} onClose={() => setAsking(false)} title={t.history.clearSure} footer={<><Button look="quiet" onClick={() => setAsking(false)}>{t.common.cancel}</Button><Button look="danger" onClick={() => { clearRecords(); setAsking(false); show({ tone: 'info', title: t.history.cleared }); }}>{t.history.clear}</Button></>}><p className="text-soft">{t.history.clearBody}</p></Dialog>
    </div>
  );
}

function outcomeOf(r: AttemptRecord) {
  if (r.source === 'simulated') return ['outcomePractice', 'text-soft'] as const;
  if (r.outcome === 'paid') return ['outcomePaid', 'text-good'] as const;
  if (r.outcome === 'not-paid') return ['outcomeNot', 'text-soft'] as const;
  if (r.status === 'held') return ['outcomeUnknown', 'text-warn'] as const;
  return r.status === 'stopped' ? ['outcomeStopped', 'text-soft'] as const : null;
}

function Entry({ record: r }: { record: AttemptRecord }) {
  const { t, locale } = useT();
  const [open, setOpen] = useState(false);
  const outcome = outcomeOf(r);
  return (
    <li className="py-5">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div><h2 className="text-lg">{stationName(locale, r.from)} {t.common.to} {stationName(locale, r.to)}</h2>
          <p className="text-soft">{dateShort(locale, r.date)}{r.held.length ? `, ${t.history.seats} ${r.held.join(', ')}` : ''}</p>
          {outcome ? <p className={cx('mt-1 font-medium', outcome[1])}>{t.history[outcome[0]]}</p> : <p className="mt-1 font-medium">{r.status === 'armed' ? t.booking.armed : t.booking.watching}</p>}
          {r.reference && <p className="text-sm">{fmt(t.history.reference, { ref: r.reference })}</p>}</div>
        <div className="flex flex-col items-start gap-1.5 text-sm text-soft sm:items-end"><SourceTag kind={r.source} /><time dateTime={new Date(r.at).toISOString()}>{moment(locale, r.at)}</time></div>
      </div>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="mt-1.5 inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-link">{t.history.details}<CaretDownIcon size={15} aria-hidden className={cx('transition-transform', open && 'rotate-180')} /></button>
      <AnimatePresence initial={false}>{open && (
        <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} transition={{ duration: 0.22 }} className="overflow-hidden">
          <ol className="mt-1 mb-4 border-l-2 pl-4 text-sm">{r.log.map(([at, m], i) => <li key={i} className="grid grid-cols-[5rem_1fr] gap-3 py-1"><time className="nums text-soft">{timeWithSeconds(locale, at)}</time><span>{engineText(locale, m)}</span></li>)}</ol>
          {r.source === 'live' && r.status === 'held' && <Outcome record={r} />}
        </motion.div>
      )}</AnimatePresence>
    </li>
  );
}
