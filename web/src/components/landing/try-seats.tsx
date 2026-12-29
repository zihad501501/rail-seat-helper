'use client';

import { useState } from 'react';
import { fmt } from '@/i18n/config';
import { useT } from '@/i18n/context';
import { EMPTY_TRIP } from '@/store/app';
import { practiceSeatMap } from '@/engine/practice';
import { CoachMap, SeatLegend } from '../seats/coach-map';
import { toggle } from '../trip/train-list';
import { SourceTag } from '../ui/bits';
import { WRAP } from './header';

const { coaches, booked } = practiceSeatMap({ ...EMPTY_TRIP, from: 'Dhaka', to: 'Example', date: '2026-01-01', classes: ['SNIGDHA'], trains: ['0'] }, 0);
const taken = new Set(booked.KA.seats);

export function TrySeats() {
  const { t } = useT();
  const [wanted, setWanted] = useState<string[]>([]);
  return (
    <section id="seats" className="border-t bg-canvas">
      <div className={`${WRAP} py-20 sm:py-28`}>
        <div className="flex flex-wrap items-end justify-between gap-x-16 gap-y-4">
          <h2 className="max-w-[16ch] text-3xl sm:text-4xl">{t.landing.seatsTitle}</h2>
          <p className="max-w-[54ch] text-soft">{t.landing.seatsLead}</p>
        </div>
        <div className="mt-10 grid rounded-panel border bg-surface shadow-high xl:grid-cols-[auto_1fr]">
          <div className="min-w-0 p-4 sm:p-7"><CoachMap coach="KA" rows={coaches.KA} booked={taken} wanted={wanted} count={2} onToggle={(s) => setWanted(toggle(wanted, s))} /></div>
          <div className="flex flex-col justify-between gap-6 border-t p-5 sm:p-7 xl:border-t-0 xl:border-l">
            <p aria-live="polite" className="display text-xl sm:text-2xl">{wanted.length ? fmt(t.landing.seatsPicked, { seats: wanted.join(', ') }) : t.landing.seatsNone}</p>
            <div><SeatLegend known backup /><p className="mt-5 flex flex-wrap items-center gap-3 text-sm text-soft"><SourceTag kind="simulated" />{t.landing.seatsExample}</p></div>
          </div>
        </div>
      </div>
    </section>
  );
}
