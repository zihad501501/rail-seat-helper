const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../src/core.js');

const settings = (extra = {}) => ({
  from: 'Dhaka', to: 'Chattogram', date: '2026-12-23', openTime: '14:00',
  seats: 2, classes: ['F_BERTH'], trains: [], allowFewer: false, ...extra,
});
const trip = (name, classes) => ({
  name, classes: Object.entries(classes).map(([cls, available]) => ({ cls, available })),
});
const TURNA = trip('TURNA (742)', { S_CHAIR: 9, F_BERTH: 4, AC_B: 2 });
const SONAR = trip('SONAR BANGLA EXPRESS (788)', { SNIGDHA: 50, S_CHAIR: 100 });

test('builds the same search address the site uses', () => {
  assert.equal(core.searchUrl(settings()),
    'https://eticket.railway.gov.bd/booking/train/search?fromcity=Dhaka&tocity=Chattogram&doj=23-Dec-2026&class=F_BERTH');
});

test('station names with spaces and apostrophes survive a round trip', () => {
  const s = settings({ to: "Cox's Bazar" });
  assert.equal(core.settingsFromUrl(core.searchUrl(s)).to, "Cox's Bazar");
});

test('reads settings from a search address', () => {
  assert.deepEqual(
    core.settingsFromUrl('https://eticket.railway.gov.bd/booking/train/search?fromcity=Dhaka&tocity=Chattogram&doj=18-Dec-2026&class=F_BERTH'),
    { from: 'Dhaka', to: 'Chattogram', date: '2026-12-18', classes: ['F_BERTH'] });
  assert.equal(core.settingsFromUrl('https://example.com/booking/train/search?fromcity=Dhaka'), null);
  assert.equal(core.settingsFromUrl('https://eticket.railway.gov.bd/login'), null);
});

test('recognises its own search page, ignoring the class', () => {
  assert.ok(core.isSearchFor(core.searchUrl(settings()).replace('F_BERTH', 'S_CHAIR'), settings()));
  assert.ok(!core.isSearchFor(core.searchUrl(settings({ date: '2026-12-22' })), settings()));
});

test('opening is 10 days ahead in Bangladesh time, whatever the computer is set to', () => {
  assert.equal(new Date(core.openingTime('2026-12-23', '14:00')).toISOString(), '2026-12-13T08:00:00.000Z');
  assert.equal(new Date(core.openingTime('2027-01-05', '08:00')).toISOString(), '2026-12-26T02:00:00.000Z');
});

test('with trains listed, trains come first and then classes', () => {
  const got = core.candidates([SONAR, TURNA], settings({ trains: ['742', '788'], classes: ['AC_B', 'S_CHAIR'] }));
  assert.deepEqual(got.map(c => `${c.train}:${c.cls}`), ['742:AC_B', '742:S_CHAIR', '788:S_CHAIR']);
});

test('with no trains listed, the preferred class comes first on any train', () => {
  const got = core.candidates([SONAR, TURNA], settings({ classes: ['F_BERTH', 'S_CHAIR'] }));
  assert.deepEqual(got.map(c => `${c.train}:${c.cls}`), ['742:F_BERTH', '788:S_CHAIR', '742:S_CHAIR']);
});

test('never offers a train or class that was not asked for', () => {
  assert.deepEqual(core.candidates([SONAR], settings({ classes: ['F_BERTH'] })), []);
  assert.deepEqual(core.candidates([TURNA], settings({ trains: ['788'] })), []);
});

test('too few seats is skipped unless fewer is allowed', () => {
  const s = { classes: ['AC_B'], seats: 4 };
  assert.equal(core.candidates([TURNA], settings(s)).length, 0);
  assert.equal(core.candidates([TURNA], settings({ ...s, allowFewer: true })).length, 1);
  assert.equal(core.candidates([trip('X (1)', { AC_B: 0 })], settings({ ...s, allowFewer: true })).length, 0);
});

const grid = rows => rows.flatMap((r, row) => [...r].map((ch, col) => ({ row, col, title: `KA-${row}-${col}`, free: ch === 'o' })));
test('picks seats next to each other', () => {
  const got = core.pickSeats(grid(['o.x.o', 'xx.oo', 'o.x.x']), 2);
  assert.deepEqual(got.map(s => s.title).sort(), ['KA-1-3', 'KA-1-4']);
});
test('picks four as a block rather than scattered', () => {
  const got = core.pickSeats(grid(['o...o', '.....', 'oo...', 'oo...', 'o...o']), 4);
  assert.deepEqual(got.map(s => s.title).sort(), ['KA-2-0', 'KA-2-1', 'KA-3-0', 'KA-3-1']);
});
test('a replacement seat is chosen near the seats already held', () => {
  const held = [{ row: 2, col: 0, title: 'KA-2-0' }];
  assert.deepEqual(core.pickSeats(grid(['o...o', '.....', 'xo...']), 1, { held }).map(s => s.title), ['KA-2-1']);
});
test('returns what exists when there are not enough, and never more than 4', () => {
  assert.equal(core.pickSeats(grid(['o.x']), 3).length, 1);
  assert.equal(core.pickSeats(grid(['ooooooo']), 7).length, 4);
  assert.deepEqual(core.pickSeats(grid(['xxx']), 2), []);
});

test('reads the coach list', () => {
  assert.deepEqual(core.parseCoach('DANT - 48 Seat(s)'), { name: 'DANT', seats: 48 });
  assert.equal(core.parseCoach('Kamalapur Station (07:00 AM) 22 Dec 2026'), null);
});
test('tries the open coach first when it has room, else the fullest choice', () => {
  const coaches = [{ name: 'KA', seats: 3 }, { name: 'THA', seats: 50 }, { name: 'DA', seats: 1 }];
  assert.deepEqual(core.coachOrder(coaches, 'KA', 2).map(c => c.name), ['KA', 'THA', 'DA']);
  assert.deepEqual(core.coachOrder(coaches, 'DA', 2).map(c => c.name), ['THA', 'KA', 'DA']);
});

test('refreshes quicker just after opening, and slows down otherwise', () => {
  const open = 1_000_000;
  const mid = () => 0.5;
  const soon = core.nextDelay({ now: open + 5_000, openings: [open], errors: 0, random: mid });
  const later = core.nextDelay({ now: open + 3_600_000, openings: [open], errors: 0, random: mid });
  assert.equal(soon, 4_000);
  assert.equal(later, 30_000);
  assert.ok(core.nextDelay({ now: open + 5_000, openings: [open], errors: 3, random: mid }) >= 30_000);
  assert.equal(core.nextDelay({ now: open, openings: [open], errors: 50, random: mid }), 120_000);
  for (const r of [0, 1]) assert.ok(core.nextDelay({ now: open, openings: [open], errors: 0, random: () => r }) >= 3_000);
});

test('explains what is wrong with the form', () => {
  const now = Date.parse('2026-12-12T15:00:00Z');
  assert.deepEqual(core.validate(settings(), now), []);
  assert.match(core.validate(settings({ date: '2026-12-11' }), now)[0], /passed/);
  assert.match(core.validate(settings({ date: '2026-02-31' }), now)[0], /date/);
  assert.match(core.validate(settings({ to: 'dhaka ' }), now)[0], /different/);
  assert.match(core.validate(settings({ classes: [] }), now)[0], /class/);
  assert.match(core.validate(settings({ seats: 5 }), now)[0], /4/);
  assert.match(core.validate(settings({ openTime: '' }), now)[0], /time/);
});
