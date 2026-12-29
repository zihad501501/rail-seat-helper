import { bnDigits } from '@/data/trains-bn';
import type { Locale } from '@/i18n/config';

const ZONE = 'Asia/Dhaka';
const tag = (locale: Locale) => (locale === 'bn' ? 'bn-BD' : 'en-GB');
const cache = new Map<string, Intl.DateTimeFormat>();

function format(locale: Locale, options: Intl.DateTimeFormatOptions, ms: number, zone = ZONE) {
  const key = locale + zone + JSON.stringify(options);
  if (!cache.has(key)) cache.set(key, new Intl.DateTimeFormat(tag(locale), { timeZone: zone, ...options }));
  return cache.get(key)!.format(ms);
}

/** A journey date is a calendar day, not a moment, so it is read as UTC and shown as UTC. */
const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
export const dateShort = (l: Locale, iso: string) => format(l, { weekday: 'short', day: 'numeric', month: 'short' }, day(iso), 'UTC');
export const dateLong = (l: Locale, iso: string) => format(l, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }, day(iso), 'UTC');
export const dayParts = (l: Locale, iso: string) => ({
  weekday: format(l, { weekday: 'short' }, day(iso), 'UTC'),
  day: format(l, { day: 'numeric' }, day(iso), 'UTC'),
  month: format(l, { month: 'short' }, day(iso), 'UTC'),
});

/** Bangla names the part of the day before the time, where English says am or pm. */
const PARTS: [until: number, name: string][] = [[4, 'রাত'], [6, 'ভোর'], [12, 'সকাল'], [15, 'দুপুর'], [18, 'বিকেল'], [20, 'সন্ধ্যা'], [24, 'রাত']];
function hourMinute(l: Locale, ms: number, zone = ZONE) {
  if (l === 'en') return format(l, { hour: 'numeric', minute: '2-digit', hour12: true }, ms, zone);
  const [h, m] = format('en', { hour: '2-digit', minute: '2-digit', hour12: false }, ms, zone).split(':');
  const hour = Number(h) % 24;
  return `${PARTS.find(([until]) => hour < until)![1]} ${bnDigits(`${hour % 12 || 12}:${m}`)}`;
}
export const timeOf = (l: Locale, ms: number) => hourMinute(l, ms);
export const moment = (l: Locale, ms: number) => `${format(l, { day: 'numeric', month: 'short' }, ms)}, ${timeOf(l, ms)}`;
export const timeWithSeconds = (l: Locale, ms: number) => format(l, { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }, ms);

/** Shows a clock time such as "14:05" the way the reader expects it. */
export const clock = (l: Locale, hhmm: string) => hourMinute(l, Date.parse(`2000-01-01T${hhmm}:00Z`), 'UTC');

export const number = (l: Locale, n: number) => new Intl.NumberFormat(l === 'bn' ? 'bn-BD' : 'en-IN').format(n);
export const taka = (l: Locale, n: number) => `৳${number(l, n)}`;

export const addDays = (iso: string, n: number) => new Date(day(iso) + n * 86_400_000).toISOString().slice(0, 10);

export function splitDuration(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return { days: Math.floor(s / 86400), hours: Math.floor(s / 3600) % 24, minutes: Math.floor(s / 60) % 60, seconds: s % 60 };
}
/** Minutes on the train between two clock times, allowing for one midnight. */
export function travelMinutes(from: string, to: string) {
  const m = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  return (m(to) - m(from) + 1440) % 1440;
}
/** The timetable's name for a day, such as "Fri". */
export const weekdayOf = (iso: string) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(`${iso}T00:00:00Z`).getUTCDay()];
