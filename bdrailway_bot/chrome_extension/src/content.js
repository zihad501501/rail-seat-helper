// Drives the railway page in the one tab the user started:
// 1. Performs optional Early Auto-Login using locally encrypted credentials (never bypasses CAPTCHAs).
// 2. Keeps session alive before opening time and fires search at exact server opening time.
// 3. Holds pre-selected train/class/coach/seats, and optionally presses CONTINUE PURCHASE & pre-fills
//    co-passenger names so the user only enters OTP (if asked) and completes payment.
(async () => {
  'use strict';

  const core = globalThis.SeatCore;
  const ACTIVE = new Set(['armed', 'watching', 'reading']);
  const SEARCH_PATH = '/booking/train/search';
  // Reload before opening (10m, 2m, 30s) to confirm early sign-in is still valid.
  const CHECK_MARKS = [10 * core.MINUTE, 2 * core.MINUTE, 30 * 1000];

  const SLOW_DOWN = 'The railway site asked me to slow down. Wait a few minutes, then try again.';
  const PHONE_SEL = 'input[placeholder*="mobile" i], input[formcontrolname*="mobile" i], input[name="mobile_number"], input#mobile_number, input[type="tel"]';
  const PASS_SEL = 'input[type="password"], input[formcontrolname*="password" i], input[name="password"]';
  const LOGIN_BTN_SEL = 'button.login-form-submit-btn, app-login button[type="submit"], form button[type="submit"], button#login';

  class Stopped extends Error {}

  const $ = (sel, from = document) => from.querySelector(sel);
  const $$ = (sel, from = document) => [...from.querySelectorAll(sel)];
  const text = (el) => (el?.textContent || '').replace(/\s+/g, ' ').trim();
  const onLogin = () => location.pathname.startsWith('/login') || location.pathname.startsWith('/auth/login');
  const onSearch = () => location.pathname === SEARCH_PATH;

  // Fallback audio chime inside the tab if offscreen audio is restricted by a Chromium fork.
  function playTabBeep(kind) {
    try {
      const beeps = kind === 'long' ? 10 : 3;
      const ctx = new (globalThis.AudioContext || globalThis.webkitAudioContext)();
      for (let i = 0; i < beeps; i++) {
        const at = ctx.currentTime + i * 0.42;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = i % 2 ? 1175 : 880;
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(0.35, at + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.34);
        osc.connect(gain).connect(ctx.destination);
        osc.start(at);
        osc.stop(at + 0.38);
      }
    } catch { /* Autoplay policy may block until user interaction */ }
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === 'playBeep') playTabBeep(msg.sound);
  });

  function setAngularInput(el, value) {
    if (!el) return false;
    el.focus();
    const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    if (desc?.set) desc.set.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
    return true;
  }

  // ---------- Reading the page ----------

  const tripElements = () => $$('app-single-trip');
  const readTrips = () => tripElements().map((el) => ({
    name: text($('h2', el)),
    classes: $$('.single-seat-class', el).map((box) => ({
      cls: text($('.seat-class-name', box)),
      // A class without a button can't be booked, whatever its count says.
      available: $('.book-now-btn', box) ? Number(text($('.all-seats', box))) || 0 : 0,
      fare: parseFloat(text($('.seat-class-fare', box)).replace(/[^\d.]/g, '')) || 0,
    })),
  }));

  // A seat being selected, or already selected, also keeps the class `seat-available`.
  const UNAVAILABLE = ['seat-selected', 'seat-hidden', 'seat-booked', 'seat-in-progress', 'seat-disabled', 'request_pending'];
  const seatMap = () => $('app-seat-layout');
  const seatButton = (title) => $$('.btn-seat', seatMap() || document).find((b) => b.title === title);
  const selectedSeats = () => $$('.btn-seat.seat-selected').map((b) => b.title);
  const readSeats = () => $$('.seat-row', seatMap() || document).flatMap((row, r) =>
    $$('.btn-seat', row).map((b, c) => ({
      row: r, col: c, title: b.title,
      free: !!b.title && !b.disabled && b.classList.contains('seat-available')
        && !UNAVAILABLE.some((cls) => b.classList.contains(cls)),
    })));

  // A Cloudflare check the person has to complete. The invisible version has no size, so it is ignored.
  const challengeShowing = () => [
    ...$$('iframe[src*="challenges.cloudflare.com"], .cf-turnstile'),
    ...$$('input[name="cf-turnstile-response"]').map((el) => el.parentElement),
  ].some((el) => el && el.offsetWidth > 20 && el.offsetHeight > 20);

  // The site's answer for a date that is not on sale yet. It appears only once the answer has arrived.
  const noTrains = () => /No train found/i.test(text($('.no-ticket-found-first-msg')));

  const tooOften = () => /requesting too frequently/i.test(text($('.swal2-popup')));

  // Tells the background which trains are on sale for this date, so it can learn when sales open.
  async function reportSighting(askedAt, offset = 0) {
    const { from, to, date } = core.settingsFromUrl(location.href) || {};
    const trips = readTrips();
    if (!date || (!trips.length && !noTrains())) return;
    const listed = Object.fromEntries(trips.map((t) => [core.trainNumber(t.name), t.classes.reduce((n, c) => n + c.available, 0)]));
    await chrome.runtime.sendMessage({ type: 'sighting', from, to, date, listed, closedAt: askedAt + offset, now: Date.now() + offset });
  }

  async function rememberTrains() {
    const url = core.settingsFromUrl(location.href);
    const list = readTrips()
      .map((t) => ({ number: core.trainNumber(t.name), name: t.name, classes: t.classes.map((c) => c.cls) })).filter((t) => t.number);
    if (url && list.length) {
      const { trains = {} } = await chrome.storage.local.get('trains');
      trains[`${url.from}>${url.to}`.toLowerCase()] = list;
      await chrome.storage.local.set({ trains });
    }
  }

  // The popup draws these so seats can be chosen in advance. `booked` belongs to one journey only.
  let lastMap = '';
  async function rememberSeatMap() {
    const trip = seatMap()?.closest('app-single-trip');
    const number = core.trainNumber(text($('h2', trip || document)));
    const cls = trip && text($('.selected-seat-type .seat-class-name', trip));
    const rows = $$('.seat-row', seatMap() || document.createElement('i'))
      .map((row) => $$('.btn-seat', row).map((b) => (b.classList.contains('seat-hidden') ? '' : b.title)));
    const coach = /^(.+)-\d+$/.exec(rows.flat().find(Boolean) || '')?.[1];
    const key = `${number}|${cls}`;
    const { from, to, date } = core.settingsFromUrl(location.href) || {};
    const seats = $$('.btn-seat.seat-booked', seatMap() || document).map((b) => b.title).filter(Boolean);
    const now = [key, date, coach, seats].join('|');
    if (!number || !cls || !coach || lastMap === now) return;
    lastMap = now;
    const { seatMaps = {} } = await chrome.storage.local.get('seatMaps');
    const all = $$('#select-bogie option').map((o) => core.parseCoach(text(o))?.name).filter(Boolean);
    const old = seatMaps[key];
    seatMaps[key] = {
      all,
      coaches: { ...old?.coaches, [coach]: rows },
      booked: { ...old?.booked, [coach]: { trip: core.tripKey({ from, to, date }), at: Date.now(), seats } },
    };
    await chrome.storage.local.set({ seatMaps });
  }

  // The railway server's clock decides when tickets open, not this computer's.
  async function clockOffset() {
    try {
      const before = Date.now();
      const reply = await fetch('/favicon.ico', { method: 'HEAD', cache: 'no-store' });
      const after = Date.now();
      const server = Date.parse(reply.headers.get('date'));
      const offset = server + 500 - (before + after) / 2;
      return Number.isFinite(offset) ? offset : 0;
    } catch {
      return 0;
    }
  }

  // ---------- Set up ----------

  const hello = await chrome.runtime.sendMessage({ type: 'hello' });
  if (!hello.mine) {
    // Not in use here: only note which trains run and how their seats are laid out, for the popup.
    let seen = '';
    setInterval(() => {
      if (!onSearch() || !(tripElements().length || noTrains())) return;
      if (seen !== location.href) {
        seen = location.href;
        rememberTrains();
        reportSighting(Date.now() - 15_000);
      }
      rememberSeatMap();
    }, 1000);
    return;
  }

  if (hello.looking) { // A quick look, in a background tab, at whether the newest date is on sale.
    const until = Date.now() + 45_000;
    let result = 'silent';
    while (Date.now() < until && result === 'silent') {
      await new Promise((r) => setTimeout(r, 250));
      if (onLogin()) result = 'login';
      else if (challengeShowing()) result = 'check';
      else if (tooOften()) result = 'busy';
      else if (onSearch() && (tripElements().length || noTrains())) result = 'seen';
    }
    if (result === 'seen') {
      await new Promise((r) => setTimeout(r, 300));
      await reportSighting(performance.timeOrigin, await clockOffset());
    }
    await chrome.runtime.sendMessage({ type: 'looked', result });
    return;
  }

  const { settings, job, earlyLogin } = hello; // `job` is 'plan' or 'ways' in a background tab.
  let { run } = hello;
  let stopped = false;
  let autoLoginAttempted = false;
  const box = makeStatusBox();

  chrome.storage.onChanged.addListener((changes) => {
    if (earlyLogin) return;
    const change = changes[job || 'run'];
    if (!change) return;
    run = change.newValue;
    if (!ACTIVE.has(run.status)) stopped = true;
    box.show(run);
  });

  const progress = (patch) => {
    run = { ...run, ...patch };
    box.show(run);
    if (earlyLogin) return Promise.resolve();
    return chrome.runtime.sendMessage({ type: 'progress', job, patch });
  };
  const alertUser = (title, body, sound) => chrome.runtime.sendMessage({ type: 'alert', title, text: body, sound });
  const stop = (message) => (earlyLogin
    ? chrome.runtime.sendMessage({ type: 'earlyLoginDone' })
    : chrome.runtime.sendMessage({ type: job ? 'jobDone' : 'stop', job, message }));

  async function sleep(ms) {
    await new Promise((r) => setTimeout(r, ms));
    if (stopped) throw new Stopped();
  }

  // Polls until `test` gives something, and waits for the person while a bot check is showing.
  async function waitFor(test, ms) {
    let deadline = Date.now() + ms;
    let asked = false;
    for (;;) {
      if (challengeShowing()) {
        if (!asked) {
          asked = true;
          await progress({ message: 'Complete the security check on the page. I will carry on after it.' });
          await alertUser('Security check', 'Complete the check on the railway page to carry on.', 'short');
        }
        deadline = Date.now() + ms;
      } else {
        const result = test();
        if (result) return result;
        if (Date.now() > deadline) return null;
      }
      await sleep(60);
    }
  }

  // Any page other than search, sign-in or home could be a purchase in progress. Never reload it.
  const onOtherPage = () => !onSearch() && !onLogin() && location.pathname !== '/';

  async function goToSearch() {
    if (stopped) throw new Stopped();
    location.assign(core.searchUrl(settings));
    await new Promise(() => {}); // The page is being replaced.
  }

  // ---------- Early Auto-Login & Steps ----------

  async function tryAutoLogin() {
    if (autoLoginAttempted || !onLogin()) return false;
    const { creds } = (await chrome.runtime.sendMessage({ type: 'getLogin' }).catch(() => ({}))) || {};
    if (!creds?.phone || !creds?.password) return false;

    autoLoginAttempted = true;
    await progress({ message: 'Signing in early with your saved phone & password…' });
    const ready = await waitFor(() => $(LOGIN_BTN_SEL) || $(PHONE_SEL), 6_000);
    if (!ready || !onLogin()) return !onLogin();

    const phoneInput = $(PHONE_SEL);
    const passInput = $(PASS_SEL);
    if (phoneInput) setAngularInput(phoneInput, creds.phone);
    if (passInput) setAngularInput(passInput, creds.password);
    await sleep(120);
    if (challengeShowing()) {
      await waitFor(() => !challengeShowing(), 120_000);
    }
    const btn = $(LOGIN_BTN_SEL);
    if (btn && !btn.disabled) btn.click();

    const signedIn = await waitFor(() => !onLogin(), 8_000);
    return Boolean(signedIn);
  }

  async function ensureSignedIn() {
    await waitFor(() => onLogin() || $('app-search-result') || (!onSearch() && $('app-root')?.children.length > 1), 30_000);
    if (!onLogin()) return;

    await tryAutoLogin();
    if (!onLogin()) {
      if (earlyLogin) return;
      await goToSearch();
      return;
    }

    await progress({ message: 'Sign in on this page. I will carry on by myself after that.' });
    await alertUser('Sign in needed', 'Sign in on the railway page and the helper carries on.', 'short');
    while (onLogin()) await sleep(250);
    if (!earlyLogin) await goToSearch();
  }

  async function waitForOpening() {
    const offset = await clockOffset();
    const now = () => Date.now() + offset;
    await progress({ message: 'Signed in early! Waiting for tickets to open.', clockOffset: offset });
    let reported = false;
    while (now() < run.openAt) {
      if (!reported && onSearch() && noTrains()) {
        reported = true;
        await reportSighting(performance.timeOrigin, offset);
      }
      const due = CHECK_MARKS.some((mark) => run.lastCheck < run.openAt - mark && now() >= run.openAt - mark);
      if (due && !onOtherPage()) {
        await progress({ lastCheck: now() });
        await goToSearch();
      }
      await sleep(Math.min(250, Math.max(10, run.openAt - now())));
    }
    if (onOtherPage()) return stop('Stopped because you opened another page.');
    await progress({ status: 'watching', message: 'Tickets are opening now.' });
    await goToSearch();
  }

  // Asked for a date too far ahead, the site quietly shows its newest date instead.
  const otherDate = () => onSearch() && !core.isSearchFor(location.href, settings)
    && core.isSearchFor(location.href, { ...settings, date: core.settingsFromUrl(location.href)?.date });

  async function loadTrips() {
    const started = Date.now();
    const found = await waitFor(() => {
      if (onLogin()) return 'login';
      if (tripElements().length) return 'trips';
      if (noTrains()) return 'none';
      if (tooOften()) return 'busy';
      return Date.now() - started > 12_000 && /NOT FINDING ANY TICKET/i.test(document.body.textContent) && 'none';
    }, 25_000);
    if (found === 'trips') await sleep(150);
    if (found === 'trips' || found === 'none') await reportSighting(performance.timeOrigin, run.clockOffset);
    return otherDate() && found !== 'login' && found !== 'busy' ? 'none' : found;
  }

  async function closeSeatMap() {
    if (!seatMap()) return;
    $('.btn-close-seat-layout', seatMap())?.click();
    await waitFor(() => !seatMap(), 2_000);
  }

  async function openSeatMap({ tripIndex, cls }) {
    await closeSeatMap();
    const trip = tripElements()[tripIndex];
    const body = trip && $('.trip-collapsible', trip);
    if (!body) return false;
    if (!body.classList.contains('trip-collapsed')) { // The site's name for an open train.
      $('.trip-collapse-btn', trip).click();
      await waitFor(() => body.classList.contains('trip-collapsed'), 1_500);
    }
    const classBox = $$('.single-seat-class', trip).find((b) => text($('.seat-class-name', b)) === cls);
    const button = classBox && $('.book-now-btn', classBox);
    if (!button) return false;
    button.click();
    return !!(await waitFor(() => $('.btn-seat[title]:not([title=""])', seatMap() || document), 10_000));
  }

  async function openCoach(option) {
    const select = $('#select-bogie');
    if (!select || select.value === option.value) return true;
    const before = readSeats().map((s) => s.title).join();
    select.value = option.value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    return !!(await waitFor(() => {
      const after = readSeats().map((s) => s.title).join();
      return after && after !== before;
    }, 5_000));
  }

  async function selectSeat(title) {
    let asked = false;
    if (!selectedSeats().includes(title)) seatButton(title)?.click();
    const result = await waitFor(() => {
      const list = seatButton(title)?.classList;
      if (!list) return 'gone';
      if (list.contains('seat-selected')) return 'mine';
      if (list.contains('seat-booked')) return 'taken';
      const pending = list.contains('request_pending') || list.contains('seat-in-progress');
      asked ||= pending;
      return asked && !pending && 'refused';
    }, 6_000);
    return result === 'mine';
  }

  async function releaseSeats() {
    for (const title of selectedSeats()) {
      seatButton(title)?.click();
      await waitFor(() => !selectedSeats().includes(title), 4_000);
    }
  }

  async function holdSeats(choice) {
    const need = settings.allowFewer ? 1 : settings.seats;
    await progress({ message: `Opening ${choice.cls} on ${choice.name}.` });
    if (!(await openSeatMap(choice))) return [];

    const select = $('#select-bogie');
    const options = $$('option', select || document.createElement('select'))
      .map((o) => ({ value: o.value, ...core.parseCoach(text(o)) })).filter((o) => o.name);
    const openName = options.find((o) => o.value === select?.value)?.name;
    const wanted = settings.wanted || [];
    const ordered = core.coachOrder(options, openName, settings.seats, wanted);
    const hasWanted = (titles) => wanted.some((seat) => titles.includes(seat));
    // First only coaches with a chosen seat still free, so a second choice there beats any other seat.
    const chosen = ordered.filter((c) => wanted.some((seat) => seat.startsWith(`${c.name}-`)));
    const tries = [...chosen.map((coach) => [coach, true]), ...ordered.slice(0, 4).map((coach) => [coach, false])];

    for (const [coach, onlyWanted] of tries.length ? tries : [[null, false]]) {
      if (coach && !(await openCoach(coach))) continue;
      rememberSeatMap();
      const refused = new Set();
      while (selectedSeats().length < settings.seats && refused.size < 6) {
        const open = readSeats().map((s) => ({ ...s, free: s.free && !refused.has(s.title) }));
        const held = selectedSeats().length;
        const free = open.filter((s) => s.free).map((s) => s.title);
        if (held + free.length < need || (onlyWanted && !held && !hasWanted(free))) break;
        const next = core.pickSeats(open, settings.seats - held, {
          held: open.filter((s) => selectedSeats().includes(s.title)), wanted, window: settings.window,
        });
        if (!next.length) break;
        for (const seat of next) {
          await progress({ message: `Selecting ${seat.title}.` });
          if (!(await selectSeat(seat.title))) { refused.add(seat.title); break; }
        }
      }
      if (selectedSeats().length >= need) return selectedSeats();
      await releaseSeats();
    }
    return [];
  }

  // Waits in the background, because the names come after the OTP. The run counts as finished by then, so
  // this must not use sleep(), which stops when the run does.
  function fillPassengersLater() {
    const names = (settings.passengers || []).slice(0, settings.seats - 1);
    if (!names.length) return;
    const timer = setInterval(() => {
      const fields = $$('input[formcontrolname*="name" i], input[name*="passenger" i], input[placeholder*="passenger" i]')
        .filter((f) => !f.readOnly && !f.disabled && f.type !== 'hidden' && f.offsetWidth);
      if (fields.length < names.length + 1) return;
      clearInterval(timer);
      // The last boxes are the co-passengers. The first is the account holder's own name.
      fields.slice(-names.length).forEach((field, i) => { if (!field.value) setAngularInput(field, names[i]); });
    }, 500);
    setTimeout(() => clearInterval(timer), 15 * core.MINUTE);
  }

  async function refreshLater(message, { errors = 0, empty = false } = {}) {
    await rememberTrains();
    await closeSeatMap();
    const leftOpen = !!seatMap();
    const slowDown = tooOften();
    const delay = slowDown ? 2 * core.MINUTE : core.nextDelay({
      now: Date.now() + (run.clockOffset || 0), openings: core.openings(settings.date, settings.openTime), errors, empty,
    });
    await progress({ errors, message: `${slowDown ? 'The railway site asked me to slow down.' : message} Checking again in about ${Math.round(delay / 1000)} s.` });
    for (const until = Date.now() + delay; Date.now() < until;) {
      if (onOtherPage() || (seatMap() && !leftOpen)) return stop('Stopped because you took over on the page.');
      await sleep(200);
    }
    return goToSearch();
  }

  async function lookForSeats() {
    if (onOtherPage()) return stop('Stopped because you opened another page.');
    if (!core.isSearchFor(location.href, settings) && !otherDate()) return goToSearch();
    await progress({ message: 'Loading trains.' });

    const loaded = await loadTrips();
    if (loaded === 'login') return ensureSignedIn();
    if (loaded === 'none') return refreshLater('Not on sale yet.', { empty: true });
    if (loaded === 'busy') return refreshLater('');
    if (!loaded) return refreshLater('The site did not answer.', { errors: (run.errors || 0) + 1 });

    const trips = readTrips();
    for (const choice of core.candidates(trips, settings)) {
      const held = await holdSeats(choice);
      if (!held.length) continue;
      await progress({ status: 'held', held, message: `${choice.name}, ${choice.cls}: ${held.join(', ')}` });
      $('.continue-btn')?.scrollIntoView({ block: 'center' });
      if (settings.autoContinue) {
        $('.continue-btn')?.click();
        fillPassengersLater();
      }
      const name = (s) => s.replace(/_/g, ' ');
      return chrome.runtime.sendMessage({
        type: 'paymentReady', train: choice.name, cls: choice.cls, seats: held,
        route: `${name(settings.from)} to ${name(settings.to)}`, autoContinue: !!settings.autoContinue,
      });
    }

    const offered = trips.some((t) => t.classes.some((c) => settings.classes.includes(c.cls))
      && (!settings.trains.length || settings.trains.includes(core.trainNumber(t.name))));
    return refreshLater(offered ? 'No matching seats right now.' : 'None of your trains has your class.');
  }

  // Opens every coach of one train and class so the popup can draw it. Never presses a seat.
  async function readSeatPlan() {
    const [number] = settings.trains;
    const [cls] = settings.classes;
    if (!core.isSearchFor(location.href, settings) && !otherDate()) return goToSearch();
    const loaded = await loadTrips();
    if (loaded === 'login') return ensureSignedIn();
    if (loaded === 'busy') return stop(SLOW_DOWN);
    if (!loaded) return stop('The railway site did not answer. Try again.');
    await rememberTrains();

    const trips = loaded === 'trips' ? readTrips() : [];
    const tripIndex = trips.findIndex((t) => core.trainNumber(t.name) === number);
    const classes = trips[tripIndex]?.classes.map((c) => c.cls);
    if (classes?.length && !classes.includes(cls)) return stop(`This train has no ${cls}. It has ${classes.join(', ')}.`);
    if (tripIndex < 0 || !(await openSeatMap({ tripIndex, cls }))) {
      const [date, ...dates] = run.dates;
      if (!date) return stop('Sold out on every date I checked, so the railway shows no seat plan. Try again later.');
      await progress({ dates, settings: { ...settings, date }, message: `No plan that day. Trying ${core.toSiteDate(date)}.` });
      return location.assign(core.searchUrl({ ...settings, date }));
    }

    await rememberSeatMap();
    const options = $$('#select-bogie option').map((o) => ({ value: o.value, name: core.parseCoach(text(o))?.name }));
    let read = 0;
    for (const option of options) {
      await progress({ message: `Reading coach ${option.name}, ${++read} of ${options.length}.` });
      if (await openCoach(option)) await rememberSeatMap();
    }
    return chrome.runtime.sendMessage({ type: 'jobDone', job, ok: true });
  }

  // Searches one stretch of the line per page load and keeps what each train has. Never opens a seat map.
  async function findWays() {
    if (!core.isSearchFor(location.href, settings) && !otherDate()) return goToSearch();
    const loaded = await loadTrips();
    if (loaded === 'login') return ensureSignedIn();
    if (loaded === 'busy') return stop(SLOW_DOWN);
    if (!loaded) return stop('The railway site did not answer. Try again.');
    const trips = loaded === 'trips' ? readTrips() : [];
    const results = {
      ...run.results, [core.tripKey(settings)]: trips.map((t) => ({ number: core.trainNumber(t.name), classes: t.classes })),
    };
    const [next, ...queue] = run.queue;
    if (!next) {
      await progress({ results, checkedAt: Date.now() });
      return chrome.runtime.sendMessage({ type: 'jobDone', job, ok: true });
    }
    const name = (s) => s.replace(/_/g, ' ');
    await progress({
      results, queue, settings: { ...settings, ...next },
      message: `Checking ${name(next.from)} to ${name(next.to)}, ${run.total - queue.length} of ${run.total}.`,
    });
    await sleep(1500 + Math.random() * 1500);
    return location.assign(core.searchUrl({ ...settings, ...next }));
  }

  // ---------- Status box ----------

  function makeStatusBox() {
    const host = document.createElement('div');
    host.style.cssText = 'all:initial;position:fixed;right:16px;bottom:16px;z-index:2147483647';
    const root = host.attachShadow({ mode: 'closed' });
    root.innerHTML = `
      <style>
        section { width: 280px; padding: 14px 16px; border-radius: 10px; background: #12263a; color: #eef4f9;
          font: 14px/1.4 system-ui, sans-serif; box-shadow: 0 6px 24px rgb(0 0 0 / .3); }
        section.held { background: #14603a; }
        header { display: flex; justify-content: space-between; align-items: center; font-weight: 600; }
        b { display: block; margin-top: 6px; font-size: 26px; font-variant-numeric: tabular-nums; }
        p { margin: 6px 0 0; overflow-wrap: anywhere; }
        button { font: inherit; font-weight: 400; color: inherit; background: none; cursor: pointer;
          border: 1px solid rgb(255 255 255 / .45); border-radius: 6px; padding: 2px 10px; }
        button:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
        [hidden] { display: none; }
      </style>
      <section><header><span></span><button type="button">Stop</button></header><b hidden></b><p role="status"></p></section>`;
    const [section, title, button, clock, body] = ['section', 'span', 'button', 'b', 'p'].map((s) => $(s, root));
    let state = {};
    button.onclick = () => (ACTIVE.has(state.status) ? stop() : host.remove());

    const tick = () => {
      const left = state.status === 'armed' ? state.openAt - Date.now() - (state.clockOffset || 0) : 0;
      clock.hidden = left <= 0;
      if (left > 0) {
        const s = Math.ceil(left / 1000);
        const pad = (n) => String(n).padStart(2, '0');
        clock.textContent = `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
      }
    };
    setInterval(tick, 250);
    document.documentElement.append(host);
    return {
      show(next) {
        state = next;
        section.className = next.status === 'held' ? 'held' : '';
        title.textContent = {
          armed: 'Ready',
          watching: earlyLogin ? 'Early Sign-In' : 'Looking for seats',
          held: 'Seats held',
          reading: job === 'ways' ? 'Looking for other ways' : 'Reading the seat plan',
        }[next.status] || 'Signed in';
        button.textContent = ACTIVE.has(next.status) ? 'Stop' : 'Close';
        const suffix = settings?.autoContinue
          ? 'Enter OTP (if prompted) and complete payment.'
          : 'Check them, then press CONTINUE PURCHASE.';
        body.textContent = next.status === 'held' ? `${next.message}. ${suffix}` : next.message;
        tick();
      },
    };
  }

  // ---------- Go ----------

  box.show(run);
  try {
    await ensureSignedIn();
    if (earlyLogin) {
      await progress({ status: 'held', message: 'Signed in. Go back to Rail Seat Helper to set up your booking.' });
      await chrome.runtime.sendMessage({ type: 'earlyLoginDone' });
      return;
    }
    if (job === 'plan') await readSeatPlan();
    else if (job === 'ways') await findWays();
    else if (run.status === 'armed') await waitForOpening();
    else await lookForSeats();
  } catch (error) {
    if (error instanceof Stopped) return;
    console.error('[Rail Seat Helper]', error);
    await stop(`Stopped by an error: ${error.message}`);
    await alertUser('Seat Helper stopped', 'Something went wrong. Carry on by hand.', 'short');
  }
})();
