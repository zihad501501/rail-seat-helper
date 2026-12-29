import type { Metadata } from 'next';
import Image from 'next/image';
import './globals.css';
import { ButtonLink } from '@/components/ui/button';
import { Mark } from '@/components/ui/logo';
import { anek, geist } from '@/fonts';
import { bn } from '@/i18n/bn';
import { en } from '@/i18n/en';
import { themeScript } from '@/lib/theme';
import track from '../../public/photos/track.webp';

export const metadata: Metadata = { title: en.notFound.title, robots: { index: false } };

/** The address did not say which language, so this page speaks both. */
export default function NotFound() {
  return (
    <html lang="en" className={`${geist.variable} ${anek.variable}`} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body>
        <main className="grid min-h-dvh lg:grid-cols-2">
          <div className="flex flex-col justify-center gap-10 px-6 py-14 sm:px-14">
            <Mark className="size-12" />
            {([['en', en], ['bn', bn]] as const).map(([lang, t], i) => (
              <section key={lang} lang={lang}>{i ? <h2 className="text-2xl">{t.notFound.title}</h2> : <h1 className="text-3xl sm:text-4xl">{t.notFound.title}</h1>}<p className="mt-2 mb-5 text-soft">{t.notFound.body}</p><ButtonLink href={`/${lang}`} look={i ? 'quiet' : 'action'}>{t.notFound.home}</ButtonLink></section>
            ))}
          </div>
          <div className="relative min-h-64 max-lg:order-first"><Image src={track} alt="" fill priority sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover dark:brightness-[.65]" /></div>
        </main>
      </body>
    </html>
  );
}
