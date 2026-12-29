import type { Metadata } from 'next';
import type { Locale } from '@/i18n/config';
import { dictionary } from '@/i18n/dictionaries';
import { pageMeta } from '@/lib/site';

type Params = { params: Promise<{ lang: string }> };
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const lang = (await params).lang as Locale;
  const t = dictionary(lang).privacy;
  return pageMeta(lang, '/privacy', t.title, t.updated);
}
export default async function Privacy({ params }: Params) {
  const t = dictionary((await params).lang as Locale).privacy;
  return (
    <article className="mx-auto max-w-3xl px-4 py-16 sm:px-8 sm:py-24">
      <h1 className="text-4xl">{t.title}</h1><p className="mt-3 text-lg text-soft">{t.updated}</p>
      {t.sections.map((s) => <section key={s.title} className="mt-10"><h2 className="text-xl">{s.title}</h2><p className="mt-2 text-soft">{s.body}</p></section>)}
    </article>
  );
}
