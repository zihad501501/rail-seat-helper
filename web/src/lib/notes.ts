import { fmt, type Locale } from '@/i18n/config';
import type { Dictionary } from '@/i18n/dictionaries';
import { engineText } from '@/i18n/engine-text';
import type { Note } from '@/store/app';
import type { Tone } from '@/store/toasts';
import { stationName } from './railway';

const TONES: Partial<Record<Note['kind'], Tone>> = { held: 'good', connected: 'good', planReady: 'good', stopped: 'warn', disconnected: 'warn', slow: 'warn', signin: 'bad', check: 'bad', planFailed: 'bad' };

/** The words for a note, in the reader's language. */
export function noteText(t: Dictionary, locale: Locale, note: Note): { title: string; body?: string; tone: Tone } {
  const n = t.notifications;
  const trip = note.from && note.to ? `${stationName(locale, note.from)} ${t.common.to} ${stationName(locale, note.to)}` : '';
  const practice = note.source === 'simulated';
  const words: Record<Note['kind'], [title: string, body?: string]> = {
    armed: [n.armed, fmt(n.armedBody, { trip })],
    soon: [n.soon, n.soonBody],
    opening: [n.opening, fmt(n.openingBody, { trip })],
    held: practice ? [n.heldPractice, n.heldPracticeBody] : [n.held, fmt(n.heldBody, { seats: note.seats?.join(', ') ?? '' })],
    stopped: [n.stopped, engineText(locale, note.message)],
    connected: [n.connected],
    disconnected: [n.disconnected, n.disconnectedBody],
    signin: [n.signin, t.booking.signinBody],
    check: [n.check, t.booking.checkBody],
    slow: [n.slow, t.booking.slowBody],
    planReady: [n.planReady],
    planFailed: [n.planFailed, engineText(locale, note.message)],
  };
  const [title, body] = words[note.kind];
  return { title, body: body || undefined, tone: practice && note.kind === 'held' ? 'info' : TONES[note.kind] ?? 'info' };
}
