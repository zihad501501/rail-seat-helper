import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import '../globals.css';
import { Runtime } from '@/components/shell/runtime';
import { anek, archivo, geist } from '@/fonts';
import { isLocale, LOCALES } from '@/i18n/config';
import { LocaleProvider } from '@/i18n/context';
import { dictionary } from '@/i18n/dictionaries';
import { pageMeta } from '@/lib/site';
import { themeScript } from '@/lib/theme';

export const dynamicParams = false;
export const generateStaticParams = () => LOCALES.map((lang) => ({ lang }));
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#f5f6f9' };

type Params = { params: Promise<{ lang: string }> };
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { lang } = await params;
  // The extension looks for this tag before it offers to connect a page.
  return isLocale(lang) ? { ...pageMeta(lang, ''), other: { 'rail-seat-helper': '1' } } : {};
}

export default async function RootLayout({ children, params }: Params & { children: ReactNode }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <html lang={lang} className={`${geist.variable} ${archivo.variable} ${anek.variable}`} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body>
        <a href="#main" className="fixed top-3 left-3 z-[100] -translate-y-20 rounded-control bg-brand px-4 py-2.5 font-medium text-brand-ink focus:translate-y-0">{dictionary(lang).skip}</a>
        <LocaleProvider locale={lang}><Runtime>{children}</Runtime></LocaleProvider>
      </body>
    </html>
  );
}
