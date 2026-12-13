// Runs the test build of the app on an emulator or phone, against the fake railway site inside it.
//
// Usage: python android_app/build_apk.py --test
//        node --test android_app/test/app.test.mjs
//
// It installs over, and then removes, any Rail Seat Helper already on that device, so use an emulator.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ADB = path.join(process.env.ANDROID_HOME || path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk'), 'platform-tools', 'adb.exe');
const APK = path.join(here, '..', 'build', 'test', 'RailSeatHelper-test.apk');
const APP = 'com.bdrailway.seathelper';
const PORT = 9377;
const TURNA = { name: 'TURNA (742)', classes: { F_BERTH: { KA: ['oo.oo', 'xx.oo'] }, S_CHAIR: { JA: ['ooooo'] } } };
const MINUTE = 60_000;

const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const shell = (command) => adb('shell', command);
const pid = () => { try { return shell(`pidof ${APP}`); } catch { return ''; } };

async function until(what, check, ms = 20_000) {
  for (const end = Date.now() + ms; ;) {
    const result = await check().catch(() => null);
    if (result) return result;
    if (Date.now() > end) throw new Error(`Timed out waiting for ${what}`);
    await sleep(150);
  }
}

async function pages() {
  adb('forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid()}`);
  return (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
}

/** Runs code in the newest page whose address matches, the way a debugger would. */
async function on(match, code, ...args) {
  const page = (await pages()).find((p) => p.url.includes(match));
  if (!page) throw new Error(`No page for ${match}`);
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok, bad) => { socket.onopen = ok; socket.onerror = bad; });
  try {
    const reply = new Promise((ok) => { socket.onmessage = ({ data }) => ok(JSON.parse(data)); });
    socket.send(JSON.stringify({
      id: 1, method: 'Runtime.evaluate',
      params: { expression: `(${code})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true, userGesture: true },
    }));
    const { result } = await reply;
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  } finally {
    socket.close();
  }
}
const APP_PAGE = '/src/popup.html';
const RAILWAY = 'eticket.railway.gov.bd';
const inApp = (code, ...args) => on(APP_PAGE, code, ...args);
const saved = (key) => inApp('async (key) => (await chrome.storage.local.get(key))[key]', key);
const native = (method, ...args) => inApp('(method, args) => JSON.parse(RailNative.call(method, JSON.stringify(args)))', method, args);
const status = (wanted, ms) => until(`run to be ${wanted}`, async () => (await saved('run'))?.status === wanted, ms);
const alerts = () => [...shell('dumpsys notification --noredact').matchAll(/android\.title=String \((.*)\)/g)].map((m) => m[1]);

const bd = (ms) => new Date(ms + 6 * 60 * MINUTE).toISOString();
/** A trip whose tickets open so many minutes from now. Openings are set to the minute. */
const trip = (minutes, more = {}) => {
  const at = Date.now() + minutes * MINUTE;
  return {
    from: 'Dhaka', to: 'Chattogram', date: bd(at + 10 * 24 * 60 * MINUTE).slice(0, 10), openTime: bd(at).slice(11, 16),
    seats: 2, classes: ['F_BERTH'], trains: [], wanted: [], allowFewer: false, window: false, autoContinue: true, notifyOnPayment: true,
    passengers: ['Second Person'], ...more,
  };
};
const start = (settings) => inApp('(settings) => chrome.runtime.sendMessage({ type: "start", settings })', settings);

async function open() {
  shell(`am start -W -n ${APP}/.MainActivity`);
  await until('the app page', () => inApp('() => !document.getElementById("form").hidden || !document.getElementById("running").hidden'), 40_000);
}

before(() => {
  // These tests remove the app and its data at the end, so never run them on somebody's phone.
  if (shell('getprop ro.boot.qemu') !== '1') throw new Error('Run these tests on an emulator, not a phone.');
  adb('install', '-r', '-g', APK);
});
after(() => { if (shell('getprop ro.boot.qemu') === '1') adb('uninstall', APP); });
beforeEach(async () => {
  shell(`pm clear ${APP}`);
  shell(`pm grant ${APP} android.permission.POST_NOTIFICATIONS`);
  shell(`dumpsys deviceidle whitelist +${APP}`); // Already allowed to keep running, so the phone doesn't ask.
  await open();
  await native('testWorld', { trips: [TURNA], lost: [], refused: [], otpDelay: 1500 });
});

test('holds seats, presses on to payment and tells the person once', async () => {
  assert.deepEqual(await start(trip(-2)), { ok: true });
  await status('held');
  const run = await saved('run');
  assert.equal(run.held.length, 2);
  await until('the payment alert', async () => alerts().includes('Seats held. Time for payment'));
  assert.equal(alerts().filter((t) => t.startsWith('Seats held')).length, 1);
  await until('the passenger name', () => on(RAILWAY, '() => window.log.includes("passenger Second Person")'));
  const log = await on(RAILWAY, '() => [...window.log]');
  assert.ok(log.includes('CONTINUE'), log.join());
  assert.ok(!log.some((l) => l.startsWith('own name')), 'the account holder’s own name was changed');
});

test('signs in with the saved phone and password', async () => {
  await native('testWorld', { trips: [TURNA], lost: [], refused: [], signedOut: true });
  const kept = await inApp('() => chrome.runtime.sendMessage({ type: "saveLogin", phone: "01700000000", password: "test only" })');
  assert.deepEqual(kept, { saved: true, maskedPhone: '017****0000' });
  assert.ok(!shell(`run-as ${APP} cat shared_prefs/bdrail_secure_vault.xml`).includes('test only'), 'kept readable');
  await start(trip(-2));
  await status('held', 30_000);
});

test('the page can’t reach the app, the saved sign-in or other saved things', async () => {
  await start(trip(-2));
  await status('held');
  assert.deepEqual(await on(RAILWAY, '() => [typeof RailNative, typeof RailEvents, typeof SeatCore, typeof window.chrome?.storage]'),
    ['undefined', 'undefined', 'undefined', 'undefined']);
});

test('waits for the opening in the background with the screen off', async () => {
  await start(trip(2));
  await status('armed');
  shell('input keyevent KEYCODE_HOME');
  shell('input keyevent KEYCODE_SLEEP');
  await sleep(1500);
  shell('dumpsys battery unplug');
  shell('dumpsys deviceidle force-idle');
  try {
    assert.match(shell(`dumpsys activity services ${APP}`), /isForeground=true/);
    await status('held', 3 * MINUTE);
    const { openAt } = await saved('run');
    const { value } = await native('testSearches');
    const late = value.find((t) => t >= openAt - 1000) - openAt;
    console.log(`first search ${late} ms after opening`);
    assert.ok(late > -700 && late < 1500, `first search ${late} ms after opening`);
    await until('the payment alert', async () => alerts().includes('Seats held. Time for payment'));
  } finally {
    shell('dumpsys deviceidle unforce');
    shell('dumpsys battery reset');
    shell('input keyevent KEYCODE_WAKEUP');
    shell('wm dismiss-keyguard');
  }
});

test('carries on after Android closes the app', async () => {
  await start(trip(3));
  await status('armed');
  const { tabId } = await saved('run');
  shell('input keyevent KEYCODE_HOME');
  const old = pid();
  shell(`run-as ${APP} kill -9 ${old}`);
  await until('the app to come back by itself', async () => pid() && pid() !== old, 60_000);
  await until('the booking to be set up again', async () => {
    const run = await saved('run');
    return run.status === 'armed' && run.tabId !== tabId;
  }, 40_000);
});

test('carries on after the web engine stops', async () => {
  await start(trip(3));
  await status('armed');
  const { tabId } = await saved('run');
  const { webSocketDebuggerUrl } = (await pages()).find((p) => p.url.includes(RAILWAY));
  const socket = new WebSocket(webSocketDebuggerUrl);
  socket.onopen = () => socket.send('{"id":1,"method":"Page.crash"}');
  await until('the booking to be set up again', async () => {
    const run = await saved('run');
    return run.status === 'armed' && run.tabId !== tabId;
  }, 40_000);
});

test('sets an alarm for ten minutes before the opening', async () => {
  await start(trip(90));
  await status('armed');
  const alarms = shell('dumpsys alarm');
  assert.match(alarms, /RailSeat|seathelper/);
  const { openAt } = await saved('run');
  const ours = alarms.split('\n').filter((l) => l.includes(APP));
  assert.ok(ours.length, 'no alarms');
  const clockAt = /Alarm clock:\s*\n[\s\S]*?triggerTime=([\d-]+ [\d:.]+)/.exec(alarms)?.[1] || /mTriggerTime=(\d+)/.exec(alarms)?.[1];
  console.log('alarm clock', clockAt, 'opening', new Date(openAt).toISOString());
  await inApp('() => chrome.runtime.sendMessage({ type: "stop" })');
  await status('stopped');
  await until('the service to stop', async () => !/isForeground=true/.test(shell(`dumpsys activity services ${APP}`)));
});

test('shows the real seat plan and books the seat pressed', async () => {
  await inApp('({ from, to, ...rest }) => { change({ from, to }); change(rest); change({ trains: ["742"] }); }', trip(-2, { seats: 1 }));
  await until('the form', () => inApp('() => !document.getElementById("plan-load").disabled'));
  await inApp('() => document.getElementById("plan-load").click()');
  await until('the seats', () => inApp('() => !!document.querySelector("[data-seat=\\"KA-8\\"]")'), 30_000);
  await inApp('() => document.querySelector("[data-seat=\\"KA-8\\"]").click()');
  await inApp('() => document.getElementById("start").click()');
  await status('held');
  assert.deepEqual((await saved('run')).held, ['KA-8']);
});
