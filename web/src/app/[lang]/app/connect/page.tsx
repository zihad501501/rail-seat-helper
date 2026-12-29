import type { Metadata } from 'next';
import { ConnectPage } from '@/components/app/connect';
import type { Locale } from '@/i18n/config';
import { dictionary } from '@/i18n/dictionaries';
import { pageMeta } from '@/lib/site';

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const lang = (await params).lang as Locale;
  return pageMeta(lang, '/app/connect', dictionary(lang).connect.title);
}
export default function Page() { return <ConnectPage />; }
