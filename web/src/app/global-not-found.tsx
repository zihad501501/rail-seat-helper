import type { Metadata } from 'next';
import './globals.css';
import { ButtonLink } from '@/components/ui/button';
import { Logo } from '@/components/ui/logo';
import { anek, archivo, geist } from '@/fonts';
import { bn } from '@/i18n/bn';
import { en } from '@/i18n/en';
import { themeScript } from '@/lib/theme';

export const metadata: Metadata = { title: en.notFound.title, robots: { index: false } };

/** The address did not say which language, so this page speaks both. */
export default function NotFound() {
  return (
    <html lang="en" className={`${geist.variable} ${archivo.variable} ${anek.variable}`} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body>
        <main className="mx-auto flex min-h-dvh max-w-[84rem] flex-col justify-between gap-12 px-4 py-8 sm:px-8">
          <Logo name={en.brand} />
          {/* A train that leaves its line. */}
          <svg aria-hidden viewBox="0 0 1200 200" className="w-full text-line-strong"><path d="M0 100H1200" stroke="currentColor" strokeWidth="2" strokeDasharray="2 10" /><path d="M0 100H640" stroke="var(--brand)" strokeWidth="5" /><path d="M640 100c70 0 80 66 170 66" fill="none" stroke="var(--signal)" strokeWidth="5" /><circle cx="816" cy="166" r="9" fill="var(--signal)" /></svg>
          <div className="grid gap-10 md:grid-cols-2">
            {([['en', en], ['bn', bn]] as const).map(([lang, t], i) => (
              <section key={lang} lang={lang}>{i ? <h2 className="text-2xl sm:text-3xl">{t.notFound.title}</h2> : <h1 className="text-2xl sm:text-3xl">{t.notFound.title}</h1>}<p className="mt-3 mb-6 text-soft">{t.notFound.body}</p><ButtonLink href={`/${lang}`} look={i ? 'quiet' : 'primary'}>{t.notFound.home}</ButtonLink></section>
            ))}
          </div>
        </main>
      </body>
    </html>
  );
}
