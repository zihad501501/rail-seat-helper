'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { dictionary, type Dictionary } from './dictionaries';
import type { Locale } from './config';

const LocaleContext = createContext<Locale>('en');

export function LocaleProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  return <LocaleContext value={locale}>{children}</LocaleContext>;
}

export const useLocale = () => useContext(LocaleContext);
export function useT(): { t: Dictionary; locale: Locale; href: (path: string) => string } {
  const locale = useLocale();
  return { t: dictionary(locale), locale, href: (path) => `/${locale}${path}` };
}
