// Owns the saved state, the saved sign-in, reminders and alerts. Runs in Chrome, Brave, Edge and both apps.
importScripts('core.js', 'vault.js', 'railway-data.js', 'railway.js', 'web-link.js');

const ACTIVE = new Set(['armed', 'watching']);
const NIGHT_MS = 12 * 60 * SeatCore.MINUTE;
const HOUR_MS = 60 * SeatCore.MINUTE;
const REMIND_MS = 10 * SeatCore.MINUTE;
const READY_MS = 1 * SeatCore.MINUTE;
const clearReminders = () => Promise.all(['night', 'hour', 'remind', 'ready', 'check'].map((name) => chrome.alarms.clear(name)));

// Jobs read the railway site in a background tab: 'plan' reads a seat plan, 'ways' looks for other tickets.
const JOBS = ['plan', 'ways'];
const getJob = async (name) => (await chrome.storage.local.get(name))[name] || { status: 'idle' };
const getRun = async () => (await chrome.storage.local.get('run')).run || { status: 'idle' };

// 'system' lets the screen go dark but not the computer, which would miss the opening.
const safeKeepAwake = (level = 'display') => {
  try { chrome.power?.requestKeepAwake?.(level); } catch { /* Optional on some Chromium builds */ }
};
const safeReleaseAwake = () => {
  try { chrome.power?.releaseKeepAwake?.(); } catch { /* Optional on some Chromium builds */ }
};

// Updates run one at a time so two of them can't overwrite each other.
let queue = Promise.resolve();
function inTurn(task) {
  const job = queue.then(task);
  queue = job.catch(() => {});
  return job;
}

function updateJob(name, change) {
  return inTurn(async () => {
    const job = await getJob(name);
    if (job.status === 'reading') await chrome.storage.local.set({ [name]: { ...job, ...change(job) } });
    return job;
  });
}

// The last 20 finished runs, with what happened in each, newest first.
async function remember(run) {
  const { history = [] } = await chrome.storage.local.get('history');
  const { trip, status, message, log = [] } = run;
  await chrome.storage.local.set({ history: [{ at: Date.now(), trip, status, message, log }, ...history].slice(0, 20) });
}

function updateRun(change) {
  return inTurn(async () => {
    const current = await getRun();
    const patch = typeof change === 'function' ? change(current) : change;
    if (!patch) return current;
    const next = { ...current, ...patch };
    if (next.message && next.message !== current.message) {
      next.log = [...next.log || [], [Date.now(), next.message]].slice(-40);
    }
    await chrome.storage.local.set({ run: next });
    await showBadge(next);
    if (ACTIVE.has(current.status) && !ACTIVE.has(next.status)) await remember(next);
    if (!ACTIVE.has(next.status)) {
      await clearReminders();
      safeReleaseAwake();
    }
    return next;
  });
}

async function showBadge(run) {
  const [text, color] = { armed: ['ON', '#1d5c8f'], watching: ['...', '#1d5c8f'], held: ['OK', '#1b7f4b'] }[run.status] || ['', '#666'];
  await chrome.action.setBadgeBackgroundColor({ color });
  await chrome.action.setBadgeText({ text });
}

async function focusTab(tabId) {
  try {
    const tab = await chrome.tabs.update(tabId, { active: true });
    await chrome.windows.update(tab.windowId, { focused: true, drawAttention: true });
  } catch { /* The tab was closed; onRemoved deals with that. */ }
}

async function notify(id, title, message, extra = {}) {
  try {
    await chrome.notifications.create(id, {
      type: 'basic', iconUrl: chrome.runtime.getURL('icons/128.png'), title, message, priority: 2, requireInteraction: true, ...extra,
    });
  } catch { /* The computer or browser may block notifications. */ }
}

async function playSound(sound, tabId) {
  try {
    if (await chrome.offscreen.hasDocument()) await chrome.offscreen.closeDocument();
    await chrome.offscreen.createDocument({
      url: `src/sound.html?${sound}`, reasons: ['AUDIO_PLAYBACK'], justification: 'Plays the alert when seats are held.',
    });
  } catch {
    if (tabId) chrome.tabs.sendMessage(tabId, { type: 'playBeep', sound }).catch(() => {});
  }
}

async function alertUser({ title, text, sound }, tabId) {
  await notify('seat-helper', title, text);
  if (sound) await playSound(sound, tabId);
}

