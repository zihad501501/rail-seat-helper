const core = globalThis.SeatCore;
const rail = globalThis.Railway;
const DATA = globalThis.RAILWAY_DATA;
const ACTIVE = new Set(['armed', 'watching']);
const el = (id) => document.getElementById(id);
const make = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

const DAY = 24 * 60 * core.MINUTE;
const nextToOpen = () => {
  const bd = Date.now() + 6 * 60 * core.MINUTE;
  const passed = new Date(bd).getUTCHours() >= 8;
  return new Date(bd + (core.ADVANCE_DAYS + (passed ? 1 : 0)) * DAY).toISOString().slice(0, 10);
};

let settings = {
  from: '', to: '', date: nextToOpen(), openTime: '08:00', seats: 1, allowFewer: false, window: false,
  autoContinue: true, notifyOnPayment: true, passengers: [], classes: [], trains: [], wanted: [],
};
let seenTrains = {};
let seatMaps = {};
let run = { status: 'idle' };
let plan = { status: 'idle' };
let ways = { status: 'idle' };
let trips = []; // Saved trips.
let history = [];
let opens = {}; // When each train was seen going on sale.
let watch = { on: false };
let loginVault = { saved: false, maskedPhone: '' };
let coach = ''; // The coach being shown.

const bdTime = (ms) => new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Dhaka', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true,
}).format(ms);
const bdDay = (ms) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', weekday: 'short', day: 'numeric', month: 'short' }).format(ms);
const clock = (hhmm) => {
  const [h, m] = hhmm.split(':');
  return `${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'}`;
};
const taka = (n) => `৳${n.toLocaleString('en-IN')}`;
const toggled = (list, item) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

// The timetable, plus any train the railway site has listed for this route since it was saved.
function routeTrains() {
  const planned = rail.trainsBetween(DATA, settings.from, settings.to, settings.date);
  const seen = (seenTrains[`${settings.from}>${settings.to}`.toLowerCase()] || [])
    .filter((t) => !planned.some((p) => p.number === t.number))
    .map((t) => ({ number: t.number, name: t.name.replace(/\s*\(\d+\)$/, ''), runs: true }));
  return [...planned, ...seen];
}

function change(patch) {
  const route = `${settings.from}>${settings.to}`;
  const key = planKey(settings);
  settings = { ...settings, ...patch };
  if (`${settings.from}>${settings.to}` !== route) Object.assign(settings, { trains: [], wanted: [], timeSet: false });
  if (key && planKey(settings) !== key) settings.wanted = []; // Seat names belong to one train and class.
  useLearnedTime();
  chrome.storage.local.set({ draft: settings });
  el('problems').hidden = true;
  render();
}

// The earliest time known for the chosen trains, or for any train on the route.
function learnedForRoute() {
  const trains = settings.trains.length ? settings.trains : routeTrains().map((t) => t.number);
  const known = trains.map((t) => core.learnedOpening(opens[t])).filter(Boolean);
  return known.sort((a, b) => b.precise - a.precise || a.time.localeCompare(b.time))[0] || null;
}

// A time the person typed is never replaced.
function useLearnedTime() {
  const known = learnedForRoute();
  if (known?.precise && !settings.timeSet) settings.openTime = known.time;
}

function renderVault() {
  const badge = el('login-badge');
  badge.textContent = loginVault.saved ? `Early login: ${loginVault.maskedPhone}` : 'Manual sign-in';
  badge.classList.toggle('ok', loginVault.saved);
  el('clear-login').hidden = !loginVault.saved;
  el('password').placeholder = loginVault.saved ? 'Saved (leave blank to keep)' : 'Railway password';
}

