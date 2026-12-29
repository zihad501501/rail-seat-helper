import type { Metadata } from 'next';
import { HistoryPage } from '@/components/app/history';
import type { Locale } from '@/i18n/config';
import { dictionary } from '@/i18n/dictionaries';
import { pageMeta } from '@/lib/site';

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const lang = (await params).lang as Locale;
  return pageMeta(lang, '/app/history', dictionary(lang).history.title);
}
export default function Page() { return <HistoryPage />; }
