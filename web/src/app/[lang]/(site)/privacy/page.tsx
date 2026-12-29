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
    <article className="mx-auto grid max-w-[84rem] gap-x-16 gap-y-10 px-4 py-14 sm:px-8 sm:py-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <header className="lg:sticky lg:top-28 lg:self-start"><h1 className="text-4xl">{t.title}</h1><p className="mt-3 text-lg text-soft">{t.updated}</p></header>
      <div>{t.sections.map((s) => <section key={s.title} className="grid gap-x-8 gap-y-2 border-t py-7 first:border-0 first:pt-0 md:grid-cols-[15rem_1fr]"><h2 className="text-lg">{s.title}</h2><p className="max-w-[62ch] text-soft">{s.body}</p></section>)}</div>
    </article>
  );
}
