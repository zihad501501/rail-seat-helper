import type { Metadata } from 'next';
import { fmt, type Locale } from '@/i18n/config';
import { dictionary } from '@/i18n/dictionaries';
import { TIMETABLE_DATE } from '@/lib/railway';
import { pageMeta } from '@/lib/site';
import { dateLong } from '@/lib/time';

type Params = { params: Promise<{ lang: string }> };
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const lang = (await params).lang as Locale;
  const t = dictionary(lang).credits;
  return pageMeta(lang, '/credits', t.title, t.lead);
}
export default async function Credits({ params }: Params) {
  const lang = (await params).lang as Locale;
  const t = dictionary(lang).credits;
  return (
    <div className="mx-auto max-w-[84rem] px-4 py-14 sm:px-8 sm:py-20">
      <h1 className="text-4xl">{t.title}</h1><p className="mt-3 text-lg text-soft">{t.lead}</p>
      <dl className="mt-10 border-t">{t.items.map((x) => <div key={x.name} className="grid gap-x-10 gap-y-1 border-b py-6 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]"><dt className="display text-2xl">{x.name}</dt><dd className="max-w-[60ch] text-soft sm:pt-1.5">{fmt(x.body, { date: dateLong(lang, TIMETABLE_DATE) })}</dd></div>)}</dl>
    </div>
  );
}
