'use client';

import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CaretRightIcon, MagnifyingGlassIcon } from '@phosphor-icons/react';
import { fmt } from '@/i18n/config';
import { useT } from '@/i18n/context';
import { engineText } from '@/i18n/engine-text';
import { cx } from '@/lib/cx';
import { useLoaded } from '@/lib/hooks';
import { stationBn, stationEn, stationName } from '@/lib/railway';
import { dateShort, moment, number, timeWithSeconds } from '@/lib/time';
import { useApp, type AttemptRecord } from '@/store/app';
import { useToasts } from '@/store/toasts';
import { Empty, PageHead, PageSkeleton, SourceTag, Status, type Tone } from '../ui/bits';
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
  const { t, locale, href } = useT();
  const loaded = useLoaded();
  const { records, clearRecords } = useApp();
  const show = useToasts((s) => s.show);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [asking, setAsking] = useState(false);
  if (!loaded) return <PageSkeleton />;
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = records.filter(FILTERS[filter]).filter((r) => { const h = haystack(r); return words.every((w) => h.includes(w)); });

  const cols = 'lg:grid-cols-[minmax(0,1.5fr)_7rem_minmax(0,1.2fr)_minmax(0,1.3fr)_2.5rem]';

  return (
    <>
      <PageHead title={t.history.title} lead={t.history.lead}>{!!records.length && <Button look="quiet" onClick={() => setAsking(true)}>{t.history.clear}</Button>}</PageHead>
      {records.length ? (
        <section aria-label={t.history.title} className="rounded-panel border bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b px-3 py-2 sm:px-5">
            <div role="group" aria-label={t.history.filter} className="no-scrollbar -ml-2 flex max-w-full overflow-x-auto p-1">
              {(Object.keys(FILTERS) as Filter[]).map((f) => <button key={f} type="button" aria-pressed={f === filter} onClick={() => setFilter(f)} className={cx('flex min-h-9 shrink-0 items-center gap-2 rounded-control px-3 text-sm font-medium transition-colors', f === filter ? 'bg-tint text-tint-ink' : 'text-soft hover:text-ink')}>{t.history[f]}<span aria-hidden className="figure text-xs opacity-80">{number(locale, records.filter(FILTERS[f]).length)}</span></button>)}
            </div>
            <div className="relative grow lg:max-w-xs"><MagnifyingGlassIcon size={16} aria-hidden className="absolute top-1/2 left-3 -translate-y-1/2 text-soft" /><input type="search" aria-label={t.history.search} placeholder={t.history.search} value={query} onChange={(e) => setQuery(e.target.value)} className={cx(inputClass(), '!min-h-9.5 pl-9 !text-sm')} /></div>
          </div>
          {shown.length ? <>
            <div aria-hidden className={cx('hidden gap-4 border-b bg-canvas px-5 py-2 text-xs text-soft lg:grid', cols)}><span>{t.history.trip}</span><span>{t.history.seats}</span><span>{t.history.result}</span><span>{t.history.when}</span></div>
            <ul className="divide-y">{shown.map((r) => <Entry key={r.id} record={r} cols={cols} />)}</ul>
          </> : <div className="px-5 py-14 text-center"><h2 className="text-lg">{t.history.noMatch}</h2><p className="mt-1 text-soft">{t.history.noMatchBody}</p></div>}
        </section>
      ) : <Empty title={t.history.empty} body={t.history.emptyBody}><ButtonLink href={href('/app/trip')}>{t.home.planTrip}</ButtonLink></Empty>}
      <Dialog open={asking} onClose={() => setAsking(false)} title={t.history.clearSure} footer={<><Button look="quiet" onClick={() => setAsking(false)}>{t.common.cancel}</Button><Button look="danger" onClick={() => { clearRecords(); setAsking(false); show({ tone: 'info', title: t.history.cleared }); }}>{t.history.clear}</Button></>}><p className="text-soft">{t.history.clearBody}</p></Dialog>
    </>
  );
}

export function outcomeOf(r: AttemptRecord): ['outcomePractice' | 'outcomePaid' | 'outcomeNot' | 'outcomeUnknown' | 'outcomeStopped', Tone] | null {
  if (r.source === 'simulated') return ['outcomePractice', 'warn'];
  if (r.outcome === 'paid') return ['outcomePaid', 'good'];
  if (r.outcome === 'not-paid') return ['outcomeNot', 'idle'];
  if (r.status === 'held') return ['outcomeUnknown', 'now'];
  return r.status === 'stopped' ? ['outcomeStopped', 'idle'] : null;
}

function Entry({ record: r, cols }: { record: AttemptRecord; cols: string }) {
  const { t, locale } = useT();
  const [open, setOpen] = useState(false);
  const outcome = outcomeOf(r);
  return (
    <li>
      <div className={cx('relative grid gap-x-4 gap-y-1.5 px-5 py-4 text-sm max-lg:pr-16 lg:items-center', cols)}>
        <div><h2 className="font-sans text-base font-semibold tracking-normal [font-stretch:100%]">{stationName(locale, r.from)} {t.common.to} {stationName(locale, r.to)}</h2><p className="text-soft">{dateShort(locale, r.date)}</p></div>
        <p className="figure font-semibold">{r.held.join(', ') || <span className="text-soft max-lg:hidden">–</span>}</p>
        <div>{outcome ? <Status tone={outcome[1]}>{t.history[outcome[0]]}</Status> : <Status tone="now" live>{r.status === 'armed' ? t.booking.armed : t.booking.watching}</Status>}{r.reference && <p className="pl-4 text-soft">{fmt(t.history.reference, { ref: r.reference })}</p>}</div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-soft"><time dateTime={new Date(r.at).toISOString()}>{moment(locale, r.at)}</time><SourceTag kind={r.source} /></div>
        <button type="button" aria-expanded={open} aria-label={`${t.history.details}: ${stationName(locale, r.from)}, ${stationName(locale, r.to)}, ${moment(locale, r.at)}`} title={t.history.details} onClick={() => setOpen(!open)} className="grid size-10 place-items-center rounded-control text-soft hover:bg-sunken hover:text-ink max-lg:absolute max-lg:top-3 max-lg:right-3"><CaretRightIcon size={16} aria-hidden className={cx('transition-transform', open && 'rotate-90')} /></button>
      </div>
      <AnimatePresence initial={false}>{open && (
        <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
          <div className="grid gap-6 border-t bg-canvas px-5 py-4 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <ol className="text-sm">{r.log.map(([at, m], i) => <li key={i} className="grid grid-cols-[4.5rem_1fr] gap-3 py-1"><time className="figure text-soft">{timeWithSeconds(locale, at)}</time><span>{engineText(locale, m)}</span></li>)}</ol>
            {r.source === 'live' && r.status === 'held' && <div><h3 className="mb-3">{t.booking.didYouPay}</h3><Outcome record={r} /></div>}
          </div>
        </motion.div>
      )}</AnimatePresence>
    </li>
  );
}
