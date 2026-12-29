'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { MoonIcon, SunIcon } from '@phosphor-icons/react';
import { LOCALES } from '@/i18n/config';
import { useT } from '@/i18n/context';
import { cx } from '@/lib/cx';
import { setTheme, useTheme } from '@/lib/theme';
import { IconButton } from '../ui/button';

export function ThemeButton({ className }: { className?: string }) {
  const { t } = useT();
  const dark = useTheme((s) => s.dark);
  const Icon = dark ? SunIcon : MoonIcon;
  return (
    <IconButton label={dark ? t.common.toLight : t.common.toDark} onClick={() => setTheme(dark ? 'light' : 'dark')} className={cx('overflow-hidden', className)}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={String(dark)} initial={{ y: 18, rotate: -40 }} animate={{ y: 0, rotate: 0 }} exit={{ y: -18, rotate: 40 }} transition={{ duration: 0.16 }}><Icon size={20} /></motion.span>
      </AnimatePresence>
    </IconButton>
  );
}

const NAMES = { en: 'English', bn: 'বাংলা' };
/** Both languages in their own script, with the current one marked. */
export function LanguageSwitch({ className, onCoach }: { className?: string; onCoach?: boolean }) {
  const { t, locale } = useT();
  const path = usePathname();
  return (
    <nav aria-label={t.common.language} className={cx('flex items-center text-sm', className)}>
      {LOCALES.map((l) => (
        <Link key={l} href={path.replace(/^\/(en|bn)(?=\/|$)/, `/${l}`)} lang={l} hrefLang={l} replace scroll={false} aria-current={l === locale ? 'true' : undefined}
          className={cx('grid min-h-11 place-items-center px-2 underline-offset-[7px] transition-colors', l === locale ? 'font-medium underline decoration-board decoration-[3px]' : onCoach ? 'text-coach-soft hover:text-coach-ink' : 'text-soft hover:text-ink')}>{NAMES[l]}</Link>
      ))}
    </nav>
  );
}
