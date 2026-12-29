import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { createPracticeEngine, practiceSeatMap } from '@/engine/practice';
import type { EngineState } from '@/engine/types';
import { EMPTY_TRIP } from '@/store/app';
import { addDays } from '@/lib/time';

const date = addDays(new Date().toISOString().slice(0, 10), 5);
const trip = { ...EMPTY_TRIP, from: 'Dhaka', to: 'Chattogram', date, classes: ['SNIGDHA'], trains: ['742'], seats: 2 };

function run(settings = trip) {
  const engine = createPracticeEngine(0.002);
  const seen: EngineState[] = [];
  engine.subscribe((s) => { if (s) seen.push(s); });
  const until = async (status: string) => {
    for (let i = 0; i < 400 && seen.at(-1)!.run.status !== status; i += 1) await new Promise((r) => setTimeout(r, 5));
    return seen.at(-1)!.run;
  };
  return { engine, seen, until, start: () => engine.start(settings) };
}

it('rehearses up to held seats, and is always marked as simulated', async () => {
  const map = practiceSeatMap(trip);
  const free = map.coaches.KA.flat().filter((s) => s && !map.booked.KA.seats.includes(s));
  const { seen, until, start } = run({ ...trip, wanted: free.slice(0, 2) });
  expect(await start()).toEqual({ ok: true });
  expect((await until('held')).held).toEqual(free.slice(0, 2));
  expect(seen.every((s) => s.source === 'simulated')).toBe(true);
  expect([...new Set(seen.map((s) => s.run.status))]).toEqual(['idle', 'armed', 'watching', 'held']);
});

it('stops when asked, and stays stopped', async () => {
  const { engine, until, start } = run();
  await start();
  await engine.stop();
  await new Promise((r) => setTimeout(r, 80));
  expect((await until('stopped')).message).toBe('Stopped.');
});

it('refuses a trip that cannot work', async () => {
  const { start } = run({ ...trip, to: 'Dhaka' });
  expect(await start()).toMatchObject({ ok: false, problems: ['The two stations must be different.'] });
});

it('uses the same decision code as the extension', () => {
  const root = join(import.meta.dirname, '../..');
  execFileSync(process.execPath, [join(root, 'scripts/sync-engine.mjs'), '--check'], { cwd: root });
});
