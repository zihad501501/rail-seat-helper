'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowSquareOutIcon, CheckIcon, HandPalmIcon, HourglassIcon, ShieldCheckIcon, SignInIcon } from '@phosphor-icons/react';
import { SeatCore } from '@/engine/vendor/core';
import type { Run } from '@/engine/types';
import { fmt } from '@/i18n/config';
import { useT } from '@/i18n/context';
import { engineText, needsPerson } from '@/i18n/engine-text';
import { useLoaded, useNow } from '@/lib/hooks';
import { number, timeWithSeconds } from '@/lib/time';
import { tripProblems, withNames } from '@/lib/trip';
import { useApp } from '@/store/app';
import { useEngine } from '@/store/engine';
import { usePassengers } from '@/store/passengers';
import { useToasts } from '@/store/toasts';
import { cx } from '@/lib/cx';
import { Alert, Empty, PageHead, PageSkeleton, Panel, Route, SourceTag } from '../ui/bits';
import { Button, ButtonLink } from '../ui/button';
import { Countdown } from '../ui/countdown';
import { Dialog } from '../ui/dialog';
import { Outcome } from './outcome';
import { StageTracker } from './stages';
import { OpeningClock, TripFacts } from './trip-card';
import { useAct } from './use-act';
import { Ways } from './ways';