function renderLearning() {
  const known = learnedForRoute();
  let text = 'Not sure when these tickets open?';
  let label = 'Find out for me';
  let press = () => chrome.runtime.sendMessage({ type: 'watch', from: settings.from, to: settings.to });
  if (watch.on) {
    const route = `${rail.showStation(watch.from)} to ${rail.showStation(watch.to)}`;
    text = watch.signedOut ? `Sign in on the railway site so I can keep looking at ${route}.`
      : `Finding out when ${route} opens. Next look: ${watch.next ? bdTime(watch.next) : 'now'}. Keep your browser open and stay signed in.`;
    label = 'Stop looking';
    press = () => chrome.runtime.sendMessage({ type: 'unwatch' });
  } else if (known?.precise) {
    text = `Tickets opened at ${clock(known.time)} on ${bdDay(known.to)}.`;
    label = 'Check again';
    if (settings.openTime !== known.time) {
      label = `Use ${clock(known.time)}`;
      press = () => change({ timeSet: false });
    }
  } else if (known) {
    text = `Tickets opened between ${bdTime(known.from)} and ${bdTime(known.to)}.`;
    label = 'Find the exact time';
  } else if (watch.message) text = watch.message;
  el('learn').hidden = !watch.on && !(rail.findStation(DATA, settings.from) && rail.findStation(DATA, settings.to) && routeTrains().length);
  el('learn-text').textContent = text;
  el('learn-button').textContent = label;
  el('learn-button').onclick = press;
}

// Rebuilding a list would drop the keyboard focus, so put it back.
function fill(box, children) {
  const focused = [...box.children].indexOf(document.activeElement);
  const { scrollTop } = box;
  box.replaceChildren(...children);
  box.scrollTop = scrollTop;
  box.children[focused]?.focus();
}

function toggle(pressed, onclick, ...children) {
  const button = make('button', { type: 'button', onclick }, ...children);
  button.setAttribute('aria-pressed', pressed);
  return button;
}

const rank = (list, item) => (list.includes(item) ? String(list.indexOf(item) + 1) : '');

function openingText() {
  const at = core.openingTime(settings.date, settings.openTime);
  if (Number.isNaN(at)) return '';
  if (at > Date.now()) return `Starts ${bdTime(at)}. Signs in early and speeds up at 8 AM and 2 PM.`;
  const next = core.openings(settings.date, settings.openTime).find((t) => t > Date.now());
  return next ? `May already be on sale. I will look now, and speed up at ${bdTime(next)}.` : 'Already on sale. I will look now, then keep checking.';
}

function renderTrains() {
  const trains = routeTrains();
  fill(el('trains'), trains.map((t) => toggle(
    settings.trains.includes(t.number),
    () => change({ trains: toggled(settings.trains, t.number) }),
    make('span', { className: 'rank', textContent: rank(settings.trains, t.number) }),
    make('span', { className: t.runs ? '' : 'off', textContent: `${t.name} (${t.number})${t.runs ? '' : ', off that day'}` }),
    make('span', { className: 'times', textContent: t.departs ? `${clock(t.departs)} – ${clock(t.arrives)}` : '' }),
  )));
  const both = settings.from && settings.to;
  el('trains-hint').textContent = !both ? 'Choose both stations to see the trains.'
    : !trains.length ? 'No direct train in the timetable. I will still search.'
      : settings.trains.length ? 'Only these trains, in this order.' : 'Any of these trains. Press one to choose.';
}

// The plan shown is for the first-choice train and class.
const planKey = (s) => (s.trains[0] && s.classes[0] ? `${s.trains[0]}|${s.classes[0]}` : '');