// The one alert that matters most. Switching it off silences the notification, never the sound.
async function paymentReady({ train, cls, seats, route, autoContinue }, { tabId, on }) {
  if (tabId) await focusTab(tabId);
  await chrome.notifications.clear('seat-helper');
  if (on) {
    const next = autoContinue ? 'Enter the OTP if asked, then pay.' : 'Check the seats, press CONTINUE PURCHASE and pay.';
    await notify('seat-helper-payment', 'Seats held. Time for payment', `${train}, ${cls}: ${seats.join(', ')}. ${route}. ${next}`,
      { buttons: [{ title: 'Open and pay' }] });
  }
  await playSound('long', tabId);
}

// With only an app window open there is no ordinary window to put a tab in, so this makes one.
async function openTab(active) {
  const windows = await chrome.windows.getAll({ windowTypes: ['normal'] });
  if (windows.length) return chrome.tabs.create({ windowId: windows.at(-1).id, url: 'about:blank', active });
  const made = await chrome.windows.create({ url: 'about:blank', focused: active });
  return made.tabs[0];
}

async function start(settings) {
  const now = Date.now();
  const problems = SeatCore.validate(settings, now);
  if (problems.length) return { problems };

  const openAt = SeatCore.openingTime(settings.date, settings.openTime);
  const armed = openAt > now;
  // The tab needs its id saved before the page loads, or the page won't know it is the one in use.
  const tab = await openTab(true);
  await chrome.tabs.update(tab.id, { autoDiscardable: false }).catch(() => {});
  await clearReminders();
  await chrome.storage.local.set({ settings });
  await updateRun({
    status: armed ? 'armed' : 'watching', tabId: tab.id, startedAt: now, openAt, errors: 0, lastCheck: now, held: [], log: [],
    trip: `${settings.from} to ${settings.to}, ${SeatCore.toSiteDate(settings.date)}`,
    message: armed ? 'Signing in early & waiting for tickets to open.' : 'Looking for seats.',
  });
  if (armed) {
    if (openAt - HOUR_MS > now) chrome.alarms.create('hour', { when: openAt - HOUR_MS });
    if (openAt - REMIND_MS > now) chrome.alarms.create('remind', { when: openAt - REMIND_MS });
    if (openAt - READY_MS > now) chrome.alarms.create('ready', { when: openAt - READY_MS });
  }
  if (openAt - REMIND_MS <= now) safeKeepAwake();
  else if (openAt - NIGHT_MS <= now) safeKeepAwake('system');
  else chrome.alarms.create('night', { when: openAt - NIGHT_MS });
  await chrome.tabs.update(tab.id, { url: SeatCore.searchUrl(settings) });
  nextCheck = setTimeout(checkTab, 1000);
  return { ok: true };
}

// The browser tells nobody when a page dies, and the booking would wait there for ever, so this looks for itself.
// The Android app restarts dead pages on its own and gives its tabs no status.
let nextCheck;
async function checkTab() {
  clearTimeout(nextCheck);
  const run = await getRun();
  const tab = ACTIVE.has(run.status) && await chrome.tabs.get(run.tabId).catch(() => null);
  if (!tab?.status) return;
  if (tab.status === 'unloaded') {
    const { settings } = await chrome.storage.local.get('settings');
    await start(settings); // In a new tab. This one can go once the booking no longer points at it.
    await chrome.tabs.remove(tab.id).catch(() => {});
    return;
  }
  // An alarm is slow but survives this worker being put to sleep. Around the opening every second counts.
  chrome.alarms.create('check', { when: Date.now() + SeatCore.MINUTE / 2 });
  if (Math.abs(Date.now() - run.openAt) < REMIND_MS) nextCheck = setTimeout(checkTab, 2000);
}

async function startEarlyLogin({ phone, password }) {
  const status = await SeatVault.saveCredentials(chrome.storage.local, { phone, password });
  const tab = await openTab(true);
  await chrome.storage.local.set({ earlyLoginTabId: tab.id });
  await chrome.tabs.update(tab.id, { url: `${SeatCore.SITE}/login` });
  return { ok: true, ...status };
}

// Works in a tab behind the current one, so the popup stays open.
async function startJob(name, first, extra) {
  for (const job of JOBS) await endJob({ job });
  const tab = await openTab(false);
  await chrome.storage.local.set({
    [name]: { status: 'reading', tabId: tab.id, settings: first, message: 'Opening the railway site.', ...extra },
  });
  await chrome.tabs.update(tab.id, { url: SeatCore.searchUrl(first) });
}

const readPlan = ({ settings, dates }) => startJob('plan', { ...settings, date: dates[0] }, { dates: dates.slice(1) });

