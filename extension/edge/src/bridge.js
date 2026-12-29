// Runs only in a website the person connected. Passes its requests to the extension and the extension's news back.
// `CHANNEL` must match web/src/engine/extension.ts.
(() => {
  if (globalThis.railSeatBridge) return;
  globalThis.railSeatBridge = true;
  const CHANNEL = 'rail-seat-helper/1';
  const NEWS = ['run', 'settings', 'seatMaps', 'plan', 'ways', 'vaultCreds'];
  const post = (message) => window.postMessage({ channel: CHANNEL, dir: 'ext', ...message }, location.origin);
  const alive = () => Boolean(chrome.runtime?.id);

  async function ask(cmd, data) {
    const reply = await chrome.runtime.sendMessage({ type: 'web', cmd, data });
    if (reply?.refused === 'not-connected') close();
    if (!reply || reply.refused || !('data' in reply)) throw new Error(reply?.refused || reply?.problems?.[0] || 'no-answer');
    return reply.data;
  }

  async function onMessage(event) {
    const msg = event.data;
    if (event.source !== window || event.origin !== location.origin || msg?.channel !== CHANNEL || msg.dir !== 'page' || typeof msg.id !== 'string' || typeof msg.cmd !== 'string') return;
    try {
      post({ id: msg.id, ok: true, data: await ask(msg.cmd, msg.data) });
    } catch (error) {
      post({ id: msg.id, ok: false, data: error.message });
      if (!alive()) close();
    }
  }

  let soon;
  function onChanged(changes) {
    if (changes.webOrigins && !(changes.webOrigins.newValue || []).includes(location.origin)) { close(); return; }
    if (!NEWS.some((key) => key in changes)) return;
    clearTimeout(soon);
    soon = setTimeout(() => ask('state').then((state) => post({ event: 'state', state })).catch(() => {}), 40);
  }

  // The extension was updated, switched off or disconnected. A new copy of this script takes over if it comes back.
  function close() {
    if (!globalThis.railSeatBridge) return;
    globalThis.railSeatBridge = false;
    clearInterval(watch);
    clearTimeout(soon);
    window.removeEventListener('message', onMessage);
    try { chrome.storage.onChanged.removeListener(onChanged); } catch { /* Already cut off. */ }
    post({ event: 'gone' });
  }

  const watch = setInterval(() => { if (!alive()) close(); }, 3000);
  window.addEventListener('message', onMessage);
  chrome.storage.onChanged.addListener(onChanged);
  post({ event: 'ready' });
})();
