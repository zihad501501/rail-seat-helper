// Lets one website the person has connected plan trips and watch the booking. Chrome, Brave and Edge only:
// the two apps don't load this file. It never hands over the saved sign-in, and it answers nobody by default.
((root) => {
  const ACTIVE = new Set(['armed', 'watching']);
  const SHARED = ['run', 'settings', 'seatMaps', 'plan', 'ways', 'vaultCreds'];
  const PENDING_MS = 2 * 60 * 1000;
  const SCRIPT = 'web-link';

  // Host patterns take no port here, so the exact origin is checked again on every message.
  const pattern = (origin) => { const { protocol, hostname } = new URL(origin); return `${protocol}//${hostname}/*`; };
  const allowed = (origin) => {
    try {
      const url = new URL(origin);
      return url.origin === origin && (url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)));
    } catch { return false; }
  };

  // Everything from a page is rebuilt from known parts, so nothing unexpected reaches storage or the railway site.
  function cleanSettings(raw, { core, stations }) {
    const s = raw && typeof raw === 'object' ? raw : {};
    const text = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f<>]/g, ' ').trim().slice(0, max) : '');
    const list = (v, ok, max) => [...new Set((Array.isArray(v) ? v : []).filter((x) => typeof x === 'string' && ok(x)))].slice(0, max);
    const seats = Number.isInteger(s.seats) && s.seats >= 1 && s.seats <= core.MAX_SEATS ? s.seats : 1;
    return {
      from: stations.includes(s.from) ? s.from : '',
      to: stations.includes(s.to) ? s.to : '',
      date: /^\d{4}-\d{2}-\d{2}$/.test(s.date) ? s.date : '',
      openTime: /^([01]\d|2[0-3]):[0-5]\d$/.test(s.openTime) ? s.openTime : '',
      timeSet: true,
      seats,
      allowFewer: s.allowFewer === true,
      window: s.window === true,
      autoContinue: s.autoContinue !== false,
      notifyOnPayment: s.notifyOnPayment !== false,
      passengers: (Array.isArray(s.passengers) ? s.passengers : []).map((p) => text(p, 60)).filter(Boolean).slice(0, seats - 1),
      classes: list(s.classes, (c) => core.CLASSES.includes(c), core.CLASSES.length),
      trains: list(s.trains, (t) => /^\d{1,5}$/.test(t), 20),
      wanted: list(s.wanted, (w) => /^[A-Z0-9]{1,8}-\d{1,3}$/.test(w), 60),
    };
  }

  /** What a connected website may see. Tab ids, learned times and the sign-in itself stay behind. */
  function publicState(stored, login, version) {
    const { run = { status: 'idle' }, settings = null, seatMaps = {}, plan = { status: 'idle' }, ways = { status: 'idle' } } = stored;
    const pick = (from, keys) => Object.fromEntries(keys.filter((k) => from[k] !== undefined).map((k) => [k, from[k]]));
    const nameless = (s) => (s ? { ...s, passengers: [] } : s);
    const job = (j) => ({ ...pick(j, ['status', 'message']), ...(j.settings ? { settings: nameless(j.settings) } : {}) });
    return {
      version,
      run: pick(run, ['status', 'trip', 'message', 'startedAt', 'openAt', 'clockOffset', 'held', 'errors', 'log']),
      settings: nameless(settings),
      seatMaps,
      plan: job(plan),
      ways: { ...job(ways), ...pick(ways, ['results', 'checkedAt']), ...(ways.trip ? { trip: nameless(ways.trip) } : {}) },
      login: { saved: Boolean(login.saved), maskedPhone: login.maskedPhone || '' },
    };
  }

  // `ext` holds what the background script can do.
  function create({ core, railway, data, ext }) {
    const stations = railway.stations(data);
    const store = chrome.storage.local;
    const origins = async () => (await store.get('webOrigins')).webOrigins || [];
    const state = async () => publicState(await store.get(SHARED), await ext.loginStatus(), chrome.runtime.getManifest().version);

    async function ready(raw, more = () => []) {
      const settings = cleanSettings(raw, { core, stations });
      const run = await ext.getRun();
      const problems = ACTIVE.has(run.status) ? ['A booking is already running. Stop it first.'] : [...core.validate(settings, Date.now()), ...more(settings)];
      return { settings, problems };
    }
    const needTrain = (s) => (s.trains.length ? [] : ['Choose a train first.']);

    const commands = {
      state,
      async start({ settings: raw }) {
        const { settings, problems } = await ready(raw);
        return problems.length ? { problems } : ext.start({ settings });
      },
      async plan({ settings: raw }) {
        const { settings, problems } = await ready(raw, needTrain);
        if (problems.length) return { problems };
        const [number] = settings.trains;
        const runsOn = (iso) => railway.trainsBetween(data, settings.from, settings.to, iso).find((t) => t.number === number)?.runs ?? true;
        await ext.plan({ settings: { ...settings, trains: [number], classes: [settings.classes[0]] }, dates: core.planDates(settings.date, Date.now()).filter(runsOn) });
        return {};
      },
      async ways({ settings: raw }) {
        const { settings, problems } = await ready(raw);
        if (problems.length) return { problems };
        await ext.ways({ settings });
        return {};
      },
      cancelPlan: () => ext.endJob({ job: 'plan' }).then(() => ({})),
      cancelWays: () => ext.endJob({ job: 'ways' }).then(() => ({})),
      stop: () => ext.stop({}).then(() => ({})),
      done: () => ext.clearRun().then(() => ({})),
      showTab: () => ext.showTab().then(() => ({})),
      testAlert: () => ext.testAlert().then(() => ({})),
    };

    /** Answers the bridge in a connected page. Anyone else gets a refusal. */
    async function handle({ cmd, data: body }, sender) {
      if (sender.id !== chrome.runtime.id || sender.frameId !== 0 || !sender.tab || !(await origins()).includes(sender.origin)) return { refused: 'not-connected' };
      if (!Object.hasOwn(commands, cmd)) return { refused: 'unknown-command' };
      return { data: await commands[cmd](body && typeof body === 'object' ? body : {}) };
    }

    // ---------- Connecting ----------
    async function register() {
      const matches = [...new Set((await origins()).map(pattern))];
      await chrome.scripting.unregisterContentScripts({ ids: [SCRIPT] }).catch(() => {});
      if (matches.length) await chrome.scripting.registerContentScripts([{ id: SCRIPT, matches, js: ['src/bridge.js'], runAt: 'document_start', allFrames: false }]);
      return matches;
    }
    async function inject(tab) {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['src/bridge.js'] }).catch(() => {});
    }

    /** The popup says which site the person is connecting, just before the browser asks them to allow it. */
    async function connect({ origin, tabId }, sender) {
      if (sender.tab && !sender.url?.startsWith(chrome.runtime.getURL(''))) return { problems: ['Connect from the extension itself.'] };
      if (!allowed(origin)) return { problems: ['Only secure websites can be connected.'] };
      await store.set({ webPending: { origin, tabId, at: Date.now() } });
      return finish();
    }
    // Runs from the popup and when the browser reports the permission, because its question closes the popup.
    async function finish() {
      const { webPending: p } = await store.get('webPending');
      if (!p || Date.now() - p.at > PENDING_MS) return { ok: false };
      if (!(await chrome.permissions.contains({ origins: [pattern(p.origin)] }))) return { ok: false };
      await store.remove('webPending');
      await store.set({ webOrigins: [...new Set([...await origins(), p.origin])] });
      await register();
      await inject({ id: p.tabId });
      return { ok: true };
    }
    async function disconnect({ origin }, sender) {
      if (sender.tab && !sender.url?.startsWith(chrome.runtime.getURL(''))) return {};
      const left = (await origins()).filter((o) => o !== origin);
      await store.set({ webOrigins: left });
      await register();
      if (!left.some((o) => pattern(o) === pattern(origin))) await chrome.permissions.remove({ origins: [pattern(origin)] }).catch(() => {});
      return { ok: true };
    }
    // Permission can also be taken back on the browser's own page.
    async function permissionsLost() {
      const kept = [];
      for (const o of await origins()) if (await chrome.permissions.contains({ origins: [pattern(o)] })) kept.push(o);
      await store.set({ webOrigins: kept });
      await register();
    }
    // An update clears registered scripts and cuts off pages that are already open.
    async function restore() {
      const matches = await register();
      if (matches.length) for (const tab of await chrome.tabs.query({ url: matches })) await inject(tab);
    }
    chrome.permissions.onAdded.addListener(finish);
    chrome.permissions.onRemoved.addListener(permissionsLost);
    chrome.runtime.onInstalled.addListener(restore);
    chrome.runtime.onStartup.addListener(register);

    return { handlers: { web: handle, webConnect: connect, webDisconnect: disconnect } };
  }

  root.WebLink = { create, cleanSettings, publicState, allowed, pattern };
  if (typeof module !== 'undefined') module.exports = root.WebLink;
})(globalThis);
