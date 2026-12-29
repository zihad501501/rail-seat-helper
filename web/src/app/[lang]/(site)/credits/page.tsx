import type { Metadata } from 'next';
import Image from 'next/image';
import type { Locale } from '@/i18n/config';
import { fmt } from '@/i18n/config';
import { dictionary } from '@/i18n/dictionaries';
import { pageMeta } from '@/lib/site';
import paddy from '../../../../../public/photos/paddy-window.webp';
import srimangal from '../../../../../public/photos/srimangal-line.webp';
import sky from '../../../../../public/photos/monsoon-sky.webp';
import track from '../../../../../public/photos/track.webp';

const PHOTOS = [
  { key: 'paddy', src: paddy, title: 'Train from Kolkata to Dhaka', by: 'taylorandayumi', url: 'https://www.flickr.com/photos/taylorandayumi/4804754807' },
  { key: 'srimangal', src: srimangal, title: 'Train from Dhaka to Srimangal', by: 'taylorandayumi', url: 'https://www.flickr.com/photos/taylorandayumi/4805425124/' },
  { key: 'sky', src: sky, title: 'Beautiful Bangladesh - the land of natural beauty', by: 'A.K.M Monjurul Hoque Topu', url: 'https://www.flickr.com/photos/monjurulhoque/9918322364' },
  { key: 'track', src: track, title: 'Araku Valley to orissa railway track', by: 'Raj (prince_tigereye)', url: 'https://www.flickr.com/photos/prince_tigereye/280401402' },
] as const;

type Params = { params: Promise<{ lang: string }> };
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const lang = (await params).lang as Locale;
  const t = dictionary(lang).credits;
  return pageMeta(lang, '/credits', t.title, t.lead);
}
export default async function Credits({ params }: Params) {
  const t = dictionary((await params).lang as Locale).credits;
  return (
    <div className="mx-auto max-w-5xl px-4 py-16 sm:px-8 sm:py-24">
      <h1 className="text-4xl">{t.title}</h1><p className="mt-3 max-w-[62ch] text-lg text-soft">{t.lead} <a className="text-link underline underline-offset-4" href="https://creativecommons.org/licenses/by/2.0/">{t.licence}</a></p>
      <ul className="mt-12 grid gap-x-8 gap-y-12 sm:grid-cols-2">
        {PHOTOS.map((p) => (
          <li key={p.key}>
            <Image src={p.src} alt={t.items[p.key]} placeholder="blur" sizes="(min-width: 640px) 45vw, 100vw" className="aspect-[3/2] w-full rounded-surface object-cover" />
            <p className="mt-3 font-medium">{t.items[p.key]}</p>
            <p className="text-soft"><cite lang="en">{p.title}</cite> {fmt(t.by, { name: p.by })}</p>
            <a className="inline-flex min-h-10 items-center text-link underline underline-offset-4" href={p.url}>{t.view}<span className="sr-only">: {p.title}</span></a>
          </li>
        ))}
      </ul>
      <p className="mt-14 border-t pt-6 text-soft">{t.other}</p>
    </div>
  );
}
