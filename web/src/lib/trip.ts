import type { Dictionary } from '@/i18n/dictionaries';
import type { BookingSettings } from '@/engine/types';
import { SeatCore } from '@/engine/vendor/core';
import type { Passenger } from '@/store/passengers';

export type TripProblem = keyof Dictionary['problems'];

/** The same rules as the booking tool's own check, but as keys so they can be shown in either language. */
export function tripProblems(trip: BookingSettings, now: number): TripProblem[] {
  const problems: TripProblem[] = [];
  if (!trip.from) problems.push('from');
  if (!trip.to) problems.push('to');
  if (trip.from && trip.from === trip.to) problems.push('same');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trip.date)) problems.push('date');
  else if (trip.date < SeatCore.bdDate(now)) problems.push('past');
  if (!/^\d{2}:\d{2}$/.test(trip.openTime)) problems.push('time');
  if (!trip.classes.length) problems.push('classes');
  return problems;
}

export const withNames = (trip: BookingSettings, companions: string[], saved: Passenger[]): BookingSettings => ({
  ...trip, passengers: companions.map((id) => saved.find((p) => p.id === id)?.name ?? '').filter(Boolean).slice(0, trip.seats - 1),
});

export type SaleState = 'past' | 'open' | 'next' | 'later';
/** Whether a date is likely on sale. The railway decides; this goes by the usual rule. */
export function saleState(iso: string, openTime: string, now: number): SaleState {
  if (iso < SeatCore.bdDate(now)) return 'past';
  const at = SeatCore.openingTime(iso, openTime);
  if (at <= now) return 'open';
  return at - now <= 24 * 60 * SeatCore.MINUTE ? 'next' : 'later';
}