function findWays({ settings }) {
  const [first, ...queue] = Railway.waysToSearch(RAILWAY_DATA, settings);
  return startJob('ways', { ...settings, ...first }, { trip: settings, queue, total: queue.length + 1, results: {} });
}

async function endJob({ job: name, ok, message }) {
  const job = await updateJob(name, () => ({ status: ok ? 'done' : 'stopped', message: message || '' }));
  if (job.status !== 'reading') return;
  const tab = await chrome.tabs.get(job.tabId).catch(() => null);
  if (!tab) return;
  await chrome.tabs.remove(tab.id);
  // The person was sent to that tab to sign in, which closed the popup.
  if (tab.active && ok) await alertUser({ title: 'Ready', text: 'Open Rail Seat Helper to see what I found.' });
}

// ---------- Learning when tickets open ----------
// `opens` holds what was seen for each train. `watch` is the route being looked at until its time is known.

const getWatch = async () => (await chrome.storage.local.get('watch')).watch || { on: false };
const setWatch = (patch) => inTurn(async () => chrome.storage.local.set({ watch: { ...await getWatch(), ...patch } }));

function trainsOn({ from, to }, date) {
  const [a, b] = [from, to].map((s) => Railway.findStation(RAILWAY_DATA, s));
  return a && b ? Railway.trainsBetween(RAILWAY_DATA, a, b, date).filter((t) => t.runs).map((t) => t.number) : [];
}

async function noteSighting(seen) {
  await inTurn(async () => {
    const { opens = {} } = await chrome.storage.local.get('opens');
    await chrome.storage.local.set({ opens: SeatCore.noteSighting(opens, { ...seen, expected: trainsOn(seen, seen.date) }) });
  });
}

async function watchOpening({ from, to }) {
  await stopWatching('');
  await chrome.storage.local.set({ watch: { on: true, from, to, message: '' } });
  await look();
}

async function stopWatching(message) {
  const { on, tabId } = await getWatch();
  if (!on) return;
  await chrome.alarms.clear('look');
  await setWatch({ on: false, tabId: null, message });
  if (tabId) await chrome.tabs.remove(tabId).catch(() => {});
}

async function planNextLook() {
  const watch = await getWatch();
  const now = Date.now();
  const date = SeatCore.newestDate(now);
  const trains = trainsOn(watch, date);
  const { opens = {} } = await chrome.storage.local.get('opens');
  const learned = trains.map((t) => SeatCore.learnedOpening(opens[t])).filter(Boolean);
  const when = SeatCore.nextLook({
    now, wide: learned.find((l) => !l.precise), done: !trains.length || trains.some((t) => opens[t]?.[date]?.open),
  });
  await setWatch({ next: when });
  chrome.alarms.create('look', { when });
  return learned.find((l) => l.precise && l.date === SeatCore.bdDate(now)); // Pinned down today.
}

// Opens the newest date in a background tab. The page reports back and the tab is closed.
async function look() {
  const watch = await getWatch();
  if (!watch.on) return;
  if (watch.tabId) await chrome.tabs.remove(watch.tabId).catch(() => {}); // The last look never answered.
  await setWatch({ tabId: null });
  const found = await planNextLook();
  if (found) return openingFound(watch, found);
  const date = SeatCore.newestDate(Date.now());
  if (ACTIVE.has((await getRun()).status) || !trainsOn(watch, date).length) return; // A booking run reports what it sees itself.
  const tab = await openTab(false);
  await setWatch({ tabId: tab.id });
  await chrome.tabs.update(tab.id, { url: SeatCore.searchUrl({ ...watch, date, classes: ['S_CHAIR'] }) });
}

async function looked({ result }, sender) {
  const watch = await getWatch();
  if (!watch.on || watch.tabId !== sender.tab?.id) return;
  await setWatch({ tabId: null });
  await chrome.tabs.remove(sender.tab.id).catch(() => {});
  if (result === 'check') {
    await stopWatching('Stopped, because the railway site asked for a security check.');
    return;
  }
  if (result === 'login' && !watch.signedOut) {
    await alertUser({ title: 'Sign in needed', text: 'Sign in on the railway site so I can keep looking for the opening time.' });
  }
  await setWatch({ signedOut: result === 'login' });
  const found = await planNextLook();
  if (found) await openingFound(watch, found);
  else if (result === 'busy') { // The site is asking for fewer visits, so stay away for a while.
    const when = Date.now() + 10 * SeatCore.MINUTE;
    await setWatch({ next: when });
    chrome.alarms.create('look', { when });
  }
}

