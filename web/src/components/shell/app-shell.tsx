'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { BellIcon, ClockCounterClockwiseIcon, DotsThreeIcon, GearIcon, HouseIcon, ListIcon, PathIcon, PlugsConnectedIcon, PlugsIcon, SeatIcon, TicketIcon, UsersIcon, WarningCircleIcon, FlaskIcon } from '@phosphor-icons/react';
import { fmt } from '@/i18n/config';
import { useT } from '@/i18n/context';
import { cx } from '@/lib/cx';
import { number } from '@/lib/time';
import { useApp } from '@/store/app';
import { useEngine } from '@/store/engine';
import { Dialog } from '../ui/dialog';
import { IconButton } from '../ui/button';
import { Logo } from '../ui/logo';
import { LanguageSwitch, ThemeButton } from './controls';

const PAGES = [
  ['home', '/app', HouseIcon], ['trip', '/app/trip', PathIcon], ['seats', '/app/seats', SeatIcon], ['booking', '/app/booking', TicketIcon],
  ['passengers', '/app/passengers', UsersIcon], ['history', '/app/history', ClockCounterClockwiseIcon], ['notifications', '/app/notifications', BellIcon],
  ['connect', '/app/connect', PlugsIcon], ['settings', '/app/settings', GearIcon],
] as const;
type Page = (typeof PAGES)[number];

const useCurrent = () => { const path = usePathname().replace(/^\/(en|bn)/, '').replace(/\/$/, ''); return (to: string) => path === to; };
const useUnread = () => useApp((s) => s.notes.filter((n) => !n.read).length);
/** A booking is running, so the way back to it should be easy to see. */
const useRunning = () => useEngine((s) => ['armed', 'watching', 'held'].includes(s.state?.run.status ?? ''));

