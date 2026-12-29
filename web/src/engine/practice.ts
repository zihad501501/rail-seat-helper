import { Railway } from './vendor/railway';
import { RAILWAY_DATA } from './vendor/railway-data';
import { SeatCore, type PickableSeat } from './vendor/core';
import { IDLE_STATE, type BookingSettings, type Engine, type EngineState, type Run, type SeatMap } from './types';

/** How long a rehearsal waits before its pretend opening. */
export const REHEARSAL_MS = 12_000;
const COACHES = ['KA', 'KHA', 'GA'];
const BERTHS = new Set(['F_BERTH', 'AC_B']);

/** A small fixed-seed generator, so the same trip always shows the same invented plan. */
function seeded(text: string) {
  let n = 2166136261;
  for (const ch of text) n = Math.imul(n ^ ch.charCodeAt(0), 16777619);
  return () => {
    n = Math.imul(n ^ (n >>> 15), 2246822507) + 0x6d2b79f5;
    return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
  };
}

export function practiceSeatMap(settings: BookingSettings, now = Date.now()): SeatMap {
  const key = SeatCore.tripKey(settings);
  const map: SeatMap = { all: COACHES, coaches: {}, booked: {} };
  const berth = BERTHS.has(settings.classes[0]);
  for (const coach of COACHES) {
    const random = seeded(`${key}|${settings.trains[0]}|${settings.classes[0]}|${coach}`);
    let n = 0;
    const seat = () => `${coach}-${++n}`;
    map.coaches[coach] = berth
      ? Array.from({ length: 9 }, () => [seat(), seat()])
      : Array.from({ length: 15 }, () => [seat(), seat(), '', seat(), seat()]);
    map.booked[coach] = { trip: key, at: now, seats: map.coaches[coach].flat().filter((s) => s && random() < 0.55) };
  }
  return map;
}

const wait = (ms: number, signal: AbortSignal) => new Promise<void>((resolve, reject) => {
  const timer = setTimeout(resolve, ms);
  signal.addEventListener('abort', () => { clearTimeout(timer); reject(new DOMException('Stopped', 'AbortError')); }, { once: true });
});

/**
 * A rehearsal that runs in the page and never contacts the railway. The timetable is real;
 * seats and availability are invented, and everything it produces is marked `simulated`.
 */
export function createPracticeEngine(speed = 1): Engine {
  let state: EngineState = { version: '1', source: 'simulated', ...IDLE_STATE };
  let current: AbortController | null = null;
  const listeners = new Set<(s: EngineState | null) => void>();

  const set = (patch: Partial<EngineState>) => {
    state = { ...state, ...patch };
    listeners.forEach((l) => l(state));
  };
  const progress = (patch: Partial<Run>) => {
    const log = patch.message && patch.message !== state.run.message
      ? [...(state.run.log ?? []), [Date.now(), patch.message] as [number, string]].slice(-40) : state.run.log;
    set({ run: { ...state.run, ...patch, log } });
  };

  async function rehearse(settings: BookingSettings, signal: AbortSignal) {
    await wait(REHEARSAL_MS * speed, signal);
    progress({ status: 'watching', message: 'Tickets are opening now.' });
    await wait(900 * speed, signal);
    progress({ message: 'Loading trains.' });
    await wait(5200 * speed, signal);

    const running = Railway.trainsBetween(RAILWAY_DATA, settings.from, settings.to, settings.date).filter((t) => t.runs);
    const train = settings.trains.map((n) => running.find((t) => t.number === n)).find(Boolean) ?? (settings.trains.length ? undefined : running[0]);
    if (!train) {
      progress({ status: 'stopped', message: 'None of your trains has your class.' });
      return;
    }
    const name = `${train.name} (${train.number})`;
    const cls = settings.classes[0];
    progress({ message: `Opening ${cls} on ${name}.` });
    await wait(900 * speed, signal);

    const map = practiceSeatMap({ ...settings, trains: [train.number] });
    const coach = map.all.find((c) => settings.wanted.some((w) => w.startsWith(`${c}-`))) ?? map.all[0];
    const seats: PickableSeat[] = map.coaches[coach].flatMap((row, r) => row.map((title, col) => (
      { row: r, col, title, free: !!title && !map.booked[coach].seats.includes(title) })));
    const held: string[] = [];
    for (const seat of SeatCore.pickSeats(seats, settings.seats, { wanted: settings.wanted, window: settings.window })) {
      progress({ message: `Selecting ${seat.title}.` });
      await wait(450 * speed, signal);
      held.push(seat.title);
    }
    progress({ status: 'held', held, message: `${name}, ${cls}: ${held.join(', ')}` });
  }

  return {
    kind: 'practice',
    subscribe(listener) {
      listeners.add(listener);
      listener(state);
      return () => { listeners.delete(listener); };
    },
    async start(settings) {
      const problems = SeatCore.validate(settings, Date.now());
      if (problems.length) return { ok: false, problems };
      current?.abort();
      const mine = new AbortController();
      current = mine;
      const message = 'Waiting for the pretend opening.';
      set({
        settings,
        run: {
          status: 'armed', startedAt: Date.now(), openAt: Date.now() + REHEARSAL_MS * speed, held: [], message, log: [[Date.now(), message]],
          trip: `${settings.from} to ${settings.to}, ${SeatCore.toSiteDate(settings.date)}`,
        },
      });
      rehearse(settings, mine.signal).catch((error) => {
        if (error?.name !== 'AbortError') progress({ status: 'stopped', message: `Stopped by an error: ${error.message}` });
      });
      return { ok: true };
    },
    async stop() {
      current?.abort();
      if (state.run.status === 'armed' || state.run.status === 'watching') progress({ status: 'stopped', message: 'Stopped.' });
    },
    async done() { set({ run: { status: 'idle' } }); },
    async readPlan(settings) {
      set({ plan: { status: 'reading', settings, message: 'Reading coach KA, 1 of 3.' } });
      await new Promise((r) => setTimeout(r, 700 * speed));
      if (state.plan.status !== 'reading') return { ok: true };
      set({
        seatMaps: { ...state.seatMaps, [`${settings.trains[0]}|${settings.classes[0]}`]: practiceSeatMap(settings) },
        plan: { status: 'done', settings, message: '' },
      });
      return { ok: true };
    },
    async cancelPlan() { set({ plan: { status: 'stopped', message: '' } }); },
    dispose() { current?.abort(); listeners.clear(); },
  };
}
