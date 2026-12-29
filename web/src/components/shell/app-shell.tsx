'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { BellIcon, GearSixIcon } from '@phosphor-icons/react';
import { SeatCore } from '@/engine/vendor/core';
import { fmt } from '@/i18n/config';
import { useT } from '@/i18n/context';
import { cx } from '@/lib/cx';
import { useLoaded, useNow } from '@/lib/hooks';
import { stationName } from '@/lib/railway';
import { dateShort, number } from '@/lib/time';
import { saleState } from '@/lib/trip';
import { useApp } from '@/store/app';
import { useEngine } from '@/store/engine';
import { Dialog } from '../ui/dialog';
import { Logo } from '../ui/logo';
import { Lamp } from '../ui/bits';
import { Countdown } from '../ui/countdown';
import { LanguageSwitch, ThemeButton } from './controls';

const TABS = [['home', '/app'], ['trip', '/app/trip'], ['seats', '/app/seats'], ['booking', '/app/booking'], ['passengers', '/app/passengers'], ['history', '/app/history']] as const;
const REST = [['passengers', '/app/passengers'], ['history', '/app/history'], ['notifications', '/app/notifications'], ['connect', '/app/connect'], ['settings', '/app/settings']] as const;

const useCurrent = () => { const path = usePathname().replace(/^\/(en|bn)/, '').replace(/\/$/, ''); return (to: string) => path === to; };
const useUnread = () => useApp((s) => s.notes.filter((n) => !n.read).length);
/** A booking is running, so the way back to it should be easy to see. */
const useRunning = () => useEngine((s) => ['armed', 'watching', 'held'].includes(s.state?.run.status ?? ''));

export function AppShell({ children }: { children: ReactNode }) {
  const { t, locale, href } = useT();
  const current = useCurrent();
  const unread = useUnread();
  const running = useRunning();
  const [more, setMore] = useState(false);
  const count = !!unread && <span className="figure grid h-4.5 min-w-4.5 place-items-center rounded-full bg-[#b52f0d] px-1 text-[.7rem] leading-none font-semibold text-white">{number(locale, unread)}</span>;
  const icon = 'relative grid size-10 place-items-center rounded-control text-soft transition-colors hover:bg-sunken hover:text-ink aria-[current]:bg-tint aria-[current]:text-tint-ink';

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b bg-surface lg:border-0">
        <div className="mx-auto flex h-14 max-w-[84rem] items-center gap-1 px-4 sm:px-8">
          <Link href={href('')} className="mr-3 flex min-h-11 items-center"><Logo name={t.brand} hideName="max-[420px]:sr-only" /></Link>
          <EngineChip className="mr-auto ml-1 max-lg:hidden" />
          <LanguageSwitch className="max-lg:ml-auto" />
          <ThemeButton />
          <Link href={href('/app/notifications')} aria-label={unread ? `${t.nav.notifications}, ${fmt(t.notifications.unread, { n: number(locale, unread) })}` : t.nav.notifications} title={t.nav.notifications} aria-current={current('/app/notifications') ? 'page' : undefined} className={icon}><BellIcon size={20} aria-hidden />{unread > 0 && <span className="absolute top-0.5 right-0">{count}</span>}</Link>
          <Link href={href('/app/settings')} aria-label={t.nav.settings} title={t.nav.settings} aria-current={current('/app/settings') ? 'page' : undefined} className={cx(icon, 'max-lg:hidden')}><GearSixIcon size={20} aria-hidden /></Link>
        </div>
      </header>

      <div className="sticky top-0 z-30 border-b bg-surface max-lg:hidden">
        <div className="mx-auto flex max-w-[84rem] items-center px-8">
          <nav aria-label={t.nav.main} className="-ml-3 flex">
            {TABS.map(([name, to]) => (
              <Link key={name} href={href(to)} aria-current={current(to) ? 'page' : undefined} className={cx('relative flex h-11 items-center gap-2 px-3 text-sm font-medium transition-colors', current(to) ? 'text-ink' : 'text-soft hover:text-ink')}>
                {t.nav[name]}{name === 'booking' && running && <Lamp tone="now" live />}
                {current(to) && <motion.span layoutId="tab" className="absolute inset-x-3 -bottom-px h-0.5 bg-brand" />}
              </Link>
            ))}
          </nav>
          <TripStrip />
        </div>
      </div>

      <PracticeStrip />
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[84rem] grow px-4 pt-7 pb-32 outline-none sm:px-8 sm:pt-9 lg:pb-16">{children}</main>

      <nav aria-label={t.nav.main} className="on-deep fixed inset-x-3 bottom-[calc(.75rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-md rounded-[14px] bg-[#0f1531] p-1.5 text-white shadow-high ring-1 ring-white/12 lg:hidden">
        <ul className="grid grid-cols-5">
          {TABS.slice(0, 4).map(([name, to]) => (
            <li key={name}><Link href={href(to)} aria-current={current(to) ? 'page' : undefined} className={cx('relative flex min-h-11 items-center justify-center rounded-[9px] text-sm font-medium', current(to) ? 'bg-white text-[#0f1531]' : 'text-[#c3cbe8]')}>{t.nav[name]}{name === 'booking' && running && <span className="absolute top-1.5 right-1.5 flex"><Lamp tone="now" live /></span>}</Link></li>
          ))}
          <li><button type="button" aria-haspopup="dialog" onClick={() => setMore(true)} className={cx('relative min-h-11 w-full rounded-[9px] text-sm font-medium', REST.some(([, to]) => current(to)) ? 'bg-white text-[#0f1531]' : 'text-[#c3cbe8]')}>{t.common.moreInfo}</button></li>
        </ul>
      </nav>
      <Dialog open={more} onClose={() => setMore(false)} title={t.common.menu}>
        <EngineChip className="mb-4 w-full rounded-control border px-3" onGo={() => setMore(false)} />
        <ul className="divide-y">{REST.map(([name, to]) => (
          <li key={name}><Link href={href(to)} onClick={() => setMore(false)} aria-current={current(to) ? 'page' : undefined} className="flex min-h-13 items-center justify-between font-medium aria-[current]:text-link">{t.nav[name]}{name === 'notifications' && count}</Link></li>
        ))}</ul>
      </Dialog>
    </div>
  );
}

