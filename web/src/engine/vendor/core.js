// Copied from bdrailway_bot/chrome_extension/src/core.js by scripts/sync-engine.mjs. Do not edit.
const root = {};
// Decisions only: no page access and no chrome.* calls, so it can be unit tested.
(function (root) {
  'use strict';

  const SITE = 'https://eticket.railway.gov.bd';
  const SEARCH_PATH = '/booking/train/search';
  const CLASSES = ['F_BERTH', 'AC_B', 'AC_S', 'SNIGDHA', 'F_SEAT', 'F_CHAIR', 'S_CHAIR', 'AC_CHAIR', 'SHOVAN', 'SHULOV'];
  const CLASS_INFO = {
    F_BERTH: 'first class bed, no AC', AC_B: 'AC bed', AC_S: 'AC cabin seat', SNIGDHA: 'AC chair',
    F_SEAT: 'first class cabin seat, no AC', F_CHAIR: 'first class chair, no AC', S_CHAIR: 'chair, no AC',
    AC_CHAIR: 'AC chair', SHOVAN: 'basic seat, no AC', SHULOV: 'cheapest seat, no AC',
  };
  const MAX_SEATS = 4;
  const ADVANCE_DAYS = 10;
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const BD_OFFSET_MS = 6 * 3600 * 1000; // Bangladesh is UTC+6 all year.

  const SECOND = 1000;
  const MINUTE = 60 * SECOND;
  const RUSH_MS = 10 * MINUTE;

  function splitDate(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!m) return null;
    const [y, mo, d] = m.slice(1).map(Number);
    const check = new Date(Date.UTC(y, mo - 1, d));
    return check.getUTCMonth() === mo - 1 && check.getUTCDate() === d ? { y, mo, d } : null;
  }

  function toSiteDate(iso) {
    const p = splitDate(iso);
    return p && `${String(p.d).padStart(2, '0')}-${MONTHS[p.mo - 1]}-${p.y}`;
  }

  function fromSiteDate(text) {
    const m = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(text || '');
    const month = m ? MONTHS.findIndex((n) => n.toLowerCase() === m[2].toLowerCase()) : -1;
    return month < 0 ? '' : `${m[3]}-${String(month + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }

  function searchUrl(s) {
    const q = [['fromcity', s.from], ['tocity', s.to], ['doj', toSiteDate(s.date)], ['class', s.classes[0]]];
    return `${SITE}${SEARCH_PATH}?${q.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;
  }

  function settingsFromUrl(url) {
    let u;
    try { u = new URL(url); } catch { return null; }
    if (u.origin !== SITE || u.pathname !== SEARCH_PATH) return null;
    const cls = u.searchParams.get('class');
    return {
      from: u.searchParams.get('fromcity') || '',
      to: u.searchParams.get('tocity') || '',
      date: fromSiteDate(u.searchParams.get('doj')),
      classes: CLASSES.includes(cls) ? [cls] : [],
    };
  }

  const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

  function isSearchFor(url, s) {
    const found = settingsFromUrl(url);
    return !!found && same(found.from, s.from) && same(found.to, s.to) && found.date === s.date;
  }

  const tripKey = (s) => [s.from, s.to, s.date].join('>').toLowerCase();

  function openingTime(iso, time) {
    const p = splitDate(iso);
    const t = /^(\d{2}):(\d{2})$/.exec(time || '');
    if (!p || !t) return NaN;
    return Date.UTC(p.y, p.mo - 1, p.d - ADVANCE_DAYS, Number(t[1]), Number(t[2])) - BD_OFFSET_MS;
  }

  function trainNumber(name) {
    const m = /\((\d+)\)\s*$/.exec(String(name).trim());
    return m ? m[1] : '';
  }

  // Trains x classes worth trying, best first.
  function candidates(trips, s) {
    const need = s.allowFewer ? 1 : s.seats;
    const list = [];
    trips.forEach((trip, tripIndex) => {
      const train = trainNumber(trip.name);
      const trainRank = s.trains.length ? s.trains.indexOf(train) : 0;
      if (trainRank < 0) return;
      for (const { cls, available } of trip.classes) {
        const classRank = s.classes.indexOf(cls);
        if (classRank < 0 || !(available >= need)) continue;
        list.push({ tripIndex, train, name: trip.name, cls, available, trainRank, classRank });
      }
    });
    return list.sort((a, b) => a.trainRank - b.trainRank || a.classRank - b.classRank || a.tripIndex - b.tripIndex);
  }

  function parseCoach(text) {
    const m = /^\s*(.+?)\s*-\s*(\d+)\s*Seat/i.exec(text || '');
    return m ? { name: m[1], seats: Number(m[2]) } : null;
  }

  function parseSeats(text) {
    const found = String(text || '').toUpperCase().matchAll(/([A-Z]+)[\s-]*(\d+)/g);
    return [...new Set([...found].map((m) => `${m[1]}-${m[2]}`))];
  }

  // Dates to look for a seat plan on: the journey date if it is on sale, then the latest dates on sale,
  // which are the least likely to be sold out.
  function planDates(iso, now) {
    const bd = new Date(now + BD_OFFSET_MS);
    const last = bd.getUTCHours() >= 8 ? ADVANCE_DAYS : ADVANCE_DAYS - 1;
    const day = (n) => new Date(bd.getTime() + n * 1440 * MINUTE).toISOString().slice(0, 10);
    const onSale = Array.from({ length: last + 1 }, (_, i) => day(last - i));
    return [...onSale.filter((d) => d === iso), ...onSale.filter((d) => d !== iso)].slice(0, 6);
  }

  // Coaches holding asked-for seats come first. Then the open coach if it has room, as it needs no loading.
  function coachOrder(coaches, openName, need, wanted = []) {
    const asked = (c) => {
      const at = wanted.findIndex((seat) => seat.startsWith(`${c.name}-`));
      return at < 0 ? wanted.length : at;
    };
    const room = (c) => (c.name === openName && c.seats >= need ? 1e6 : c.seats);
    return coaches.filter((c) => c.seats > 0).sort((a, b) => asked(a) - asked(b) || room(b) - room(a));
  }

  const markWindows = (seats) => {
    const ends = {};
    for (const s of seats.filter((x) => x.title)) {
      const e = (ends[s.row] ||= [s.col, s.col]);
      e[0] = Math.min(e[0], s.col);
      e[1] = Math.max(e[1], s.col);
    }
    return seats.map((s) => ({ ...s, window: !!s.title && ends[s.row].includes(s.col) }));
  };

  // The tightest group of `count` free seats, close to any in `held`.
  // Asked-for seats win, then closeness, then a window if preferred. A row apart counts as further than a seat apart.
  function pickSeats(seats, count, { held = [], wanted = [], window = false } = {}) {
    const free = markWindows(seats).filter((s) => s.free);
    const asked = wanted.flatMap((title) => free.filter((s) => s.title === title)).slice(0, Math.min(count, MAX_SEATS));
    const n = Math.min(count, MAX_SEATS, free.length);
    const distance = (a, b) => Math.abs(a.row - b.row) * 1.5 + Math.abs(a.col - b.col);
    let best = [];
    let bestCost = Infinity;
    for (const start of asked.length ? asked.slice(0, 1) : free) {
      const group = free
        .map((s) => ({ s, d: asked.includes(s) ? -1 : Math.min(...(asked.length ? asked : [start]).map((a) => distance(a, s))) }))
        .sort((a, b) => a.d - b.d)
        .slice(0, n)
        .map((x) => x.s);
      let cost = 0;
      for (const a of group) for (const b of [...group, ...held, ...held]) cost += distance(a, b);
      if (window && !group.some((s) => s.window)) cost += 2;
      if (cost < bestCost) { best = group; bestCost = cost; }
    }
    return best;
  }

  // News reports give 8 AM for western trains and 2 PM for eastern ones, so both count as well as the chosen time.
  function openings(iso, time) {
    return [...new Set(['08:00', '14:00', time].map((t) => openingTime(iso, t)))].filter(Number.isFinite).sort((a, b) => a - b);
  }

  // ---------- Learning when tickets really open ----------

  const DAY = 1440 * MINUTE;
  const PRECISE_MS = 5 * MINUTE;
  const bdDate = (ms) => new Date(ms + BD_OFFSET_MS).toISOString().slice(0, 10);
  const newestDate = (now) => bdDate(now + ADVANCE_DAYS * DAY);
  const minuteOfDay = (ms) => ((ms + BD_OFFSET_MS) % DAY) / MINUTE;

  // For each train and journey date, keeps the last look that found it not on sale and the first that found seats.
  // `listed` is {train: seats}. A train listed with no seats may be sold out or not open yet, so it proves nothing.
  function noteSighting(opens, { date, expected, listed, now, closedAt }) {
    if (date !== newestDate(now)) return opens;
    const next = { ...opens };
    for (const train of new Set([...expected, ...Object.keys(listed)])) {
      const seen = next[train]?.[date] || {};
      if (seen.open) continue;
      if (listed[train] > 0) seen.open = now;
      else if (!(train in listed)) seen.closed = Math.max(seen.closed || 0, closedAt);
      else continue;
      const days = Object.entries({ ...next[train], [date]: { ...seen } }).sort(([a], [b]) => a.localeCompare(b));
      next[train] = Object.fromEntries(days.slice(-5));
    }
    return next;
  }

  // The newest day that pins the time down, or else the closest estimate. `days` is one train's entry from above.
  function learnedOpening(days) {
    const found = Object.values(days || {})
      .filter((d) => d.closed && d.open > d.closed)
      .map((d) => ({ from: d.closed, to: d.open, precise: d.open - d.closed <= PRECISE_MS }))
      .sort((a, b) => b.precise - a.precise || (a.precise ? b.to - a.to : (a.to - a.from) - (b.to - b.from)));
    if (!found.length) return null;
    const [best] = found;
    // Sales start on a round time if there is one in the gap. If not, start early rather than late.
    const round = [60, 30, 15].map((step) => Math.ceil(minuteOfDay(best.from) / step) * step)
      .find((m) => m <= minuteOfDay(best.to));
    const minute = Math.floor(round ?? minuteOfDay(best.from)) % 1440;
    const pad = (n) => String(n).padStart(2, '0');
    return { ...best, date: bdDate(best.to), time: `${pad(Math.floor(minute / 60))}:${pad(minute % 60)}` };
  }

  // When to look at the newest date again: each minute around 8 AM, 2 PM and any rough time already
  // learned (`wide`), every half hour otherwise, and not until tomorrow once it is on sale (`done`).
  function nextLook({ now, done = false, wide = null }) {
    const midnight = now - minuteOfDay(now) * MINUTE;
    if (done) return midnight + DAY + 5 * MINUTE;
    const spans = [[478, 490], [838, 850]];
    if (wide) spans.push([Math.floor(minuteOfDay(wide.from)) - 1, Math.ceil(minuteOfDay(wide.to))]);
    const minute = minuteOfDay(now);
    if (spans.some(([start, end]) => minute >= start && minute < end)) return now + MINUTE;
    return Math.min(now + 30 * MINUTE, ...spans.filter(([start]) => start > minute).map(([start]) => midnight + start * MINUTE));
  }

  // Wait between refreshes: short just after an opening, long otherwise, longer still when no trains
  // are listed (`empty`) or the site struggles (`errors`). It never sleeps through the next opening.
  function nextDelay({ now, openings: times, errors, empty = false, random = Math.random }) {
    const rush = times.some((t) => now >= t && now - t < RUSH_MS);
    const base = rush ? 4 * SECOND : empty ? 60 * SECOND : 30 * SECOND;
    const backedOff = Math.min(base * 2 ** Math.min(errors, 10), 2 * MINUTE);
    const delay = Math.round(backedOff * (0.8 + random() * 0.4));
    const next = times.find((t) => t > now);
    return next && next - now < delay ? Math.max(next - now, SECOND) : delay;
  }

  function validate(s, now) {
    const problems = [];
    if (!s.from?.trim() || !s.to?.trim()) problems.push('Enter both stations.');
    else if (same(s.from, s.to)) problems.push('The two stations must be different.');
    const p = splitDate(s.date);
    if (!p) problems.push('Choose a valid journey date.');
    else if (Date.UTC(p.y, p.mo - 1, p.d + 1) - BD_OFFSET_MS <= now) problems.push('That journey date has passed.');
    if (p && Number.isNaN(openingTime(s.date, s.openTime))) problems.push('Enter the time tickets open.');
    if (!s.classes?.length) problems.push('Choose at least one class.');
    if (!(s.seats >= 1 && s.seats <= MAX_SEATS)) problems.push(`Choose 1 to ${MAX_SEATS} seats.`);
    return problems;
  }

  root.SeatCore = {
    SITE, CLASSES, CLASS_INFO, MAX_SEATS, ADVANCE_DAYS, MINUTE,
    toSiteDate, searchUrl, settingsFromUrl, isSearchFor, tripKey, openingTime, trainNumber,
    candidates, parseCoach, parseSeats, planDates, coachOrder, pickSeats, openings, nextDelay,
    bdDate, newestDate, noteSighting, learnedOpening, nextLook, validate,
  };
})(root);
export const SeatCore = root.SeatCore;