function renderPlan() {
  const [number] = settings.trains;
  const [cls] = settings.classes;
  const train = routeTrains().find((t) => t.number === number);
  const key = planKey(settings);
  const map = key && seatMaps[key];
  const reading = plan.status === 'reading';
  const mine = plan.settings && planKey(plan.settings) === key;

  el('plan-title').textContent = key ? `${train?.name || 'Train'} (${number}), ${cls}`
    : 'Choose a train and a class above to see the seats.';
  el('plan-load').disabled = !key || reading;
  el('plan-load').textContent = reading ? 'Loading the seat plan…' : map ? 'Refresh seat plan' : 'Show seat plan';
  el('plan-cancel').hidden = !reading;
  el('plan-message').textContent = reading || mine ? plan.message || '' : '';

  el('plan-map').hidden = !map;
  if (map) {
    const coaches = map.all.filter((c) => map.coaches[c]);
    if (!coaches.includes(coach)) {
      coach = coaches.find((c) => settings.wanted.some((w) => w.startsWith(`${c}-`))) || coaches[0];
    }
    const trip = core.tripKey(settings);
    const bookedIn = (c) => (map.booked?.[c]?.trip === trip ? map.booked[c].seats : null);
    const known = bookedIn(coach);
    fill(el('plan-coaches'), coaches.map((c) => {
      const booked = bookedIn(c);
      const free = booked && map.coaches[c].flat().filter(Boolean).length - booked.length;
      const button = toggle(c === coach, () => { coach = c; render(); }, c);
      if (booked) button.append(make('small', { textContent: ` ${free}` }));
      button.setAttribute('aria-label', booked ? `Coach ${c}, ${free} free` : `Coach ${c}`);
      return button;
    }));
    const rows = map.coaches[coach] || [];
    const focused = document.activeElement?.dataset?.seat;
    const { scrollTop } = el('plan-seats');
    el('plan-seats').replaceChildren(...rows.map((row) => make('div', { className: 'seat-line' }, ...row.map((seat) => {
      if (!seat) return make('span');
      const place = rank(settings.wanted, seat);
      const booked = !!known?.includes(seat);
      const button = toggle(!!place, () => change({ wanted: toggled(settings.wanted, seat) }), seat.split('-').pop());
      button.dataset.seat = seat;
      button.classList.toggle('booked', booked);
      button.title = `${seat}${booked ? ', booked' : ''}${place ? `, choice ${place}` : ''}`;
      button.setAttribute('aria-label', button.title);
      return button;
    }))));
    el('plan-seats').scrollTop = scrollTop;
    if (focused) el('plan-seats').querySelector(`[data-seat="${focused}"]`)?.focus();
    if (!el('plan-message').textContent) {
      el('plan-message').textContent = known ? `Booked seats as of ${bdTime(map.booked[coach].at)}.`
        : 'This is the layout only. Who has booked what is not known for your date yet.';
    }
  }

  if (document.activeElement !== el('wanted')) el('wanted').value = settings.wanted.join(', ');
  const extra = settings.wanted.length - settings.seats;
  el('plan-hint').textContent = !settings.wanted.length ? 'Leave empty to take the best seats together.'
    : extra > 0 ? `You are booking ${settings.seats}. The other ${extra} ${extra === 1 ? 'is a backup' : 'are backups'}.`
      : extra < 0 ? 'I will add the nearest free seats to make up your number.'
        : 'If one is taken, I will pick the nearest free seat.';
}

// ---------- Other ways ----------

const KINDS = {
  direct: () => 'Your own trip has seats',
  longer: ([leg]) => {
    const { from, to } = ways.trip;
    return leg.to !== to ? `Ticket to ${rail.showStation(leg.to)}, you get off at ${rail.showStation(to)}`
      : `Ticket from ${rail.showStation(leg.from)}, you board at ${rail.showStation(from)}`;
  },
  split: ([leg]) => `Two tickets, joined at ${rail.showStation(leg.to)}. You may have to change seats`,
};

function renderWays() {
  const reading = ways.status === 'reading';
  const trip = { ...settings, from: rail.findStation(DATA, settings.from), to: rail.findStation(DATA, settings.to) };
  const onSale = settings.date <= core.newestDate(Date.now());
  const ready = !!(trip.from && trip.to && trip.classes.length && onSale);
  const done = !reading && !!ways.checkedAt;
  const found = done ? rail.rankWays(DATA, ways.trip, ways.results).slice(0, 8) : [];
  const about = ways.trip && `${tripName(ways.trip)}, ${core.toSiteDate(ways.trip.date)}`;

  el('ways-find').disabled = !ready || reading;
  el('ways-find').textContent = reading ? 'Looking…' : 'Look for other tickets';
  el('ways-cancel').hidden = !reading;
  el('ways-hint').textContent = reading || (!done && ways.message) ? ways.message
    : found.length ? `${about}, as of ${bdTime(ways.checkedAt)}. Press a ticket to set it up.`
      : done ? `No tickets found for ${about} with those trains, classes and seats.`
        : !onSale ? 'Works once your date is on sale.'
          : !ready ? 'Choose both stations and a class first.'
            : 'Checks longer tickets and joined tickets on the same trains. Takes about a minute and a half.';

  el('ways-list').replaceChildren(...found.map((way) => make('div', { className: 'way' },
    make('b', { textContent: `${way.name} (${way.number}), ${taka(way.fare)} each` }),
    make('span', { className: 'hint', textContent: KINDS[way.kind](way.legs) }),
    ...way.legs.map((leg) => make('button', {
      type: 'button',
      onclick: () => {
        change({ from: leg.from, to: leg.to, date: leg.date });
        change({ trains: [way.number], classes: [leg.cls] });
        el('start').scrollIntoView({ block: 'center' });
        el('start').focus();
      },
    }, `${rail.showStation(leg.from)} → ${rail.showStation(leg.to)}, ${clock(leg.departs)}, ${leg.cls}`,
    make('small', { textContent: ` ${leg.available} left, ${taka(leg.fare)}` }))))));
}

