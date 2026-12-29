const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../src/core.js');
const railway = require('../src/railway.js');
const data = require('../src/railway-data.js');
const { create, cleanSettings, publicState, allowed, pattern } = require('../src/web-link.js');

const stations = railway.stations(data);
const SITE = 'https://seats.example';
const good = {
  from: 'Dhaka', to: 'Chattogram', date: '2099-01-09', openTime: '08:00', seats: 2, classes: ['SNIGDHA'], trains: ['702'], wanted: ['KA-1'], passengers: ['Rahim Uddin'],
};

function fake(saved = {}, granted = true) {
  const store = { ...saved };
  const calls = [];
  const on = { addListener() {} };
  globalThis.chrome = {
    storage: { local: {
      get: async (keys) => Object.fromEntries([keys].flat().filter((k) => k in store).map((k) => [k, store[k]])),
      set: async (v) => { Object.assign(store, v); },
      remove: async (k) => { delete store[k]; },
    } },
    runtime: { id: 'ext', getManifest: () => ({ version: '1.7.0' }), getURL: (p) => `chrome-extension://ext/${p}`, onInstalled: on, onStartup: on },
    permissions: { onAdded: on, onRemoved: on, contains: async () => granted, remove: async () => { calls.push('remove'); } },
    scripting: { unregisterContentScripts: async () => {}, registerContentScripts: async (s) => { calls.push(['register', s[0].matches]); }, executeScript: async () => {} },
    tabs: { query: async () => [] },
  };
  const ext = {
    getRun: async () => store.run || { status: 'idle' }, loginStatus: async () => ({ saved: true, maskedPhone: '017****5678' }),
    start: async (m) => { calls.push(['start', m.settings]); return { ok: true }; }, plan: async (m) => { calls.push(['plan', m]); },
    stop: async () => { calls.push('stop'); },
  };
  return { store, calls, ...create({ core, railway, data, ext }).handlers };
}
const page = (extra) => ({ id: 'ext', frameId: 0, tab: { id: 1 }, origin: SITE, url: `${SITE}/en/app`, ...extra });
const popup = { id: 'ext', url: 'chrome-extension://ext/src/popup.html' };

test('answers only the exact connected site, in its main frame', async () => {
  const { web } = fake({ webOrigins: [SITE] });
  assert.equal((await web({ cmd: 'state' }, page())).data.version, '1.7.0');
  for (const wrong of [{ origin: 'https://evil.example' }, { origin: `${SITE}:8443` }, { origin: 'http://seats.example' }, { frameId: 3 }, { tab: undefined }, { id: 'other' }]) {
    assert.deepEqual(await web({ cmd: 'state' }, page(wrong)), { refused: 'not-connected' }, JSON.stringify(wrong));
  }
});

test('nobody is connected to begin with', async () => {
  assert.deepEqual(await fake().web({ cmd: 'state' }, page()), { refused: 'not-connected' });
});

test('has no command that touches the saved sign-in', async () => {
  const { web } = fake({ webOrigins: [SITE] });
  for (const cmd of ['getLogin', 'saveLogin', 'clearLogin', 'loginStatus', 'earlyLogin', 'webConnect', 'constructor', '__proto__', 'toString']) {
    assert.deepEqual(await web({ cmd }, page()), { refused: 'unknown-command' }, cmd);
  }
});

test('the state it shares has no secrets, tab ids or names', () => {
  const state = publicState({
    run: { status: 'armed', tabId: 99, message: 'x', startedAt: 1 }, settings: good, plan: { status: 'reading', tabId: 98, dates: ['x'], settings: good },
    ways: { status: 'idle', trip: good, queue: [] }, vaultCreds: { iv: 'a', data: 'b' }, vaultKey: 'k',
  }, { saved: true, maskedPhone: '017****5678', password: 'no' }, '1.7.0');
  const text = JSON.stringify(state);
  for (const secret of ['tabId', 'vault', 'password', 'Rahim', 'queue', 'dates']) assert.ok(!text.includes(secret), secret);
  assert.deepEqual(state.login, { saved: true, maskedPhone: '017****5678' });
});

test('rebuilds settings from known parts', () => {
  const s = cleanSettings({
    ...good, from: 'Atlantis', openTime: '25:00', seats: 99, classes: ['SNIGDHA', 'HACK'], trains: ['702', '1;drop'], wanted: ['KA-1', '<b>'],
    passengers: ['A<script>', 'B'.repeat(200), 'C', 'D'], tabId: 5, extra: true,
  }, { core, stations });
  assert.equal(s.from, '');
  assert.equal(s.openTime, '');
  assert.equal(s.seats, 1);
  assert.deepEqual([s.classes, s.trains, s.wanted, s.passengers], [['SNIGDHA'], ['702'], ['KA-1'], []]);
  assert.ok(!('tabId' in s) && !('extra' in s));
  assert.deepEqual(cleanSettings({ ...good, seats: 3, passengers: ['A<b>\n', 'B'.repeat(200), 'C'] }, { core, stations }).passengers, ['A b', 'B'.repeat(60)]);
  for (const junk of [null, 5, 'x', []]) assert.equal(cleanSettings(junk, { core, stations }).from, '');
});

test('starts a good trip, refuses a bad one, and never replaces a running one', async () => {
  const idle = fake({ webOrigins: [SITE] });
  assert.deepEqual((await idle.web({ cmd: 'start', data: { settings: good } }, page())).data, { ok: true });
  assert.equal(idle.calls[0][1].from, 'Dhaka');
  assert.ok((await idle.web({ cmd: 'start', data: {} }, page())).data.problems.length);
  assert.ok((await idle.web({ cmd: 'plan', data: { settings: { ...good, trains: [] } } }, page())).data.problems.includes('Choose a train first.'));
  const busy = fake({ webOrigins: [SITE], run: { status: 'watching' } });
  assert.match((await busy.web({ cmd: 'start', data: { settings: good } }, page())).data.problems[0], /already running/);
  assert.deepEqual(busy.calls, []);
});

test('connects only from the extension, only secure sites, and only with permission', async () => {
  const { webConnect, webDisconnect, store } = fake();
  assert.ok((await webConnect({ origin: SITE, tabId: 1 }, page())).problems);
  assert.ok((await webConnect({ origin: 'http://seats.example', tabId: 1 }, popup)).problems);
  assert.deepEqual(await webConnect({ origin: SITE, tabId: 1 }, popup), { ok: true });
  assert.deepEqual(store.webOrigins, [SITE]);
  assert.deepEqual(await webDisconnect({ origin: SITE }, page()), {});
  assert.deepEqual(store.webOrigins, [SITE]);
  await webDisconnect({ origin: SITE }, popup);
  assert.deepEqual(store.webOrigins, []);

  const refused = fake({}, false);
  assert.deepEqual(await refused.webConnect({ origin: SITE, tabId: 1 }, popup), { ok: false });
  assert.equal(refused.store.webOrigins, undefined);
});

test('origins and patterns', () => {
  assert.ok(allowed('https://a.example') && allowed('http://localhost:3000') && allowed('http://127.0.0.1:3000'));
  for (const bad of ['http://a.example', 'https://a.example/x', 'file:///x', 'javascript:1', '', undefined]) assert.ok(!allowed(bad), String(bad));
  assert.equal(pattern('http://localhost:3000'), 'http://localhost/*');
});
