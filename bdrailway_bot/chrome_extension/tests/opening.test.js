const test = require('node:test');
const assert = require('node:assert');
const core = require('../src/core.js');

const at = (text) => Date.parse(`${text}+06:00`);
const DATE = '2026-12-23'; // Goes on sale on 13 December.
const see = (opens, time, listed, extra = {}) => core.noteSighting(opens, {
  date: DATE, expected: ['742', '802'], listed, now: at(`2026-12-13T${time}`), closedAt: at(`2026-12-13T${time}`), ...extra,
});

test('learns the opening time from the last look before and the first look after', () => {
  let opens = see({}, '07:58:30', {});
  opens = see(opens, '07:59:30', {});
  opens = see(opens, '08:00:20', { 742: 12 });
  opens = see(opens, '08:05:00', { 742: 3, 802: 9 });
  const got = core.learnedOpening(opens['742']);
  assert.equal(got.time, '08:00');
  assert.equal(got.precise, true);
  assert.equal(got.date, '2026-12-13');
});

test('a train first seen on sale teaches nothing on its own', () => {
  assert.equal(core.learnedOpening(see({}, '09:00:00', { 742: 12 })['742']), null);
  assert.equal(core.learnedOpening(undefined), null);
});

test('a listed train without seats proves neither open nor closed', () => {
  let opens = see({}, '07:59:00', {});
  opens = see(opens, '08:01:00', { 742: 0 });
  assert.equal(core.learnedOpening(opens['742']), null);
});

test('a wide gap is reported but is not precise', () => {
  const got = core.learnedOpening(see(see({}, '09:30:00', {}), '10:00:10', { 742: 5 })['742']);
  assert.equal(got.precise, false);
  assert.deepEqual([got.from, got.to], [at('2026-12-13T09:30:00'), at('2026-12-13T10:00:10')]);
});

test('an odd time is never rounded to later than the last look before it', () => {
  assert.equal(core.learnedOpening(see(see({}, '08:03:10', {}), '08:05:20', { 742: 5 })['742']).time, '08:03');
});

test('going missing later does not undo a train seen on sale', () => {
  const opens = see(see(see({}, '07:59:30', {}), '08:00:20', { 742: 5 }), '11:00:00', {});
  assert.equal(core.learnedOpening(opens['742']).time, '08:00');
});

test('only looks on the opening day count', () => {
  assert.deepEqual(see({}, '07:59:30', {}, { now: at('2026-12-14T07:59:30') }), {});
});

test('a newer precise day beats an older one, and old days are forgotten', () => {
  let opens = {};
  for (let d = 10; d < 18; d++) {
    const day = (time) => ({ date: `2026-12-${d + 10}`, now: at(`2026-12-${d}T${time}`), closedAt: at(`2026-12-${d}T${time}`) });
    const hour = d < 17 ? '08' : '14';
    opens = see(opens, '', {}, day(d < 17 ? '07:59:30' : '13:59:30'));
    opens = see(opens, '', { 742: 5 }, day(`${hour}:00:30`));
  }
  assert.equal(core.learnedOpening(opens['742']).time, '14:00');
  assert.ok(Object.keys(opens['742']).length <= 5);
});

test('looks every minute near likely times, otherwise every half hour', () => {
  const next = (now, extra = {}) => new Date(core.nextLook({ now: at(now), ...extra }) + 6 * 3600e3).toISOString().slice(5, 16);
  assert.equal(next('2026-12-13T00:20:00'), '12-13T00:50');
  assert.equal(next('2026-12-13T07:40:00'), '12-13T07:58'); // Never sleeps through 8 AM.
  assert.equal(next('2026-12-13T07:59:00'), '12-13T08:00');
  assert.equal(next('2026-12-13T08:30:00'), '12-13T09:00');
  assert.equal(next('2026-12-13T13:45:00'), '12-13T13:58');
  assert.equal(next('2026-12-13T09:00:00', { done: true }), '12-14T00:05'); // On sale already: try tomorrow's date.
  const wide = { from: at('2026-12-13T10:00:00'), to: at('2026-12-13T10:30:00') };
  assert.equal(next('2026-12-14T09:50:00', { wide }), '12-14T09:59');
  assert.equal(next('2026-12-14T10:12:00', { wide }), '12-14T10:13');
});

test('a day of looking stays gentle on the site', () => {
  let now = at('2026-12-13T00:05:00');
  let looks = 0;
  while (now < at('2026-12-14T00:05:00')) { now = core.nextLook({ now }); looks++; }
  assert.ok(looks < 80, String(looks));
});

test('the newest date on sale is ten days from today in Bangladesh', () => {
  assert.equal(core.newestDate(at('2026-12-13T00:10:00')), DATE);
  assert.equal(core.newestDate(at('2026-12-12T23:50:00')), '2026-12-22');
});
