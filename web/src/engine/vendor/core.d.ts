import type { BookingSettings } from '../types';

export interface PickableSeat { row: number; col: number; title: string; free: boolean }
export const SeatCore: {
  SITE: string;
  CLASSES: string[];
  MAX_SEATS: number;
  ADVANCE_DAYS: number;
  MINUTE: number;
  toSiteDate(iso: string): string | null;
  searchUrl(s: Pick<BookingSettings, 'from' | 'to' | 'date' | 'classes'>): string;
  tripKey(s: Pick<BookingSettings, 'from' | 'to' | 'date'>): string;
  openingTime(iso: string, time: string): number;
  parseSeats(text: string): string[];
  planDates(iso: string, now: number): string[];
  pickSeats(seats: PickableSeat[], count: number, options?: { held?: PickableSeat[]; wanted?: string[]; window?: boolean }): PickableSeat[];
  openings(iso: string, time: string): number[];
  bdDate(ms: number): string;
  newestDate(now: number): string;
  validate(s: Partial<BookingSettings>, now: number): string[];
};
