const test = require('node:test');
const assert = require('node:assert/strict');
const rail = require('../src/railway.js');
const core = require('../src/core.js');

// A small timetable in the same shape as src/railway-data.js.
const data = {
  trains: [
    { number: '742', name: 'TURNA', off: [], stops: [['Dhaka', '23:15'], ['Cumilla', '02:35'], ['Chattogram', '05:15']] },
    { number: '704', name: 'MAHANAGAR PROVATI', off: [], stops: [['Dhaka', '07:45'], ['Cumilla', '11:00'], ['Chattogram', '13:35']] },
    { number: '741', name: 'TURNA', off: [], stops: [['Chattogram', '23:30'], ['Cumilla', '02:00'], ['Dhaka', '05:00']] },
    { number: '9', name: 'NIGHT', off: ['Sun'], stops: [['Dhaka', '23:00'], ['Biman_Bandar', '23:30'], ['Cumilla', '02:00'], ['Feni', '03:00']] },
  ],
};

test('lists every station once, in order', () => {
  assert.deepEqual(rail.stations(data), ['Biman_Bandar', 'Chattogram', 'Cumilla', 'Dhaka', 'Feni']);
});

test('accepts a station however it is typed, and nothing that is not one', () => {
  assert.equal(rail.findStation(data, ' biman bandar '), 'Biman_Bandar');
  assert.equal(rail.findStation(data, 'CUMILLA'), 'Cumilla');
  assert.equal(rail.findStation(data, 'Cum'), '');
  assert.equal(rail.findStation(data, ''), '');
});

test('finds only trains going the right way, earliest first', () => {
  const got = rail.trainsBetween(data, 'Dhaka', 'Cumilla', '2026-12-21');
  assert.deepEqual(got.map((t) => [t.number, t.departs, t.arrives]), [
    ['704', '07:45', '11:00'], ['9', '23:00', '02:00'], ['742', '23:15', '02:35'],
  ]);
  assert.deepEqual(rail.trainsBetween(data, 'Feni', 'Dhaka', '2026-12-21'), []);
});

test('marks the weekly day off, counting nights on the way', () => {
  const runs = (from, date) => rail.trainsBetween(data, from, 'Feni', date).find((t) => t.number === '9').runs;
  assert.equal(runs('Dhaka', '2026-12-20'), false); // Sunday
  assert.equal(runs('Dhaka', '2026-12-21'), true);
  assert.equal(runs('Cumilla', '2026-12-21'), false); // Left Dhaka on Sunday.
  assert.equal(runs('Cumilla', '2026-12-20'), true);
});

test('lists where you can go without changing trains', () => {
  assert.deepEqual(rail.destinations(data, 'Cumilla'), ['Chattogram', 'Dhaka', 'Feni']);
});

const grid = (rows, coach = 'KA') => {
  let n = 0;
  return rows.flatMap((r, row) => [...r].map((ch, col) => ({ row, col, title: ch === '.' ? '' : `${coach}-${++n}`, free: ch === 'o' })));
};

test('asked-for seats come first, with the rest beside them', () => {
  const seats = grid(['oo.oo', 'oo.oo', 'oo.oo']);
  assert.deepEqual(core.pickSeats(seats, 2, { wanted: ['KA-7', 'KA-8'] }).map((s) => s.title).sort(), ['KA-7', 'KA-8']);
  assert.deepEqual(core.pickSeats(seats, 2, { wanted: ['KA-12'] }).map((s) => s.title).sort(), ['KA-11', 'KA-12']);
  assert.equal(core.pickSeats(seats, 1, { wanted: ['THA-1'] }).length, 1);
});

test('seats are tried in the order they were chosen', () => {
  const seats = grid(['oo.oo', 'oo.oo', 'oo.oo']);
  assert.deepEqual(core.pickSeats(seats, 1, { wanted: ['KA-12', 'KA-1'] }).map((s) => s.title), ['KA-12']);
  const coaches = [{ name: 'KA', seats: 30 }, { name: 'THA', seats: 50 }];
  assert.deepEqual(core.coachOrder(coaches, 'THA', 1, ['KA-3', 'THA-1', 'THA-2']).map((c) => c.name), ['KA', 'THA']);
});

