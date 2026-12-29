import { Railway, type RouteTrain } from '@/engine/vendor/railway';
import { RAILWAY_DATA } from '@/engine/vendor/railway-data';
import { SeatCore } from '@/engine/vendor/core';
import { STATIONS_BN } from '@/data/stations-bn';
import { trainNameBn } from '@/data/trains-bn';
import type { Locale } from '@/i18n/config';

export const TIMETABLE_DATE = RAILWAY_DATA.collected;
export const TRAIN_COUNT = RAILWAY_DATA.trains.length;
export const STATIONS = Railway.stations(RAILWAY_DATA);

const titled = (s: string) => (s === s.toUpperCase() && s.length > 3 ? s[0] + s.slice(1).toLowerCase() : s);
export const stationEn = (key: string) => titled(Railway.showStation(key));
export const stationBn = (key: string) => STATIONS_BN[key] ?? stationEn(key);
export const stationName = (l: Locale, key: string) => (l === 'bn' ? stationBn(key) : stationEn(key));

const titleWords = (name: string) => name.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
export const trainName = (l: Locale, name: string) => (l === 'bn' ? trainNameBn(name) : titleWords(name));
export const trainByNumber = (number: string) => RAILWAY_DATA.trains.find((t) => t.number === number);

export const destinations = (from: string) => Railway.destinations(RAILWAY_DATA, from);
export const trainsBetween = (from: string, to: string, iso: string): RouteTrain[] => (from && to ? Railway.trainsBetween(RAILWAY_DATA, from, to, iso) : []);

/** The stops a train makes between two stations, both included. */
export function stopsBetween(number: string, from: string, to: string) {
  const stops = trainByNumber(number)?.stops ?? [];
  const a = stops.findIndex(([s]) => s === from);
  const b = stops.findIndex(([s], i) => i > a && s === to);
  return a < 0 || b < 0 ? [] : stops.slice(a, b + 1);
}

const plain = (s: string) => s.toLowerCase().replace(/[\s_'’.-]+/g, '');
/** Stations matching what was typed in either language, best first. */
export function searchStations(typed: string, among = STATIONS): string[] {
  const q = plain(typed);
  if (!q) return among;
  const place = (s: string) => {
    const at = [plain(stationEn(s)).indexOf(q), plain(stationBn(s)).indexOf(q)].filter((i) => i >= 0);
    return at.length ? Math.min(...at) : -1;
  };
  return among.map((s) => [s, place(s)] as const).filter(([, at]) => at >= 0)
    .sort((x, y) => Number(x[1] > 0) - Number(y[1] > 0) || x[0].length - y[0].length).map(([s]) => s);
}

/** The next journey date to go on sale at `time`, and the moment that happens. */
export function nextOpening(now: number, time = '08:00') {
  for (let ahead = 0; ahead < 3; ahead += 1) {
    const date = SeatCore.bdDate(now + (SeatCore.ADVANCE_DAYS + ahead) * 86_400_000);
    const at = SeatCore.openingTime(date, time);
    if (at > now) return { date, at };
  }
  throw new Error('No opening found');
}

/** Trains leaving a station next, from the saved timetable. */
export function nextDepartures(station: string, now: number, count: number) {
  const bd = new Date(now + 6 * 3_600_000);
  const today = bd.toISOString().slice(0, 10);
  const hhmm = bd.toISOString().slice(11, 16);
  const weekday = (iso: string) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(`${iso}T00:00:00Z`).getUTCDay()];
  const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  // Only trains that start here, so the weekday they are off is this day and not the day before.
  const starting = RAILWAY_DATA.trains.filter((t) => t.stops[0][0] === station);
  const on = (iso: string, after: string) => starting.filter((t) => !t.off.includes(weekday(iso)) && t.stops[0][1] > after)
    .sort((a, b) => a.stops[0][1].localeCompare(b.stops[0][1]))
    .map((t) => ({ number: t.number, name: t.name, to: t.stops.at(-1)![0], departs: t.stops[0][1], today: iso === today }));
  return [...on(today, hhmm), ...on(tomorrow, '')].slice(0, count);
}
