'use client';

import Link from 'next/link';
import { AndroidLogoIcon, CheckIcon, PuzzlePieceIcon, WindowsLogoIcon, XIcon } from '@phosphor-icons/react';
import { useT } from '@/i18n/context';
import { OFFICIAL_URL, REPO_URL } from '@/lib/site';
import { buttonClass, ButtonLink } from '../ui/button';
import { Logo } from '../ui/logo';
import { WRAP } from './header';
import { PracticeButton } from './hero';

export function Safety() {
  const { t } = useT();
  const list = (title: string, items: string[], Icon: typeof CheckIcon, look: string) => (
    <div><h3 className="border-b border-deep-line pb-3 text-lg">{title}</h3><ul>{items.map((x) => <li key={x} className="flex gap-3.5 border-b border-deep-line py-4"><Icon size={18} weight="bold" aria-hidden className={`mt-1 shrink-0 ${look}`} />{x}</li>)}</ul></div>
  );
  return (
    <section id="safety" className="on-deep bg-deep text-deep-ink">
      <div className={`${WRAP} py-20 sm:py-28`}>
        <h2 className="max-w-[18ch] text-3xl sm:text-4xl">{t.landing.safetyTitle}</h2>
        <p className="mt-4 max-w-[60ch] text-deep-soft">{t.landing.safetyLead}</p>
        <div className="mt-12 grid gap-x-16 gap-y-12 lg:grid-cols-2">{list(t.landing.doesTitle, t.landing.does, CheckIcon, 'text-[#8ca4ff]')}{list(t.landing.doesntTitle, t.landing.doesnt, XIcon, 'text-[#ff7452]')}</div>
        <p className="mt-10 font-medium">{t.landing.noPromise}</p>
      </div>
    </section>
  );
}

export function GetIt() {
  const { t, href } = useT();
  const icons = [PuzzlePieceIcon, WindowsLogoIcon, AndroidLogoIcon];
  const files = ['', `${REPO_URL}/tree/main/windows_app`, `${REPO_URL}/tree/main/android_app`];
  return (
    <section id="get" className="bg-surface">
      <div className={`${WRAP} py-20 sm:py-28`}>
        <h2 className="text-3xl sm:text-4xl">{t.landing.getTitle}</h2>
        <p className="mt-4 max-w-[60ch] text-soft">{t.landing.getLead}</p>
        <ul className="mt-10 border-t">{t.landing.ways.map((way, i) => {
          const Icon = icons[i];
          return (
            <li key={way.title} className="grid items-center gap-x-8 gap-y-3 border-b py-6 md:grid-cols-[2rem_minmax(0,1fr)_minmax(0,1.6fr)_auto]">
              <Icon size={26} aria-hidden className="text-link" /><h3 className="text-xl">{way.title}</h3><p className="text-soft">{way.body}</p>
              {i ? <a href={files[i]} className={buttonClass('quiet', 'md', 'justify-self-start md:min-w-52')}>{way.action}</a> : <ButtonLink href={href('/app/connect')} className="justify-self-start md:min-w-52">{way.action}</ButtonLink>}
            </li>
          );
        })}</ul>
        <div className="relative mt-16 overflow-hidden rounded-panel border border-warn/40 bg-warn-tint text-warn">
          <div aria-hidden className="hatch absolute inset-y-0 right-0 w-1/3 max-md:hidden" />
          <div className="relative p-6 sm:p-10"><h2 className="text-2xl">{t.landing.practice}</h2><p className="mt-2 mb-6 max-w-[54ch]">{t.landing.practiceBody}</p><PracticeButton /></div>
        </div>
      </div>
    </section>
  );
}

export function SiteFooter() {
  const { t, href } = useT();
  const link = 'inline-flex min-h-9 items-center text-soft hover:text-ink';
  return (
    <footer className="border-t bg-canvas text-sm">
      <div className={`${WRAP} grid gap-x-16 gap-y-10 py-14 sm:grid-cols-2 lg:grid-cols-[1fr_auto_auto]`}>
        <div className="sm:col-span-2 lg:col-span-1"><Logo name={t.brand} /><p className="display mt-5 text-2xl">{t.tagline}</p><p className="mt-3 max-w-[46ch] text-soft">{t.landing.footerNote}</p></div>
        <nav aria-label={t.landing.footerProduct}><p className="mb-1 font-medium">{t.landing.footerProduct}</p><ul>
          <li><Link className={link} href={href('/app')}>{t.landing.open}</Link></li><li><Link className={link} href={href('/app/connect')}>{t.connect.title}</Link></li><li><a className={link} href={OFFICIAL_URL}>{t.landing.official}</a></li></ul></nav>
        <nav aria-label={t.landing.footerAbout}><p className="mb-1 font-medium">{t.landing.footerAbout}</p><ul>
          <li><Link className={link} href={href('/privacy')}>{t.landing.privacy}</Link></li><li><Link className={link} href={href('/credits')}>{t.landing.credits}</Link></li><li><a className={link} href={REPO_URL}>{t.landing.source}</a></li></ul></nav>
      </div>
    </footer>
  );
}