// ---------- Saved trips and past runs ----------

const tripName = (t) => `${rail.showStation(t.from)} → ${rail.showStation(t.to)}`;

function renderTrips() {
  el('trips').hidden = !trips.length;
  fill(el('trips'), trips.map((t) => {
    const remove = make('button', { type: 'button', className: 'remove', textContent: '×', onclick: () => saveTrips(trips.filter((x) => x !== t)) });
    remove.setAttribute('aria-label', `Remove ${tripName(t)}`);
    return make('span', { className: 'trip' }, make('button', {
      type: 'button', textContent: tripName(t),
      onclick: () => { change({ from: t.from, to: t.to }); change({ ...t, date: settings.date }); },
    }), remove);
  }));
  el('save-trip').disabled = !(rail.findStation(DATA, settings.from) && rail.findStation(DATA, settings.to));
}

function saveTrips(next) {
  trips = next.slice(0, 6);
  chrome.storage.local.set({ trips });
  render();
}

function saveTrip() {
  const { date, ...rest } = settings;
  const trip = { ...rest, from: rail.findStation(DATA, settings.from), to: rail.findStation(DATA, settings.to) };
  saveTrips([trip, ...trips.filter((t) => tripName(t) !== tripName(trip))]);
}

const LAST = { held: 'Seats held', stopped: 'Stopped' };
const timeOnly = (ms) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', timeStyle: 'medium' }).format(ms);

function renderHistory() {
  el('history').hidden = !history.length;
  el('history-list').replaceChildren(...history.map((h) => make('details', {},
    make('summary', { textContent: `${bdTime(h.at)}: ${LAST[h.status] || h.status}. ${h.trip}` }),
    make('ol', {}, ...h.log.map(([at, line]) => make('li', { textContent: `${timeOnly(at)}  ${line}` }))))));
}

async function loadPlan() {
  const { trains: [number], classes: [cls] } = settings;
  const from = rail.findStation(DATA, settings.from);
  const to = rail.findStation(DATA, settings.to);
  const runsOn = (iso) => rail.trainsBetween(DATA, from, to, iso).find((t) => t.number === number)?.runs ?? true;
  const dates = core.planDates(settings.date, Date.now()).filter(runsOn);
  await chrome.runtime.sendMessage({ type: 'plan', dates, settings: { ...settings, from, to, trains: [number], classes: [cls] } });
}

function render() {
  const going = ACTIVE.has(run.status) || run.status === 'held';
  el('running').hidden = run.status === 'idle';
  el('form').hidden = going;
  el('run-title').textContent = { armed: 'Ready and waiting', watching: 'Looking for seats', held: 'Seats held' }[run.status] || 'Stopped';
  el('run-trip').textContent = run.trip || '';
  el('run-message').textContent = run.message || '';
  el('show-tab').hidden = !going;
  el('stop').hidden = !going;
  el('stop').textContent = run.status === 'held' ? 'Done' : 'Stop';

  for (const id of ['from', 'to']) if (document.activeElement !== el(id)) el(id).value = rail.showStation(settings[id]);
  for (const id of ['date', 'openTime']) if (el(id).value !== settings[id]) el(id).value = settings[id];
  for (const id of ['allowFewer', 'window', 'autoContinue']) el(id).checked = Boolean(settings[id]);
  el('notifyOnPayment').checked = settings.notifyOnPayment !== false;
  el('fewer').hidden = settings.seats === 1;
  el('passengers-wrap').hidden = !settings.autoContinue || settings.seats === 1;
  if (document.activeElement !== el('passengers')) el('passengers').value = (settings.passengers || []).join(', ');

  const options = (names) => names.map((s) => make('option', { value: rail.showStation(s) }));
  const reach = rail.destinations(DATA, settings.from);
  el('to-list').replaceChildren(...options(reach.length ? reach : rail.stations(DATA)));

  fill(el('seats'), [1, 2, 3, 4].map((n) => toggle(n === settings.seats, () => change({ seats: n }), String(n))));
  fill(el('classes'), core.CLASSES.map((c) => {
    const place = rank(settings.classes, c);
    return toggle(!!place, () => change({ classes: toggled(settings.classes, c) }),
      ...(place ? [make('span', { className: 'rank', textContent: place })] : []), c);
  }));
  renderVault();
  renderTrains();
  renderPlan();
  renderLearning();
  renderWays();
  renderTrips();
  el('classes-hint').textContent = settings.classes.map((c) => `${c}: ${core.CLASS_INFO[c]}`).join('. ');

  el('opening').textContent = openingText();
  el('start').textContent = core.openingTime(settings.date, settings.openTime) > Date.now() ? 'Get ready for opening' : 'Look for seats now';
}

