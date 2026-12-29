import type { Metadata } from 'next';
import { TripPage } from '@/components/app/trip';
import type { Locale } from '@/i18n/config';
import { dictionary } from '@/i18n/dictionaries';
import { pageMeta } from '@/lib/site';

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const lang = (await params).lang as Locale;
  return pageMeta(lang, '/app/trip', dictionary(lang).trip.title);
}
export default function Page() { return <TripPage />; }
