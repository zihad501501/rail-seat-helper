// Copied from bdrailway_bot/chrome_extension/src/railway.js by scripts/sync-engine.mjs. Do not edit.
const root = {};
// Questions about the timetable in railway-data.js. No page access, so it can be unit tested.
(function (root) {
  'use strict';

  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const plain = (name) => String(name || '').trim().toLowerCase().replace(/[\s_]+/g, ' ');
  const same = (a, b) => plain(a) === plain(b);

  const stations = (data) => [...new Set(data.trains.flatMap((t) => t.stops.map(([s]) => s)))].sort();
  const findStation = (data, typed) => stations(data).find((s) => same(s, typed)) || '';
  const showStation = (name) => name.replace(/_/g, ' ');

  function destinations(data, from) {
    const reach = data.trains.flatMap((t) => {
      const at = t.stops.findIndex(([s]) => same(s, from));
      return at < 0 ? [] : t.stops.slice(at + 1).map(([s]) => s);
    });
    return [...new Set(reach)].sort();
  }

  // How many midnights pass between the first stop and stop `index`. A small step back is
  // an oddity in the railway's own timetable, not a new day.
  function nightsBefore(stops, index) {
    const hour = (i) => Number(stops[i][1].slice(0, 2));
    let nights = 0;
    for (let i = 1; i <= index; i++) if (hour(i - 1) - hour(i) > 12) nights++;
    return nights;
  }

  function trainsBetween(data, from, to, iso) {
    const found = [];
    for (const train of data.trains) {
      const a = train.stops.findIndex(([s]) => same(s, from));
      const b = train.stops.findIndex(([s], i) => i > a && same(s, to));
      if (a < 0 || b < 0) continue;
      const left = new Date(Date.parse(`${iso}T00:00:00Z`) - nightsBefore(train.stops, a) * 86_400_000);
      found.push({
        number: train.number, name: train.name, departs: train.stops[a][1], arrives: train.stops[b][1],
        runs: !train.off.includes(DAYS[left.getUTCDay()]),
      });
    }
    return found.sort((x, y) => x.departs.localeCompare(y.departs) || x.number.localeCompare(y.number));
  }

  // ---------- Other ways to make a sold-out trip ----------

  const legKey = (s) => [s.from, s.to, s.date].join('>').toLowerCase();

  // The running trains for a trip, each with a function giving the ticket for any part of its route.
  // The site dates a ticket by the day the train leaves that ticket's first station.
  function runningTrains(data, { from, to, date, trains = [] }) {
    const busy = new Map(); // Station: how many trains stop there.
    for (const t of data.trains) for (const [s] of t.stops) busy.set(s, (busy.get(s) || 0) + 1);
    const ok = new Set(trainsBetween(data, from, to, date).filter((t) => t.runs && (!trains.length || trains.includes(t.number))).map((t) => t.number));
    return data.trains.filter((t) => ok.has(t.number)).map((train) => {
      const a = train.stops.findIndex(([s]) => same(s, from));
      const b = train.stops.findIndex(([s], i) => i > a && same(s, to));
      const ticket = (i, j) => {
        const nights = nightsBefore(train.stops, i) - nightsBefore(train.stops, a);
        return {
          from: train.stops[i][0], to: train.stops[j][0], departs: train.stops[i][1],
          date: new Date(Date.parse(`${date}T00:00:00Z`) + nights * 86_400_000).toISOString().slice(0, 10),
        };
      };
      const longer = [];
      // Nearer stops cost less, and busier ones have more seats set aside for them.
      const worth = (i, steps) => Math.sqrt(busy.get(train.stops[i][0]) / steps);
      for (let i = b + 1; i < train.stops.length; i++) longer.push({ ticket: ticket(a, i), weight: worth(i, i - b) });
      for (let i = a - 1; i >= 0; i--) longer.push({ ticket: ticket(i, b), weight: worth(i, a - i) });
      const splits = [];
      for (let m = a + 1; m < b; m++) splits.push([ticket(a, m), ticket(m, b)]);
      return { train, direct: ticket(a, b), longer, splits };
    });
  }

  // What to search, best first: the trip itself, up to 5 longer tickets, then joined pairs.
  // One search covers every train on that stretch, so stretches shared by more trains come first.
  function waysToSearch(data, trip, max = 11) {
    const trains = runningTrains(data, trip);
    const tally = (entries) => {
      const found = new Map();
      for (const { id, weight, value } of entries) {
        const had = found.get(id);
        found.set(id, { value: had?.value || value, weight: (had?.weight || 0) + weight });
      }
      return [...found.values()].sort((x, y) => y.weight - x.weight).map((x) => x.value);
    };
    const longer = tally(trains.flatMap((t) => t.longer.map((l) => ({ id: legKey(l.ticket), weight: l.weight, value: l.ticket }))));
    const splits = tally(trains.flatMap((t) => t.splits.map((pair, i) => ({
      id: pair.map(legKey).join(), value: pair, weight: 1 - 2 * Math.abs((i + 1) / (t.splits.length + 1) - 0.5), // Halfway is best.
    }))));
    const list = [{ from: trip.from, to: trip.to, date: trip.date }, ...longer.slice(0, 5)];
    const has = (leg) => list.some((l) => legKey(l) === legKey(leg));
    for (const pair of splits) {
      const extra = pair.filter((leg) => !has(leg));
      if (list.length + extra.length <= max) list.push(...extra);
    }
    return list.map(({ from, to, date }) => ({ from, to, date }));
  }

  // Turns search results, {legKey: [{number, classes: [{cls, available, fare}]}]}, into tickets to buy.
  // For each train: the trip itself if it has seats, its cheapest longer ticket, and its cheapest joined pair.
  function rankWays(data, trip, results) {
    const found = [];
    for (const { train, direct, longer, splits } of runningTrains(data, trip)) {
      const priced = (leg) => {
        const listed = results[legKey(leg)]?.find((t) => t.number === train.number);
        for (const cls of trip.classes) {
          const hit = listed?.classes.find((c) => c.cls === cls && c.available >= trip.seats);
          if (hit) return { ...leg, cls, available: hit.available, fare: hit.fare || 0 };
        }
        return null;
      };
      const way = (kind, legs) => ({
        kind, number: train.number, name: train.name, legs, fare: legs.reduce((sum, l) => sum + l.fare, 0),
      });
      const cheapest = (list) => list.sort((x, y) => x.fare - y.fare).slice(0, 1);
      found.push(
        ...[priced(direct)].filter(Boolean).map((l) => way('direct', [l])),
        ...cheapest(longer.map((l) => priced(l.ticket)).filter(Boolean).map((l) => way('longer', [l]))),
        ...cheapest(splits.map((pair) => pair.map(priced)).filter((pair) => pair.every(Boolean)).map((pair) => way('split', pair))),
      );
    }
    const order = ['direct', 'longer', 'split'];
    return found.sort((x, y) => order.indexOf(x.kind) - order.indexOf(y.kind) || x.fare - y.fare);
  }

  root.Railway = { legKey, waysToSearch, rankWays, stations, findStation, showStation, destinations, trainsBetween };
})(root);
export const Railway = root.Railway;
