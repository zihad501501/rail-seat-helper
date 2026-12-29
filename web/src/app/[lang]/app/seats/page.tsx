import type { Metadata } from 'next';
import { SeatsPage } from '@/components/app/seats';
import type { Locale } from '@/i18n/config';
import { dictionary } from '@/i18n/dictionaries';
import { pageMeta } from '@/lib/site';

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const lang = (await params).lang as Locale;
  return pageMeta(lang, '/app/seats', dictionary(lang).seats.title);
}
export default function Page() { return <SeatsPage />; }
