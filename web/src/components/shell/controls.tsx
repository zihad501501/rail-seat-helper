'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { MoonIcon, SunIcon, TranslateIcon } from '@phosphor-icons/react';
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
/** One press to the other language, named in its own script. */
export function LanguageSwitch({ className }: { className?: string }) {
  const { locale } = useT();
  const path = usePathname();
  const other = LOCALES.find((l) => l !== locale)!;
  return (
    <Link href={path.replace(/^\/(en|bn)(?=\/|$)/, `/${other}`)} lang={other} hrefLang={other} replace scroll={false}
      className={cx('inline-flex min-h-10 items-center gap-1.5 rounded-control px-2.5 text-sm font-medium transition-colors hover:bg-sunken', className)}>
      <TranslateIcon size={17} aria-hidden className="text-soft max-sm:hidden" />{NAMES[other]}
    </Link>
  );
}