async function openingFound({ from, to }, { time }) {
  await stopWatching('');
  const [h, m] = time.split(':').map(Number);
  await alertUser({
    title: 'Opening time found', sound: 'short',
    text: `${Railway.showStation(from)} to ${Railway.showStation(to)} tickets opened at ${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'} today.`,
  });
}

async function resumeWatching() {
  if (!(await getWatch()).on) return;
  await setWatch({ tabId: null });
  await look();
}
chrome.runtime.onInstalled.addListener(resumeWatching);

// The Windows app opens its page at the same moment as the browser, which can be before the extension is ready.
async function reloadAppPage() {
  const tabs = await chrome.tabs.query({ url: chrome.runtime.getURL('src/popup.html') });
  for (const tab of tabs) await chrome.tabs.reload(tab.id).catch(() => {});
}
chrome.runtime.onInstalled.addListener(reloadAppPage);
chrome.runtime.onStartup.addListener(reloadAppPage);

async function isAuthorizedTab(tabId, url) {
  if (!tabId || !String(url || '').startsWith(`${SeatCore.SITE}/`)) return false;
  const run = await getRun();
  if (run.tabId === tabId && ACTIVE.has(run.status)) return true;
  for (const name of JOBS) {
    const job = await getJob(name);
    if (job.status === 'reading' && job.tabId === tabId) return true;
  }
  const watch = await getWatch();
  if (watch.on && watch.tabId === tabId) return true;
  const { earlyLoginTabId } = await chrome.storage.local.get('earlyLoginTabId');
  return earlyLoginTabId === tabId;
}

const handlers = {
  sighting: noteSighting,
  watch: watchOpening,
  unwatch: () => stopWatching(''),
  looked,
  saveLogin: ({ phone, password }) => SeatVault.saveCredentials(chrome.storage.local, { phone, password }),
  clearLogin: () => SeatVault.clearCredentials(chrome.storage.local),
  loginStatus: () => SeatVault.credentialStatus(chrome.storage.local),
  earlyLogin: startEarlyLogin,
  async getLogin(_, sender) {
    if (!(await isAuthorizedTab(sender.tab?.id, sender.url))) return { creds: null };
    return { creds: await SeatVault.loadCredentials(chrome.storage.local) };
  },
  async earlyLoginDone(_, sender) {
    const { earlyLoginTabId } = await chrome.storage.local.get('earlyLoginTabId');
    if (earlyLoginTabId === sender.tab?.id) await chrome.storage.local.remove('earlyLoginTabId');
    return { ok: true };
  },
  async start({ settings }) {
    const result = await start(settings);
    if (result.ok) for (const job of JOBS) await endJob({ job });
    return result;
  },
  plan: readPlan,
  ways: findWays,
  jobDone: endJob,
  stop: ({ message }) => updateRun((run) => ACTIVE.has(run.status) && { status: 'stopped', message: message || 'Stopped.' }),
  async hello(_, sender) {
    for (const name of JOBS) {
      const job = await getJob(name);
      if (job.status === 'reading' && job.tabId === sender.tab?.id) return { mine: true, job: name, run: job, settings: job.settings };
    }
    const watch = await getWatch();
    if (watch.on && watch.tabId === sender.tab?.id) return { mine: true, looking: true };
    const { earlyLoginTabId } = await chrome.storage.local.get('earlyLoginTabId');
    if (earlyLoginTabId && earlyLoginTabId === sender.tab?.id) {
      return { mine: true, earlyLogin: true, run: { status: 'watching', message: 'Signing in early...' }, settings: {} };
    }
    const { settings } = await chrome.storage.local.get('settings');
    const run = await getRun();
    return { run, settings, mine: run.tabId === sender.tab?.id && ACTIVE.has(run.status) };
  },
  // A page update that arrives after Stop must not start things again.
  progress: ({ job, patch }, sender) => (JOBS.includes(job)
    ? updateJob(job, (current) => current.tabId === sender.tab?.id && patch)
    : updateRun((run) => run.tabId === sender.tab?.id && ACTIVE.has(run.status) && patch)),
  async paymentReady(info, sender) {
    const run = await getRun();
    if (run.tabId !== sender.tab?.id) return;
    const { settings } = await chrome.storage.local.get('settings');
    await paymentReady(info, { tabId: run.tabId, on: settings.notifyOnPayment !== false });
  },
  testPaymentNotification: () => paymentReady(
    { train: 'TEST, no real booking', cls: 'S_CHAIR', seats: ['KA-12', 'KA-13'], route: 'Dhaka to Cumilla', autoContinue: true }, { on: true },
  ),
  async alert({ title, text, sound }, sender) {
    await focusTab(sender.tab.id);
    await alertUser({ title, text, sound }, sender.tab?.id);
  },
  soundDone: () => chrome.offscreen.closeDocument().catch(() => {}),
};

