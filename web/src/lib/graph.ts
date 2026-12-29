import { RAILWAY_DATA } from '@/engine/vendor/railway-data';

export interface GraphLine { number: string; name: string; back: boolean; points: [minute: number, place: number][]; departs: string; arrives: string }
export interface Graph { stations: { key: string; place: number }[]; lines: GraphLine[] }

const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
/** Minutes since the first day's midnight, so a train that runs past midnight keeps going right. */
function timed(stops: [string, string][]) {
  let day = 0;
  let last = -1;
  return stops.map(([key, time]) => {
    let at = minutes(time) + day;
    if (at < last) { day += 1440; at += 1440; }
    last = at;
    return { key, at, time };
  });
}
const middle = (xs: number[]) => xs.toSorted((a, b) => a - b)[Math.floor(xs.length / 2)];

/**
 * The time and distance graph that railways plan with: hours across, stations down, one line per train.
 * The timetable has no distances, so a station's place is how far into the journey trains usually reach it.
 */
export function trainGraph(from: string, to: string, weekday?: string): Graph {
  const runs = RAILWAY_DATA.trains.filter((t) => !weekday || !t.off.includes(weekday)).flatMap((t) => {
    const keys = t.stops.map(([s]) => s);
    const [a, b] = [keys.indexOf(from), keys.indexOf(to)];
    if (a < 0 || b < 0) return [];
    return [{ number: t.number, name: t.name, back: a > b, stops: timed(t.stops.slice(Math.min(a, b), Math.max(a, b) + 1) as [string, string][]) }];
  });
  const shares = new Map<string, number[]>();
  for (const run of runs) {
    const [start, end] = [run.stops[0].at, run.stops.at(-1)!.at];
    for (const s of run.stops) {
      const share = (s.at - start) / Math.max(1, end - start);
      shares.set(s.key, [...(shares.get(s.key) ?? []), run.back ? 1 - share : share]);
    }
  }
  const place = new Map([...shares].map(([key, all]) => [key, middle(all)]));
  return {
    stations: [...place].map(([key, p]) => ({ key, place: p })).sort((a, b) => a.place - b.place),
    lines: runs.map((r) => ({ number: r.number, name: r.name, back: r.back, departs: r.stops[0].time, arrives: r.stops.at(-1)!.time, points: r.stops.map((s) => [s.at, place.get(s.key)!] as [number, number]) })),
  };
}
/** Enough station names to read, never so many that they touch. */
export function labelled(stations: Graph['stations'], gap: number) {
  const kept: Graph['stations'] = [];
  for (const s of stations) if (!kept.length || s.place - kept.at(-1)!.place >= gap) kept.push(s);
  const end = stations.at(-1);
  if (end && kept.at(-1) !== end) { if (kept.length > 1 && end.place - kept.at(-1)!.place < gap) kept.pop(); kept.push(end); }
  return kept;
}