function EngineChip({ className, onGo }: { className?: string; onGo?: () => void }) {
  const { t, href } = useT();
  const { engine, state, settled } = useEngine();
  if (!engine || !settled) return <span className={cx('flex min-h-10 items-center px-2.5 text-sm text-soft', className)}>{t.common.loading}</span>;
  return (
    <Link href={href('/app/connect')} onClick={onGo} className={cx('flex min-h-10 items-center gap-2.5 rounded-control px-2.5 text-sm hover:bg-sunken', className)}>
      <Lamp tone={!state ? 'idle' : state.source === 'simulated' ? 'warn' : 'good'} />
      {!state ? t.engine.none : engine.kind === 'practice' ? t.engine.practice : fmt(t.engine.connected, { engine: t.engine[engine.kind] })}
      {!state && <span className="font-medium text-link">{t.engine.connectNow}</span>}
    </Link>
  );
}

/** The trip in hand, on the pages that don't already show it. */
function TripStrip() {
  const { t, locale, href } = useT();
  const loaded = useLoaded();
  const now = useNow(1000);
  const current = useCurrent();
  const trip = useApp((s) => s.trip);
  if (!loaded || now === null || !trip.from || !trip.to || ['/app', '/app/trip', '/app/booking'].some(current)) return null;
  const waiting = trip.date && ['next', 'later'].includes(saleState(trip.date, trip.openTime, now));
  return (
    <Link href={href('/app/trip')} className="ml-auto flex h-11 items-center gap-4 text-sm hover:text-link">
      <span className="font-medium">{stationName(locale, trip.from)}<span aria-hidden className="px-1.5 text-signal-ink">–</span><span className="sr-only"> {t.common.to} </span>{stationName(locale, trip.to)}</span>
      {trip.date && <span className="text-soft">{dateShort(locale, trip.date)}</span>}
      {waiting && <span className="flex items-center gap-2 border-l pl-4 text-soft"><span>{t.home.opensIn}</span><Countdown at={SeatCore.openingTime(trip.date, trip.openTime)} labels={false} className="text-ink" /></span>}
    </Link>
  );
}

/** Stays on every page while results are invented, so nobody takes them for real ones. */
function PracticeStrip() {
  const { t, href } = useT();
  const { engine, state } = useEngine();
  if (state?.source !== 'simulated') return null;
  return (
    <div role="note" className="border-b border-warn/30 bg-warn-tint text-sm text-warn">
      <div aria-hidden className="hatch h-1.5" />
      <p className="mx-auto flex max-w-[84rem] flex-wrap items-center justify-between gap-x-6 gap-y-0.5 px-4 py-2 sm:px-8">
        <span>{engine?.kind === 'practice' ? t.engine.practiceNote : t.engine.agentSimNote}</span>
        <Link href={href('/app/connect')} className="font-medium underline underline-offset-4">{t.engine.leavePractice}</Link>
      </p>
    </div>
  );
}