export function BookingPage() {
  const { t, locale, href } = useT();
  const loaded = useLoaded();
  const now = useNow(1000);
  const { trip, companions, records } = useApp();
  const passengers = usePassengers((s) => s.list);
  const { engine, state, settled } = useEngine();
  const { act, busy, problem } = useAct();
  const [asking, setAsking] = useState(false);
  if (!loaded || !settled || now === null) return <PageSkeleton />;

  const run = state?.run ?? { status: 'idle' as const };
  const problems = tripProblems(trip, now);
  const shownTrip = run.status !== 'idle' && state?.settings ? state.settings : trip;
  const practice = state?.source === 'simulated';
  const live = run.status === 'armed' || run.status === 'watching';

  if (run.status === 'idle' && problems.length) {
    return <><PageHead title={t.booking.title} /><Empty title={t.booking.needTrip} body={problems.map((p) => t.problems[p]).join(' ')}><ButtonLink href={href('/app/trip')}>{t.home.planTrip}</ButtonLink></Empty></>;
  }
  const start = () => act(() => engine!.start(withNames(trip, companions, passengers)));
  const early = SeatCore.openingTime(trip.date, trip.openTime) > now;
  const record = records.find((r) => r.id === `${engine?.kind}:${run.startedAt}`);

  const primary = engine?.kind === 'practice' ? t.booking.rehearse : early ? t.booking.ready : t.booking.now;

  return (
    <>
      <PageHead title={t.booking.title}>{state && <SourceTag kind={state.source} />}</PageHead>
      {!state && <div className="mb-4"><Empty title={t.booking.needEngine} body={t.booking.needEngineBody}><ButtonLink href={href('/app/connect')}>{t.engine.connectNow}</ButtonLink></Empty></div>}

      {state && (
        <section aria-label={t.booking.title} className="on-deep overflow-hidden rounded-panel bg-deep text-deep-ink dark:border dark:border-deep-line">
          {practice && <div aria-hidden className="h-2 bg-[repeating-linear-gradient(135deg,#f2c46b_0_3px,transparent_3px_10px)]" />}
          <div className="border-b border-deep-line px-5 py-4 sm:px-8"><StageTracker run={run} deep /></div>
          <div className="grid lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <div className="flex min-w-0 flex-col justify-center px-5 py-8 sm:px-8 sm:py-11">
              {run.status === 'idle' && <>
                <OpeningClock trip={trip} deep size="text-[clamp(1.7rem,9vw,3.75rem)]" />
                <div className="mt-8 flex flex-wrap gap-2.5">
                  <Button size="lg" look="light" disabled={busy} onClick={start}>{primary}</Button>
                  {engine?.testAlert && <Button size="lg" look="ghost" onClick={() => act(async () => { await engine.testAlert!(); useToasts.getState().show({ tone: 'info', title: t.booking.testSent }); })}>{t.booking.testAlert}</Button>}
                </div>
              </>}
              {live && <Live run={run} onStop={() => setAsking(true)} onTab={engine?.showRailwayTab && (() => act(() => engine.showRailwayTab!()))} />}
              {run.status === 'held' && (
                <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
                  <h2 className="text-3xl sm:text-4xl">{practice ? t.booking.heldPracticeTitle : t.booking.heldTitle}</h2>
                  <ul className="mt-5 flex flex-wrap gap-2">{run.held?.map((s) => <li key={s} className={cx('figure rounded-control px-4 py-2 text-xl font-semibold', practice ? 'border border-dashed border-deep-soft' : 'bg-signal text-white [text-shadow:0_1px_1px_rgb(0_0_0/.25)]')}>{s}</li>)}</ul>
                  <p className="mt-5 max-w-[58ch] text-deep-soft">{practice ? t.booking.heldPracticeBody : t.booking.heldBody}</p>
                  <div className="mt-7 flex flex-wrap gap-2.5">
                    {!practice && (engine?.showRailwayTab ? <Button size="lg" look="light" icon={<ArrowSquareOutIcon size={20} aria-hidden />} onClick={() => act(() => engine.showRailwayTab!())}>{t.booking.openTab}</Button> : <p className="font-medium">{t.booking.openTabAgent}</p>)}
                    {practice && <Button look="light" size="lg" onClick={() => act(() => engine!.done())}>{t.booking.done}</Button>}
                  </div>
                </motion.div>
              )}
              {run.status === 'stopped' && <>
                <h2 className="text-3xl">{t.booking.stopped}</h2><p className="mt-3 text-deep-soft">{engineText(locale, run.message)}</p>
                <div className="mt-7 flex flex-wrap gap-2.5"><Button look="light" size="lg" disabled={busy || !!problems.length} onClick={start}>{t.booking.again}</Button><Button look="ghost" size="lg" onClick={() => act(() => engine!.done())}>{t.booking.newTrip}</Button></div>
              </>}
            </div>
            <aside aria-label={t.trip.summary} className="border-deep-line bg-deep-2 px-5 py-6 max-lg:border-t sm:px-8 lg:border-l">
              <Route from={shownTrip.from} to={shownTrip.to} />
              <TripFacts trip={shownTrip} deep className="mt-4" />
              {run.status === 'idle' && <div className="mt-4 flex flex-wrap gap-2"><ButtonLink href={href('/app/trip')} look="ghost" size="sm">{t.home.change}</ButtonLink><ButtonLink href={href('/app/seats')} look="ghost" size="sm">{t.trip.next}</ButtonLink></div>}
            </aside>
          </div>
        </section>
      )}
      {problem && <Alert tone="bad" className="mt-4">{problem}</Alert>}

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        {run.status === 'held' && !practice && record && <Panel id="outcome" title={t.booking.didYouPay}><Outcome record={record} onDone={() => act(() => engine!.done())} /></Panel>}
        {run.status === 'held' && !practice && <Panel id="pay" title={t.trip.options}><ol className="space-y-3">{t.booking.paySteps.map((x, i) => <li key={x} className="flex gap-3"><span aria-hidden className="figure grid size-6 shrink-0 place-items-center rounded-tag bg-tint text-sm font-semibold text-tint-ink">{number(locale, i + 1)}</span>{x}</li>)}</ol></Panel>}
        {state && run.status === 'idle' && <Panel id="prepare" title={t.booking.prepare} className="lg:col-span-2"><ul className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-4">{t.booking.prepItems.map((x) => <li key={x} className="flex gap-3"><CheckIcon size={16} weight="bold" aria-hidden className="mt-1 shrink-0 text-link" />{x}</li>)}</ul></Panel>}
        {state && run.status !== 'idle' && <Log run={run} />}
        {state && !live && run.status !== 'held' && engine?.findWays && <Ways trip={trip} early={early} className={run.status === 'idle' ? 'lg:col-span-2' : ''} />}
      </div>
      <Dialog open={asking} onClose={() => setAsking(false)} title={t.booking.stopSure} footer={<><Button look="quiet" onClick={() => setAsking(false)}>{t.booking.keep}</Button><Button look="danger" onClick={() => { setAsking(false); void act(() => engine!.stop()); }}>{t.booking.stop}</Button></>}>
        <p className="text-soft">{t.booking.stopBody}</p>
      </Dialog>
      <p className="sr-only" role="status">{live ? engineText(locale, run.message) : ''}</p>
    </>
  );
}

const NEEDS = { signin: ['signinTitle', 'signinBody', SignInIcon], check: ['checkTitle', 'checkBody', ShieldCheckIcon], slow: ['slowTitle', 'slowBody', HourglassIcon] } as const;

function Live({ run, onStop, onTab }: { run: Run; onStop: () => void; onTab?: () => void }) {
  const { t, locale } = useT();
  const need = needsPerson(run.message);
  const waiting = run.status === 'armed';
  const text = engineText(locale, run.message);
  const [title, body, Icon] = need ? NEEDS[need] : [];
  return (
    <>
      <p className="text-sm text-deep-soft">{waiting ? t.booking.until : t.booking.watching}</p>
      {waiting && run.openAt ? <><Countdown at={run.openAt} offset={run.clockOffset} className="mt-2 text-[clamp(1.7rem,9vw,3.75rem)]" /><p className="mt-3 text-sm text-deep-soft">{run.clockOffset === undefined ? t.booking.byDeviceClock : t.booking.byRailwayClock}</p></> : null}
      <div aria-hidden className="relative mt-5 min-h-16">
        <AnimatePresence mode="popLayout" initial={false}><motion.p key={text} className={cx('font-medium', waiting ? 'text-lg' : 'display text-2xl sm:text-3xl')} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }}>{text}</motion.p></AnimatePresence>
      </div>
      {need && Icon && <div role="alert" className="mt-4 flex gap-4 rounded-control bg-white p-4 text-[#0f1531]"><Icon size={26} weight="fill" aria-hidden className="shrink-0 text-[#b52f0d]" /><div><p className="font-semibold">{t.booking[title!]}</p><p className="text-sm">{t.booking[body!]}</p></div></div>}
      <div className="mt-5 flex flex-wrap gap-2.5">{onTab && <Button look={need ? 'light' : 'ghost'} icon={<ArrowSquareOutIcon size={18} aria-hidden />} onClick={onTab}>{t.booking.railwayTab}</Button>}<Button look="ghost" icon={<HandPalmIcon size={18} aria-hidden />} onClick={onStop}>{t.booking.stop}</Button></div>
    </>
  );
}

function Log({ run }: { run: Run }) {
  const { t, locale } = useT();
  const box = useRef<HTMLOListElement>(null);
  const lines = run.log ?? [];
  useEffect(() => { if (box.current) box.current.scrollTop = 0; }, [lines.length]);
  return (
    <Panel id="log" className="lg:only:col-span-2" flush title={t.booking.log} side={!!run.errors && <span className="text-sm text-soft">{fmt(t.booking.errors, { n: number(locale, run.errors) })}</span>}>
      {lines.length ? <ol ref={box} tabIndex={0} aria-label={t.booking.log} className="thin-scroll max-h-80 overflow-y-auto px-5 py-3">{lines.toReversed().map(([at, message], i) => (
        <li key={lines.length - i} className="grid grid-cols-[4.5rem_1fr] gap-3 py-1.5 text-sm first:font-medium"><time className="figure font-normal text-soft">{timeWithSeconds(locale, at)}</time><span>{engineText(locale, message)}</span></li>
      ))}</ol> : <p className="p-5 text-sm text-soft">{t.booking.logEmpty}</p>}
    </Panel>
  );
}
