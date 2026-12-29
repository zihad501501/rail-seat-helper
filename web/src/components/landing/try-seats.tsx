'use client';

import { useState } from 'react';
import { fmt } from '@/i18n/config';
import { useT } from '@/i18n/context';
import { EMPTY_TRIP } from '@/store/app';
import { practiceSeatMap } from '@/engine/practice';
import { CoachMap, SeatLegend } from '../seats/coach-map';
import { toggle } from '../trip/train-list';
import { SourceTag } from '../ui/bits';

const { coaches, booked } = practiceSeatMap({ ...EMPTY_TRIP, from: 'Dhaka', to: 'Example', date: '2026-01-01', classes: ['SNIGDHA'], trains: ['0'] }, 0);
const taken = new Set(booked.KA.seats);

export function TrySeats() {
  const { t } = useT();
  const [wanted, setWanted] = useState<string[]>([]);
  return (
    <section id="seats" className="border-y bg-surface">
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-8 sm:py-24">
        <div className="grid gap-x-12 gap-y-3 lg:grid-cols-2 lg:items-end">
          <h2 className="max-w-[16ch] text-3xl sm:text-4xl">{t.landing.seatsTitle}</h2>
          <p className="max-w-[58ch] text-soft">{t.landing.seatsLead}</p>
        </div>
        <div className="mt-10 grid items-center gap-x-12 gap-y-6 xl:grid-cols-[auto_1fr]"><CoachMap coach="KA" rows={coaches.KA} booked={taken} wanted={wanted} count={2} onToggle={(s) => setWanted(toggle(wanted, s))} />
        <div className="flex flex-col gap-5">
          <p aria-live="polite" className="text-lg font-medium">{wanted.length ? fmt(t.landing.seatsPicked, { seats: wanted.join(', ') }) : t.landing.seatsNone}</p>
          <SeatLegend known backup />
        <p className="flex flex-wrap items-center gap-3 text-sm text-soft"><SourceTag kind="simulated" />{t.landing.seatsExample}</p>
        </div></div>
      </div>
    </section>
  );
}