async function start(event) {
  event.preventDefault();
  const from = rail.findStation(DATA, settings.from);
  const to = rail.findStation(DATA, settings.to);
  const problems = [];
  if (settings.from && !from) problems.push(`"${settings.from}" is not a railway station. Choose one from the list.`);
  if (settings.to && !to) problems.push(`"${settings.to}" is not a railway station. Choose one from the list.`);
  const result = problems.length ? { problems }
    : await chrome.runtime.sendMessage({ type: 'start', settings: { ...settings, from, to } });
  el('problems').hidden = !result.problems;
  el('problems').replaceChildren(...(result.problems || []).map((p) => make('li', { textContent: p })));
  el('problems').scrollIntoView({ block: 'nearest' });
}

async function handleSaveLogin(openTab = false) {
  const phone = el('phone').value.trim();
  const password = el('password').value;
  const reply = await chrome.runtime.sendMessage({
    type: openTab ? 'earlyLogin' : 'saveLogin',
    phone,
    password,
  });
  if (reply?.problems?.length) {
    el('login-status').textContent = reply.problems[0];
    return;
  }
  loginVault = { saved: Boolean(reply.saved), maskedPhone: reply.maskedPhone || '' };
  el('password').value = '';
  el('login-status').textContent = loginVault.saved
    ? `Saved ${loginVault.maskedPhone} on this device for early login.`
    : 'Cleared saved login.';
  renderVault();
}