function Badge({ page, className }: { page: Page[0]; className?: string }) {
  const { locale } = useT();
  const unread = useUnread();
  const running = useRunning();
  if (page === 'notifications' && unread) return <span className={cx('nums grid h-5 min-w-5 place-items-center rounded-full bg-board px-1 text-xs font-semibold text-board-ink', className)}>{number(locale, unread)}</span>;
  if (page === 'booking' && running) return <span className={cx('size-2.5 rounded-full bg-good', className)}><span className="absolute inset-0 animate-ping rounded-full bg-good opacity-60" /></span>;
  return null;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { t, locale, href } = useT();
  const current = useCurrent();
  const narrow = useApp((s) => s.prefs.sidebarNarrow);
  const setPrefs = useApp((s) => s.setPrefs);
  const [more, setMore] = useState(false);
  const unread = useUnread();
  const tabs = PAGES.slice(0, 4);
  const rest = PAGES.slice(4);

  return (
    <div className="flex min-h-dvh">
      <aside className={cx('sticky top-0 hidden h-dvh shrink-0 flex-col border-r bg-surface px-3 py-4 transition-[width] duration-300 ease-settle lg:flex', narrow ? 'w-[4.75rem]' : 'w-62')}>
        <Link href={href('')} className="mb-6 flex min-h-11 items-center overflow-hidden rounded-control px-2.5"><Logo name={t.brand} narrow={narrow} /></Link>
        <nav aria-label={t.nav.main} className="flex grow flex-col gap-0.5">
          {PAGES.map(([name, to, Icon]) => {
            const on = current(to);
            return (
              <Link key={name} href={href(to)} aria-current={on ? 'page' : undefined} title={narrow ? t.nav[name] : undefined}
                className={cx('relative flex min-h-11 items-center gap-3 rounded-control px-4 text-sm font-medium transition-colors', on ? 'text-tint-ink' : 'text-soft hover:bg-sunken hover:text-ink', name === 'passengers' && 'mt-5')}>
                {on && <motion.span layoutId="side" className="absolute inset-0 rounded-control bg-tint"><span className="absolute inset-y-2.5 left-0 w-1 rounded-r-full bg-board" /></motion.span>}
                <Icon size={20} weight={on ? 'fill' : 'regular'} className="relative shrink-0" aria-hidden />
                <span className={cx('relative grow whitespace-nowrap', narrow && 'sr-only')}>{t.nav[name]}</span>
                <Badge page={name} className={narrow ? 'absolute top-1.5 right-1.5' : 'relative'} />
              </Link>
            );
          })}
        </nav>
        <IconButton label={narrow ? t.nav.expand : t.nav.collapse} onClick={() => setPrefs({ sidebarNarrow: !narrow })} className="ml-1 text-soft"><ListIcon size={20} /></IconButton>
      </aside>

      <div className="flex min-w-0 grow flex-col">
        <PracticeStrip />
        <header className="sticky top-0 z-30 flex h-16 items-center gap-1 border-b bg-canvas/95 px-4 sm:px-6 lg:px-10">
          <Link href={href('')} className="mr-auto lg:hidden"><Logo name={t.brand} className="[&>span]:max-[430px]:sr-only" /></Link>
          <EngineChip className="mr-auto max-lg:hidden" />
          <LanguageSwitch />
          <ThemeButton />
          <Link href={href('/app/notifications')} aria-label={unread ? `${t.nav.notifications}, ${fmt(t.notifications.unread, { n: number(locale, unread) })}` : t.nav.notifications} title={t.nav.notifications} className="relative grid size-11 place-items-center rounded-control hover:bg-sunken">
            <BellIcon size={20} aria-hidden /><Badge page="notifications" className="absolute top-0.5 right-0" />
          </Link>
        </header>
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl grow px-4 pt-7 pb-32 outline-none sm:px-6 lg:px-10 lg:pt-10 lg:pb-16">{children}</main>
      </div>

      <nav aria-label={t.nav.main} className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
        {tabs.map(([name, to, Icon]) => {
          const on = current(to);
          return (
            <Link key={name} href={href(to)} aria-current={on ? 'page' : undefined} className={cx('relative flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs font-medium', on ? 'text-ink' : 'text-soft')}>
              {on && <motion.span layoutId="tab" className="absolute inset-x-3 top-0 h-1 rounded-b-full bg-board" />}
              <Icon size={22} weight={on ? 'fill' : 'regular'} aria-hidden />{t.nav[name]}<Badge page={name} className="absolute top-2.5 left-[calc(50%+.6rem)]" />
            </Link>
          );
        })}
        <button type="button" aria-haspopup="dialog" onClick={() => setMore(true)} className={cx('relative flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs font-medium', rest.some(([, to]) => current(to)) ? 'text-ink' : 'text-soft')}>
          {rest.some(([, to]) => current(to)) && <motion.span layoutId="tab" className="absolute inset-x-3 top-0 h-1 rounded-b-full bg-board" />}
          <DotsThreeIcon size={22} weight="bold" aria-hidden />{t.common.moreInfo}
        </button>
      </nav>
      <Dialog open={more} onClose={() => setMore(false)} title={t.common.menu}>
        <EngineChip className="mb-3" onGo={() => setMore(false)} />
        <ul className="-mx-3">{rest.map(([name, to, Icon]) => (
          <li key={name}><Link href={href(to)} onClick={() => setMore(false)} aria-current={current(to) ? 'page' : undefined} className={cx('flex min-h-13 items-center gap-4 rounded-control px-3 font-medium', current(to) ? 'bg-tint text-tint-ink' : 'hover:bg-sunken')}><Icon size={22} aria-hidden /><span className="grow">{t.nav[name]}</span><Badge page={name} className="relative" /></Link></li>
        ))}</ul>
      </Dialog>
    </div>
  );
}

function EngineChip({ className, onGo }: { className?: string; onGo?: () => void }) {
  const { t, href } = useT();
  const { engine, state, settled } = useEngine();
  if (!engine || !settled) return <span className={cx('text-sm text-soft', className)}>{t.common.loading}</span>;
  const Icon = !state ? WarningCircleIcon : state.source === 'simulated' ? FlaskIcon : PlugsConnectedIcon;
  return (
    <Link href={href('/app/connect')} onClick={onGo} className={cx('inline-flex min-h-11 items-center gap-2 rounded-control px-3 text-sm font-medium hover:bg-sunken lg:-ml-3', className)}>
      <Icon size={18} weight="fill" aria-hidden className={!state ? 'text-soft' : state.source === 'simulated' ? 'text-warn' : 'text-good'} />
      {!state ? t.engine.none : engine.kind === 'practice' ? t.engine.practice : fmt(t.engine.connected, { engine: t.engine[engine.kind] })}
      {!state && <span className="text-link underline underline-offset-4">{t.engine.connectNow}</span>}
    </Link>
  );
}

/** Stays on every page while results are invented, so nobody takes them for real ones. */
function PracticeStrip() {
  const { t, href } = useT();
  const { engine, state } = useEngine();
  if (state?.source !== 'simulated') return null;
  return (
    <p role="note" className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-board px-4 py-2 text-center text-xs text-board-ink sm:text-sm">
      <span>{engine?.kind === 'practice' ? t.engine.practiceNote : t.engine.agentSimNote}</span>
      <Link href={href('/app/connect')} className="font-medium underline underline-offset-4">{t.engine.leavePractice}</Link>
    </p>
  );
}
