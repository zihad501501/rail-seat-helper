import type { Metadata } from 'next';
import { LOCALES, type Locale } from '@/i18n/config';
import { dictionary } from '@/i18n/dictionaries';

export const REPO_URL = 'https://github.com/zihad501501/rail-seat-helper';
export const OFFICIAL_URL = 'https://eticket.railway.gov.bd';
/** Public address, for links in search results and previews. Vercel supplies its own until one is set. */
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL
  || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000');

/** Title, description and the matching page in the other language. */
export function pageMeta(lang: Locale, path: string, title?: string, description?: string): Metadata {
  const t = dictionary(lang);
  const full = title ? `${title} | ${t.brand}` : t.meta.title;
  const about = description ?? t.meta.description;
  return {
    metadataBase: new URL(SITE_URL),
    title: full, description: about,
    alternates: { canonical: `/${lang}${path}`, languages: { ...Object.fromEntries(LOCALES.map((l) => [l, `/${l}${path}`])), 'x-default': `/en${path}` } },
    openGraph: { type: 'website', siteName: t.brand, title: full, description: about, url: `/${lang}${path}`, locale: lang === 'bn' ? 'bn_BD' : 'en_GB', images: [{ url: '/og.jpg', width: 1200, height: 630 }] },
    twitter: { card: 'summary_large_image' },
  };
}