// Only browsers that can add scripts to a page can connect a website. The two apps can't, and don't load WebLink.
if (globalThis.WebLink && chrome.scripting && chrome.permissions) {
  Object.assign(handlers, WebLink.create({
    core: SeatCore, railway: Railway, data: RAILWAY_DATA,
    ext: {
      getRun,
      start: handlers.start,
      plan: readPlan,
      ways: findWays,
      endJob,
      stop: handlers.stop,
      loginStatus: handlers.loginStatus,
      testAlert: handlers.testPaymentNotification,
      async showTab() {
        const run = await getRun();
        if (run.tabId) await focusTab(run.tabId);
      },
      // Only a finished run can be cleared. One still going has to be stopped first.
      clearRun: () => inTurn(async () => {
        if (ACTIVE.has((await getRun()).status)) return;
        await chrome.storage.local.set({ run: { status: 'idle' } });
        await showBadge({ status: 'idle' });
      }),
    },
  }).handlers);
}

// A connected website may only send 'web' messages. Everything else is for the extension's own pages and the railway site.
const fromWebsite = ({ tab, origin }) => Boolean(tab && /^https?:/.test(origin || '') && origin !== SeatCore.SITE);

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg?.type !== 'web' && fromWebsite(sender)) return false;
  const handler = handlers[msg?.type];
  if (!handler) return false;
  Promise.resolve(handler(msg, sender)).then(
    (result) => reply(result ?? {}),
    (error) => reply({ problems: [error.message] }),
  );
  return true;
});

chrome.alarms.onAlarm.addListener(async ({ name }) => {
  if (name === 'look') return look();
  if (name === 'check') return checkTab();
  const run = await getRun();
  if (run.status !== 'armed') return;
  if (name === 'night') return safeKeepAwake('system');
  if (name === 'hour') {
    await alertUser({ title: 'Tickets open in 1 hour', sound: 'short', text: 'Keep this device on, with the browser or app open.' }, run.tabId);
    return;
  }
  safeKeepAwake();
  await focusTab(run.tabId);
  if (name === 'remind') {
    await alertUser({
      title: 'Tickets open in 10 minutes', sound: 'short',
      text: 'Checking your early sign-in now. Keep the railway tab in front.',
    }, run.tabId);
  }
});

chrome.tabs.onRemoved.addListener(async (tabId) => {
  const { earlyLoginTabId } = await chrome.storage.local.get('earlyLoginTabId');
  if (earlyLoginTabId === tabId) await chrome.storage.local.remove('earlyLoginTabId');
  for (const name of JOBS) {
    await updateJob(name, (job) => job.tabId === tabId && { status: 'stopped', message: 'Stopped because its railway tab was closed.' });
  }
  const run = await getRun();
  if (run.tabId !== tabId || !ACTIVE.has(run.status)) return;
  await updateRun({ status: 'stopped', message: 'Stopped because the railway tab was closed.' });
  await alertUser({ title: 'Seat Helper stopped', text: 'The railway tab was closed. Start your booking again.' });
});

// Tab ids don't survive a restart, so anything going on needs a new tab.
async function afterRestart() {
  await chrome.storage.local.remove('earlyLoginTabId');
  for (const name of JOBS) await updateJob(name, () => ({ status: 'stopped', message: '' }));
  await resumeWatching();
  const run = await getRun();
  if (!ACTIVE.has(run.status)) return;
  const { settings } = await chrome.storage.local.get('settings');
  // Long after the opening, the person has moved on and would not expect seats to be held.
  if (settings && run.openAt > Date.now() - REMIND_MS && (await start(settings)).ok) {
    await alertUser({ title: 'Carrying on after a restart', text: `${run.trip}. Your booking is set up again.` });
    return;
  }
  await updateRun({ status: 'stopped', message: 'Stopped by a restart.' });
  await alertUser({ title: 'Seat Helper stopped', text: 'It was closed or restarted. Start your booking again.' });
}
chrome.runtime.onStartup.addListener(afterRestart);

async function openRunTab(id) {
  chrome.notifications.clear(id);
  const run = await getRun();
  if (run.tabId) await focusTab(run.tabId);
}
chrome.notifications.onClicked.addListener(openRunTab);
chrome.notifications.onButtonClicked.addListener((id) => openRunTab(id));
