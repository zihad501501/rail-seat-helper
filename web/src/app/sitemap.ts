import type { MetadataRoute } from 'next';
import { LOCALES } from '@/i18n/config';
import { SITE_URL } from '@/lib/site';

export default function sitemap(): MetadataRoute.Sitemap {
  return ['', '/app', '/privacy', '/credits'].flatMap((path) => LOCALES.map((l) => ({
    url: `${SITE_URL}/${l}${path}`, alternates: { languages: Object.fromEntries(LOCALES.map((x) => [x, `${SITE_URL}/${x}${path}`])) },
  })));
}
