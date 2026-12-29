'use client';

import Image from 'next/image';
import { fmt } from '@/i18n/config';
import { useT } from '@/i18n/context';
import { useNow } from '@/lib/hooks';
import { nextDepartures, stationName, STATIONS, TRAIN_COUNT, trainName, TIMETABLE_DATE } from '@/lib/railway';
import { clock, dateShort, number } from '@/lib/time';
import line from '../../../public/photos/paddy-window.webp';
import { Skeleton } from '../ui/bits';

export function Departures() {
  const { t, locale } = useT();
  const now = useNow(60_000);
  const rows = now === null ? null : nextDepartures('Dhaka', now, 7);
  return (
    <section className="mx-auto grid max-w-7xl gap-10 px-4 py-20 sm:px-8 sm:py-28 lg:grid-cols-[1.35fr_1fr] lg:gap-14">
      <div>
        <h2 className="text-3xl sm:text-4xl">{t.landing.boardTitle}</h2>
        <p className="mt-3 max-w-[60ch] text-soft">{fmt(t.landing.boardLead, { trains: number(locale, TRAIN_COUNT), stations: number(locale, STATIONS.length) })}</p>
        <div className="mt-8 rounded-board bg-coach-deep p-2 text-coach-ink shadow-lift outline-3 -outline-offset-3 outline-coach">
          <table className="w-full border-separate border-spacing-y-[3px]">
            <thead className="text-left text-sm text-coach-soft"><tr><th className="px-3 py-2 font-normal sm:px-4">{t.landing.boardTime}</th><th className="px-3 py-2 font-normal sm:px-4">{t.landing.boardTo}</th><th className="px-3 py-2 font-normal max-sm:hidden sm:px-4">{t.landing.boardTrain}</th></tr></thead>
            <tbody>
              {rows?.map((r) => (
                <tr key={`${r.number}${r.today}`} className="[&>td]:bg-white/[.055]">
                  <td className="nums px-3 py-2.5 whitespace-nowrap text-board sm:px-4 sm:text-lg">{clock(locale, r.departs)}{!r.today && <span className="block text-xs text-coach-soft">{t.landing.tomorrow}</span>}</td>
                  <td className="px-3 py-2.5 font-medium sm:px-4 sm:text-lg">{stationName(locale, r.to)}<span className="block text-sm font-normal text-coach-soft sm:hidden">{trainName(locale, r.name)}</span></td>
                  <td className="px-3 py-2.5 text-coach-ink/85 max-sm:hidden sm:px-4">{trainName(locale, r.name)}</td>
                </tr>
              )) ?? Array.from({ length: 7 }, (_, i) => <tr key={i}><td colSpan={3}><Skeleton className="h-11 opacity-20" /></td></tr>)}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-sm text-soft">{fmt(t.source.timetable, { date: dateShort(locale, TIMETABLE_DATE) })}</p>
      </div>
      <figure className="relative min-h-72 overflow-hidden rounded-window bg-sunken max-lg:h-80">
        <Image src={line} alt={t.landing.photo} fill placeholder="blur" sizes="(min-width: 1024px) 40vw, 100vw" className="object-cover object-left dark:brightness-[.7]" />
      </figure>
    </section>
  );
}
