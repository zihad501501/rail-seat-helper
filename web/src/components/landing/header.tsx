'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ListIcon } from '@phosphor-icons/react';
import { useT } from '@/i18n/context';
import { ButtonLink, IconButton } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Logo } from '../ui/logo';
import { LanguageSwitch, ThemeButton } from '../shell/controls';

export function SiteHeader() {
  const { t, href } = useT();
  const [open, setOpen] = useState(false);
  const links = [['#how', t.landing.navHow], ['#seats', t.landing.navSeats], ['#safety', t.landing.navSafety], ['#get', t.landing.navGet]];
  return (
    <header className="on-coach relative z-20 bg-coach text-coach-ink">
      <div className="mx-auto flex h-18 max-w-7xl items-center gap-2 px-4 sm:px-8">
        <Link href={href('')} className="mr-auto flex min-h-11 items-center xl:mr-10"><Logo name={t.brand} className="[&>span]:max-[400px]:sr-only" /></Link>
        <nav aria-label={t.nav.main} className="mr-auto hidden gap-1 text-sm xl:flex">
          {links.map(([to, name]) => <Link key={to} href={href(to)} className="rounded-control px-3.5 py-2.5 text-coach-ink/85 transition-colors hover:bg-white/10 hover:text-coach-ink">{name}</Link>)}
        </nav>
        <LanguageSwitch onCoach />
        <ThemeButton className="hover:bg-white/10" />
        <ButtonLink href={href('/app')} look="board" className="ml-1 max-sm:hidden">{t.landing.open}</ButtonLink>
        <IconButton label={t.common.menu} aria-haspopup="dialog" onClick={() => setOpen(true)} className="hover:bg-white/10 xl:hidden"><ListIcon size={22} /></IconButton>
      </div>
      <div className="text-ink">
        <Dialog open={open} onClose={() => setOpen(false)} title={t.common.menu}>
          <ul className="-mx-3 mb-5 text-lg font-medium">{links.map(([to, name]) => <li key={to}><Link href={href(to)} onClick={() => setOpen(false)} className="flex min-h-13 items-center rounded-control px-3 hover:bg-sunken">{name}</Link></li>)}</ul>
          <ButtonLink href={href('/app')} size="lg" className="w-full">{t.landing.open}</ButtonLink>
        </Dialog>
      </div>
    </header>
  );
}
