'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowSquareOutIcon, HandPalmIcon, HourglassIcon, ShieldCheckIcon, SignInIcon } from '@phosphor-icons/react';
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
import { Empty, PageHead, PageSkeleton, SourceTag } from '../ui/bits';
import { Button, ButtonLink } from '../ui/button';
import { Countdown } from '../ui/countdown';
import { Dialog } from '../ui/dialog';
import { Outcome } from './outcome';
import { StageTracker } from './stages';
import { OpeningClock, Route, TripFacts } from './trip-card';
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

  return (
    <>
      <PageHead title={t.booking.title}>{state && run.status !== 'idle' && <SourceTag kind={state.source} />}</PageHead>
      <div className="grid gap-10 lg:grid-cols-[1.75fr_1fr]">
        <div className="min-w-0 space-y-9">
          {!state && <Empty title={t.booking.needEngine} body={t.booking.needEngineBody}><ButtonLink href={href('/app/connect')}>{t.engine.connectNow}</ButtonLink></Empty>}

          {state && run.status === 'idle' && (
            <section className="rounded-surface bg-surface p-6 shadow-lift sm:p-8">
              <OpeningClock trip={trip} />
              <h2 className="mt-7 text-lg">{t.booking.prepare}</h2>
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-soft marker:text-line-strong">{t.booking.prepItems.map((x) => <li key={x}>{x}</li>)}</ul>
              <div className="mt-7 flex flex-wrap gap-3">
                <Button size="lg" disabled={busy} onClick={start}>{engine?.kind === 'practice' ? t.booking.rehearse : early ? t.booking.ready : t.booking.now}</Button>
                {engine?.testAlert && <Button size="lg" look="quiet" onClick={() => act(async () => { await engine.testAlert!(); useToasts.getState().show({ tone: 'info', title: t.booking.testSent }); })}>{t.booking.testAlert}</Button>}
              </div>
            </section>
          )}

          {state && run.status !== 'idle' && <StageTracker run={run} />}
          {state && live && <Live run={run} onStop={() => setAsking(true)} onTab={engine?.showRailwayTab && (() => act(() => engine.showRailwayTab!()))} />}

          {run.status === 'held' && state && (
            <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className={practice ? 'rounded-surface border bg-surface p-6 sm:p-8' : 'rounded-surface bg-board p-6 text-board-ink sm:p-8'}>
              <h2 className="text-2xl">{practice ? t.booking.heldPracticeTitle : t.booking.heldTitle}</h2>
              <ul className="mt-4 flex flex-wrap gap-2">{run.held?.map((s) => <li key={s} className="nums rounded-board border-2 border-current px-3.5 py-1.5 text-lg font-semibold">{s}</li>)}</ul>
              <p className="mt-4 max-w-[60ch]">{practice ? t.booking.heldPracticeBody : t.booking.heldBody}</p>
              {!practice && <ol className="mt-5 list-decimal space-y-1.5 pl-5">{t.booking.paySteps.map((x) => <li key={x}>{x}</li>)}</ol>}
              <div className="mt-6 flex flex-wrap gap-3">
                {!practice && (engine?.showRailwayTab ? <Button size="lg" className="!bg-board-ink !text-board" icon={<ArrowSquareOutIcon size={20} aria-hidden />} onClick={() => act(() => engine.showRailwayTab!())}>{t.booking.openTab}</Button> : <p className="font-medium">{t.booking.openTabAgent}</p>)}
                {practice && <Button onClick={() => act(() => engine!.done())}>{t.booking.done}</Button>}
              </div>
            </motion.section>
          )}
          {run.status === 'held' && !practice && record && <Outcome record={record} onDone={() => act(() => engine!.done())} />}

          {run.status === 'stopped' && state && (
            <section className="rounded-surface border bg-surface p-6 sm:p-8">
              <h2 className="text-xl">{t.booking.stopped}</h2><p className="mt-2 text-soft">{engineText(locale, run.message)}</p>
              <div className="mt-6 flex flex-wrap gap-3"><Button disabled={busy || !!problems.length} onClick={start}>{t.booking.again}</Button><Button look="quiet" onClick={() => act(() => engine!.done())}>{t.booking.newTrip}</Button></div>
            </section>
          )}
          {problem && <p role="alert" className="rounded-control bg-bad-tint p-4 text-bad">{problem}</p>}
          {state && run.status !== 'idle' && <Log run={run} />}
          {state && !live && run.status !== 'held' && engine?.findWays && <Ways trip={trip} early={early} />}
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <h2 className="mb-4 text-lg">{t.trip.summary}</h2>
          <Route from={shownTrip.from} to={shownTrip.to} size="sm" />
          <div className="mt-6"><TripFacts trip={shownTrip} /></div>
          {run.status === 'idle' && <div className="mt-5 flex flex-wrap gap-2.5"><ButtonLink href={href('/app/trip')} look="quiet">{t.home.change}</ButtonLink><ButtonLink href={href('/app/seats')} look="plain">{t.trip.next}</ButtonLink></div>}
        </aside>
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
    <section className="overflow-hidden rounded-surface bg-coach text-coach-ink on-coach dark:border">
      <div className="p-6 sm:p-8">
        <p className="text-coach-soft">{waiting ? t.booking.until : t.booking.watching}</p>
        {waiting && run.openAt ? <><Countdown at={run.openAt} offset={run.clockOffset} className="mt-1 text-4xl sm:text-5xl" /><p className="mt-3 text-sm text-coach-soft">{run.clockOffset === undefined ? t.booking.byDeviceClock : t.booking.byRailwayClock}</p></> : null}
        <div aria-hidden className="relative mt-4 min-h-[4.2rem] sm:min-h-14">
          <AnimatePresence mode="popLayout" initial={false}><motion.p key={text} className="text-xl font-medium sm:text-2xl" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -14 }} transition={{ duration: 0.22 }}>{text}</motion.p></AnimatePresence>
        </div>
        <div className="mt-5 flex flex-wrap gap-3"><Button look="coach" icon={<HandPalmIcon size={18} aria-hidden />} onClick={onStop}>{t.booking.stop}</Button>{onTab && <Button look="coach" icon={<ArrowSquareOutIcon size={18} aria-hidden />} onClick={onTab}>{t.booking.railwayTab}</Button>}</div>
      </div>
      {need && Icon && (
        <div role="alert" className="flex gap-4 bg-board p-5 text-board-ink sm:px-8"><Icon size={28} weight="fill" aria-hidden className="shrink-0" /><div><p className="text-lg font-semibold">{t.booking[title!]}</p><p>{t.booking[body!]}</p></div></div>
      )}
      {/* Says that it is still working. It claims no progress, because none is known. */}
      {!waiting && !need && <div aria-hidden className="h-1.5 bg-coach-deep"><i className="block h-full w-1/3 animate-[running-light_1.8s_linear_infinite] bg-board" /></div>}
    </section>
  );
}

function Log({ run }: { run: Run }) {
  const { t, locale } = useT();
  const box = useRef<HTMLOListElement>(null);
  const lines = run.log ?? [];
  useEffect(() => { if (box.current) box.current.scrollTop = 0; }, [lines.length]);
  return (
    <section aria-labelledby="log"><h2 id="log" className="mb-3 text-lg">{t.booking.log}</h2>
      {lines.length ? <ol ref={box} tabIndex={0} aria-label={t.booking.log} className="thin-scroll max-h-80 divide-y overflow-y-auto border-y">{lines.toReversed().map(([at, message], i) => (
        <li key={lines.length - i} className="grid grid-cols-[5.5rem_1fr] gap-3 py-2.5 text-sm"><time className="nums text-soft">{timeWithSeconds(locale, at)}</time><span>{engineText(locale, message)}</span></li>
      ))}</ol> : <p className="text-soft">{t.booking.logEmpty}</p>}
      {!!run.errors && <p className="mt-2 text-sm text-soft">{fmt(t.booking.errors, { n: number(locale, run.errors) })}</p>}
    </section>
  );
}
