'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ListIcon } from '@phosphor-icons/react';
import { useT } from '@/i18n/context';
import { ButtonLink, IconButton } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Logo } from '../ui/logo';
import { LanguageSwitch, ThemeButton } from '../shell/controls';

export const WRAP = 'mx-auto w-full max-w-[84rem] px-4 sm:px-8';

export function SiteHeader() {
  const { t, href } = useT();
  const [open, setOpen] = useState(false);
  const links = [['#how', t.landing.navHow], ['#seats', t.landing.navSeats], ['#safety', t.landing.navSafety], ['#get', t.landing.navGet]];
  return (
    <header className="sticky top-0 z-30 border-b bg-surface">
      <div className={`${WRAP} flex h-15 items-center gap-1`}>
        <Link href={href('')} className="mr-6 flex min-h-11 items-center"><Logo name={t.brand} hideName="max-[360px]:sr-only" /></Link>
        <nav aria-label={t.nav.main} className="mr-auto hidden text-sm lg:flex">{links.map(([to, name]) => <Link key={to} href={href(to)} className="px-3 py-2.5 text-soft transition-colors hover:text-ink">{name}</Link>)}</nav>
        <LanguageSwitch className="max-lg:ml-auto" />
        <ThemeButton />
        <ButtonLink href={href('/app')} className="ml-2 max-sm:hidden">{t.landing.open}</ButtonLink>
        <IconButton label={t.common.menu} aria-haspopup="dialog" onClick={() => setOpen(true)} className="lg:hidden"><ListIcon size={20} /></IconButton>
      </div>
      <Dialog open={open} onClose={() => setOpen(false)} title={t.common.menu}>
        <ul className="mb-5 divide-y">{links.map(([to, name]) => <li key={to}><Link href={href(to)} onClick={() => setOpen(false)} className="flex min-h-13 items-center text-lg font-medium">{name}</Link></li>)}</ul>
        <ButtonLink href={href('/app')} size="lg" className="w-full">{t.landing.open}</ButtonLink>
      </Dialog>
    </header>
  );
}
