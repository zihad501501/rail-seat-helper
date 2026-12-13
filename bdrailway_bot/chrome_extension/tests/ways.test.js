const test = require('node:test');
const assert = require('node:assert/strict');
const rail = require('../src/railway.js');
const saved = require('../src/railway-data.js');

const line = (number, off, ...stops) => ({ number, name: `TRAIN ${number}`, off, stops });
const data = { trains: [
  line('1', [], ['A', '08:00'], ['B', '09:00'], ['C', '10:00'], ['D', '11:00'], ['E', '12:00']),
  line('2', [], ['B', '22:00'], ['C', '23:30'], ['D', '00:30'], ['E', '02:00']),
  line('3', ['Sun'], ['B', '07:00'], ['D', '09:00'], ['E', '10:00']),
] };
const trip = { from: 'B', to: 'D', date: '2026-12-20', trains: [], classes: ['S_CHAIR', 'SNIGDHA'], seats: 2 }; // A Sunday.
const key = (s) => rail.legKey(s);
const seats = (number, available, fare, cls = 'S_CHAIR') => ({ number, classes: [{ cls, available, fare }] });

test('searches the trip itself, then longer tickets, then joined ones', () => {
  const list = rail.waysToSearch(data, trip).map((s) => `${s.from}${s.to} ${s.date.slice(-2)}`);
  assert.equal(list[0], 'BD 20');
  assert.ok(list.includes('BE 20') && list.includes('AD 20'), list.join());
  assert.ok(list.includes('BC 20') && list.includes('CD 20'), list.join());
  assert.equal(new Set(list).size, list.length);
});

test('never searches more than it should', () => {
  for (const [from, to] of [['Dhaka', 'Chattogram'], ['Dhaka', 'Panchagarh'], ['Khulna', 'Dhaka'], ['Cumilla', 'Feni']]) {
    assert.ok(rail.waysToSearch(saved, { ...trip, from, to }).length <= 11);
  }
});

test('uses the next date for a part that starts after midnight', () => {
  const late = rail.waysToSearch(saved, { ...trip, from: 'Dhaka', to: 'Chattogram', trains: ['742'] });
  const second = late.filter((s) => s.to === 'Chattogram' && s.from !== 'Dhaka');
  assert.ok(second.length && second.every((s) => s.date === '2026-12-21' || s.from === 'Biman_Bandar'), JSON.stringify(second));
});

test('offers a longer ticket on the same train', () => {
  const results = { [key({ ...trip, to: 'E' })]: [seats('1', 5, 300)] };
  const [way] = rail.rankWays(data, trip, results);
  assert.equal(way.kind, 'longer');
  assert.deepEqual(way.legs.map((l) => [l.from, l.to, l.cls, l.available]), [['B', 'E', 'S_CHAIR', 5]]);
  assert.equal(way.fare, 300);
});

test('joins two tickets on one train only when both have enough seats', () => {
  const first = key({ ...trip, to: 'C' });
  const second = key({ ...trip, from: 'C' });
  const ok = rail.rankWays(data, trip, { [first]: [seats('1', 4, 100)], [second]: [seats('1', 2, 120)] });
  assert.equal(ok[0].kind, 'split');
  assert.equal(ok[0].fare, 220);
  assert.deepEqual(rail.rankWays(data, trip, { [first]: [seats('1', 4, 100)], [second]: [seats('1', 1, 120)] }), []);
  assert.deepEqual(rail.rankWays(data, trip, { [first]: [seats('1', 4, 100)], [second]: [seats('2', 9, 120)] }), []);
});

test('puts the trip itself first, then one ticket before two, and skips trains and classes not wanted', () => {
  const results = {
    [key(trip)]: [seats('2', 3, 250)],
    [key({ ...trip, to: 'E' })]: [seats('1', 5, 300)],
    [key({ ...trip, to: 'C' })]: [seats('1', 4, 100)],
    [key({ ...trip, from: 'C' })]: [seats('1', 4, 100)],
  };
  assert.deepEqual(rail.rankWays(data, trip, results).map((w) => w.kind), ['direct', 'longer', 'split']);
  assert.deepEqual(rail.rankWays(data, { ...trip, trains: ['2'] }, results).map((w) => w.number), ['2']);
  assert.deepEqual(rail.rankWays(data, { ...trip, classes: ['AC_B'] }, results), []);
});

test('a train that is off that day is never offered', () => {
  assert.deepEqual(rail.rankWays(data, trip, { [key({ ...trip, to: 'E' })]: [seats('3', 9, 100)] }), []);
});
