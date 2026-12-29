'use client';

import Image from 'next/image';
import Link from 'next/link';
import { AndroidLogoIcon, CheckIcon, PuzzlePieceIcon, WindowsLogoIcon, XIcon } from '@phosphor-icons/react';
import { useT } from '@/i18n/context';
import { OFFICIAL_URL, REPO_URL } from '@/lib/site';
import { useApp } from '@/store/app';
import { selectEngine } from '@/store/engine';
import line from '../../../public/photos/srimangal-line.webp';
import { Track } from '../ui/bits';
import { buttonClass, ButtonLink } from '../ui/button';
import { Logo } from '../ui/logo';

export function Safety() {
  const { t } = useT();
  const lists = [[t.landing.doesTitle, t.landing.does, CheckIcon, 'text-good'], [t.landing.doesntTitle, t.landing.doesnt, XIcon, 'text-bad']] as const;
  return (
    <section id="safety" className="relative isolate overflow-hidden">
      <Image src={line} alt="" fill placeholder="blur" sizes="100vw" className="-z-10 object-cover object-[0%_60%] dark:brightness-[.45] dark:saturate-[.8]" />
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-8 sm:py-28">
        <div className="rounded-surface bg-surface p-6 shadow-high sm:p-10 lg:ml-auto lg:max-w-4xl lg:p-12">
          <h2 className="text-3xl">{t.landing.safetyTitle}</h2>
          <p className="mt-3 max-w-[58ch] text-soft">{t.landing.safetyLead}</p>
          <div className="mt-9 grid gap-x-12 gap-y-9 md:grid-cols-2">
            {lists.map(([title, items, Icon, colour]) => (
              <div key={title}><h3 className="text-lg">{title}</h3>
                <ul className="mt-3 space-y-3">{items.map((x) => <li key={x} className="flex gap-3"><Icon size={18} weight="bold" aria-hidden className={`mt-1 shrink-0 ${colour}`} /><span>{x}</span></li>)}</ul></div>
            ))}
          </div>
          <p className="mt-9 border-t pt-6 font-medium">{t.landing.noPromise}</p>
        </div>
      </div>
    </section>
  );
}

export function GetIt() {
  const { t, href } = useT();
  const setPrefs = useApp((s) => s.setPrefs);
  const [first, ...others] = t.landing.ways;
  const icons = [WindowsLogoIcon, AndroidLogoIcon];
  const files = [`${REPO_URL}/tree/main/windows_app`, `${REPO_URL}/tree/main/android_app`];
  return (
    <section id="get" className="mx-auto max-w-7xl px-4 py-20 sm:px-8 sm:py-28">
      <h2 className="text-3xl sm:text-4xl">{t.landing.getTitle}</h2>
      <p className="mt-3 max-w-[60ch] text-lg text-soft">{t.landing.getLead}</p>
      <div className="mt-10 grid gap-x-14 gap-y-8 lg:grid-cols-[1.2fr_1fr]">
        <div className="on-coach flex flex-col items-start rounded-surface bg-coach p-7 text-coach-ink sm:p-10 dark:border dark:bg-surface">
          <PuzzlePieceIcon size={40} className="text-board" aria-hidden />
          <h3 className="mt-8 text-2xl">{first.title}</h3>
          <p className="mt-2 mb-8 max-w-[44ch] text-coach-ink/85">{first.body}</p>
          <ButtonLink href={href('/app/connect')} look="board" size="lg">{first.action}</ButtonLink>
        </div>
        <div className="divide-y border-t">
          {others.map((way, i) => {
            const Icon = icons[i];
            return (
              <div key={way.title} className="flex gap-5 py-7">
                <Icon size={28} aria-hidden className="mt-0.5 shrink-0 text-link" />
                <div><h3 className="text-lg">{way.title}</h3><p className="mt-1 mb-2 text-soft">{way.body}</p>
                  <a href={files[i]} className="inline-flex min-h-11 items-center font-medium text-link underline underline-offset-4">{way.action}</a></div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-4 border-t pt-7"><p>{t.landing.practice}</p>
            <Link href={href('/app/trip')} onClick={() => { setPrefs({ engine: 'practice' }); selectEngine('practice'); }} className={buttonClass('quiet')}>{t.landing.practiceAction}</Link></div>
    </section>
  );
}

export function SiteFooter() {
  const { t, href } = useT();
  const link = 'inline-flex min-h-10 items-center text-coach-ink/85 underline-offset-4 hover:text-coach-ink hover:underline';
  return (
    <footer className="on-coach overflow-hidden bg-coach text-coach-ink">
      <div className="mx-auto grid max-w-7xl gap-x-16 gap-y-10 px-4 pt-14 pb-10 sm:grid-cols-2 sm:px-8 lg:grid-cols-[1fr_auto_auto]">
        <div className="sm:col-span-2 lg:col-span-1"><Logo name={t.brand} /><p className="mt-4 max-w-[46ch] text-coach-soft">{t.landing.footerNote}</p></div>
        <nav aria-label={t.landing.footerProduct}><p className="mb-1 font-medium">{t.landing.footerProduct}</p><ul>
          <li><Link className={link} href={href('/app')}>{t.landing.open}</Link></li><li><Link className={link} href={href('/app/connect')}>{t.connect.title}</Link></li><li><a className={link} href={OFFICIAL_URL}>{t.landing.official}</a></li></ul></nav>
        <nav aria-label={t.landing.footerAbout}><p className="mb-1 font-medium">{t.landing.footerAbout}</p><ul>
          <li><Link className={link} href={href('/privacy')}>{t.landing.privacy}</Link></li><li><Link className={link} href={href('/credits')}>{t.landing.credits}</Link></li><li><a className={link} href={REPO_URL}>{t.landing.source}</a></li></ul></nav>
      </div>
      <Track className="text-coach-soft/60" />
    </footer>
  );
}