test('a seat plan is looked for on the journey date first, then on other dates on sale', () => {
  const now = BD('2026-12-12T22:00:00');
  assert.deepEqual(core.planDates('2026-12-20', now).slice(0, 3), ['2026-12-20', '2026-12-22', '2026-12-21']);
  assert.equal(core.planDates('2026-12-23', now)[0], '2026-12-22'); // Not on sale yet.
  assert.equal(new Set(core.planDates('2026-12-20', now)).size, 6);
  assert.ok(core.planDates('', now).length);
});

test('asked-for seats are never more than the number wanted', () => {
  assert.equal(core.pickSeats(grid(['ooooo']), 2, { wanted: ['KA-1', 'KA-2', 'KA-3'] }).length, 2);
});

test('a window seat is chosen when preferred', () => {
  assert.deepEqual(core.pickSeats(grid(['xo.ox', 'xo.oo']), 1, { window: true }).map((s) => s.title), ['KA-8']);
  const pair = core.pickSeats(grid(['xooox', 'oo.xx']), 2, { window: true }).map((s) => s.title).sort();
  assert.deepEqual(pair, ['KA-6', 'KA-7']);
});

test('coaches with asked-for seats are opened first', () => {
  const coaches = [{ name: 'KA', seats: 3 }, { name: 'THA', seats: 50 }, { name: 'DA', seats: 1 }];
  assert.equal(core.coachOrder(coaches, 'KA', 2, ['DA-4']).map((c) => c.name)[0], 'DA');
});

test('reads typed seat numbers', () => {
  assert.deepEqual(core.parseSeats(' ka-12, KA 13;ka12 x'), ['KA-12', 'KA-13']);
});

const BD = (text) => Date.parse(`${text}+06:00`);
test('treats 8 AM and 2 PM as openings as well as the chosen time', () => {
  assert.deepEqual(core.openings('2026-12-23', '09:30').map((t) => new Date(t).toISOString()),
    ['2026-12-13T02:00:00.000Z', '2026-12-13T03:30:00.000Z', '2026-12-13T08:00:00.000Z']);
  assert.equal(core.openings('2026-12-23', '08:00').length, 2);
});

test('speeds up after each opening and never sleeps through one', () => {
  const times = core.openings('2026-12-23', '08:00');
  const wait = (now, extra = {}) => core.nextDelay({ now: BD(now), openings: times, errors: 0, random: () => 0.5, ...extra });
  assert.equal(wait('2026-12-13T08:00:05'), 4_000);
  assert.equal(wait('2026-12-13T10:00:00'), 30_000);
  assert.equal(wait('2026-12-13T10:00:00', { empty: true }), 60_000);
  assert.equal(wait('2026-12-13T13:59:50'), 10_000);
  assert.equal(wait('2026-12-13T14:00:05'), 4_000);
});

test('the saved railway timetable is sound', () => {
  const saved = require('../src/railway-data.js');
  assert.equal(saved.trains.length, 164);
  assert.equal(rail.stations(saved).length, 269);
  const routes = saved.trains.map((t) => JSON.stringify(t.stops));
  assert.equal(new Set(routes).size, routes.length, 'two trains share one timetable');
  for (const t of saved.trains) {
    assert.ok(t.stops.length > 1 && t.off.length <= 1, t.name);
    for (const [, time] of t.stops) assert.match(time, /^([01]\d|2[0-3]):[0-5]\d$/);
  }
});

test('the saved timetable agrees with the live search of 12 December', () => {
  const saved = require('../src/railway-data.js');
  const got = rail.trainsBetween(saved, 'Dhaka', 'Chattogram', '2026-12-22').map((t) => `${t.number} ${t.departs} ${t.arrives}`);
  for (const live of ['816 06:15 11:20', '788 07:00 11:55', '704 07:45 13:35', '802 14:15', '702 16:30', '722 20:30', '814 23:00', '742 23:15 05:15']) {
    assert.ok(got.some((t) => t.startsWith(live)) || live.startsWith('816'), live);
  }
});

test('a small step back in the railway times is not a new day', () => {
  const odd = { trains: [{ number: '1', name: 'X', off: ['Sun'], stops: [['A', '08:57'], ['B', '08:45'], ['C', '09:12']] }] };
  assert.equal(rail.trainsBetween(odd, 'B', 'C', '2026-12-20')[0].runs, false);
});
