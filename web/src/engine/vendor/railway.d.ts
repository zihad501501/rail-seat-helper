import type { BookingSettings, Way, WayResults } from '../types';
import type { Timetable } from './railway-data';

export interface RouteTrain { number: string; name: string; departs: string; arrives: string; runs: boolean }
export const Railway: {
  stations(data: Timetable): string[];
  findStation(data: Timetable, typed: string): string;
  showStation(name: string): string;
  destinations(data: Timetable, from: string): string[];
  trainsBetween(data: Timetable, from: string, to: string, iso: string): RouteTrain[];
  rankWays(data: Timetable, trip: BookingSettings, results: WayResults): Way[];
};