async function init() {
  const saved = await chrome.storage.local.get(['settings', 'draft', 'trains', 'seatMaps', 'run', 'plan', 'opens', 'watch', 'ways', 'trips', 'history']);
  settings = { ...settings, ...(saved.draft || saved.settings) };
  seenTrains = saved.trains || {};
  seatMaps = saved.seatMaps || {};
  run = saved.run || run;
  plan = saved.plan || plan;
  opens = saved.opens || opens;
  ways = saved.ways || ways;
  trips = saved.trips || trips;
  history = saved.history || history;
  watch = saved.watch || watch;
  loginVault = (await chrome.runtime.sendMessage({ type: 'loginStatus' }).catch(() => null)) || loginVault;
  useLearnedTime();

  renderHistory();
  el('collected').textContent = DATA.collected;
  el('from-list').replaceChildren(...rail.stations(DATA).map((s) => make('option', { value: rail.showStation(s) })));
  const station = (id) => rail.findStation(DATA, el(id).value) || el(id).value.trim();
  for (const id of ['from', 'to']) {
    el(id).oninput = () => change({ [id]: station(id) });
    el(id).onblur = () => { el(id).value = rail.showStation(settings[id]); };
  }
  el('date').oninput = () => change({ date: el('date').value });
  el('openTime').oninput = () => change({ openTime: el('openTime').value, timeSet: true });
  for (const id of ['allowFewer', 'window', 'autoContinue', 'notifyOnPayment']) el(id).onchange = () => change({ [id]: el(id).checked });
  el('test-notif').onclick = () => chrome.runtime.sendMessage({ type: 'testPaymentNotification' });
  el('passengers').oninput = () => change({
    passengers: el('passengers').value.split(',').map((s) => s.trim()).filter(Boolean),
  });
  el('wanted').oninput = () => change({ wanted: core.parseSeats(el('wanted').value) });
  el('swap').onclick = () => change({ from: settings.to, to: settings.from });
  el('plan-load').onclick = loadPlan;
  el('save-login').onclick = () => handleSaveLogin(false);
  el('early-signin').onclick = () => handleSaveLogin(true);
  el('clear-login').onclick = async () => {
    loginVault = await chrome.runtime.sendMessage({ type: 'clearLogin' });
    el('phone').value = '';
    el('password').value = '';
    el('login-status').textContent = 'Cleared saved login.';
    renderVault();
  };
  el('ways-find').onclick = () => chrome.runtime.sendMessage({
    type: 'ways', settings: { ...settings, from: rail.findStation(DATA, settings.from), to: rail.findStation(DATA, settings.to) },
  });
  el('ways-cancel').onclick = () => chrome.runtime.sendMessage({ type: 'jobDone', job: 'ways' });
  el('save-trip').onclick = saveTrip;
  el('plan-cancel').onclick = () => chrome.runtime.sendMessage({ type: 'jobDone', job: 'plan' });
  el('form').onsubmit = start;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const open = tab?.url && core.settingsFromUrl(tab.url);
  if (open?.from) {
    const use = () => change({
      ...open,
      from: rail.findStation(DATA, open.from) || open.from,
      to: rail.findStation(DATA, open.to) || open.to,
      classes: open.classes.length ? open.classes : settings.classes,
    });
    el('copy').onclick = use;
    el('copy').hidden = false;
    if (!settings.from) use();
  }

  el('stop').onclick = () => (run.status === 'held'
    ? chrome.storage.local.set({ run: { status: 'idle' } }).then(() => chrome.action.setBadgeText({ text: '' }))
    : chrome.runtime.sendMessage({ type: 'stop' }));
  el('show-tab').onclick = async () => {
    const t = await chrome.tabs.update(run.tabId, { active: true }).catch(() => null);
    if (t) chrome.windows.update(t.windowId, { focused: true });
  };
  chrome.storage.onChanged.addListener((c) => {
    if (c.run) run = c.run.newValue;
    if (c.trains) seenTrains = c.trains.newValue;
    if (c.seatMaps) seatMaps = c.seatMaps.newValue;
    if (c.plan) plan = c.plan.newValue;
    if (c.opens) { opens = c.opens.newValue; useLearnedTime(); }
    if (c.watch) watch = c.watch.newValue;
    if (c.ways) ways = c.ways.newValue;
    if (c.history) { history = c.history.newValue; renderHistory(); }
    if (c.run || c.trains || c.seatMaps || c.plan || c.opens || c.watch || c.ways) render();
  });
  render();
  renderWeb(tab).catch(() => {}); // Pages the browser protects can't be looked at.
}

// Offers to connect the page behind this popup, when it says it is the Rail Seat Helper website.
async function renderWeb(tab) {
  if (!chrome.scripting || !chrome.permissions || !/^https?:/.test(tab?.url || '')) return;
  const { origin, protocol, hostname, host } = new URL(tab.url);
  const [{ result: ours }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id }, func: () => Boolean(document.querySelector('meta[name="rail-seat-helper"]')),
  });
  if (!ours) return;
  const { webOrigins = [] } = await chrome.storage.local.get('webOrigins');
  const on = webOrigins.includes(origin);
  el('web-title').textContent = on ? 'Website connected' : 'Connect this website';
  el('web-text').textContent = on ? `${host} can start and stop bookings here and see how they go.`
    : `${host} will be able to start and stop bookings here and see how they go. It can never see your password. Connect only a site you trust.`;
  el('web-button').textContent = on ? 'Disconnect' : 'Connect this website';
  el('web-button').onclick = async () => {
    if (on) await chrome.runtime.sendMessage({ type: 'webDisconnect', origin });
    else {
      // The browser only shows its question straight after the press, so nothing is waited for before it.
      const told = chrome.runtime.sendMessage({ type: 'webConnect', origin, tabId: tab.id });
      const yes = await chrome.permissions.request({ origins: [`${protocol}//${hostname}/*`] });
      const { problems } = await told;
      const reply = problems || !yes ? { problems } : await chrome.runtime.sendMessage({ type: 'webConnect', origin, tabId: tab.id });
      if (!reply.ok) {
        el('web-problem').hidden = false;
        el('web-problem').textContent = reply.problems?.[0] || 'Not connected. The browser needs your permission for this site.';
        return;
      }
    }
    await renderWeb(tab);
  };
  el('web').hidden = false;
}

init();
