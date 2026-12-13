// Stands in for the browser's extension features, so the extension's own code runs unchanged in the app.
// Used by the app's two local pages: the one you see (popup.html) and the one behind it (background.html).
(function () {
  'use strict';
  const native = window.RailNative;

  async function call(method, ...args) {
    const { value, error } = JSON.parse(native.call(method, JSON.stringify(args)));
    if (error) throw new Error(error);
    return value;
  }
  const makeEvent = () => {
    const listeners = [];
    return { listeners, addListener: (listener) => listeners.push(listener), fire: (...args) => listeners.map((l) => l(...args)) };
  };

  const onMessage = makeEvent();
  const onChanged = makeEvent();
  const onAlarm = makeEvent();
  const onRemoved = makeEvent();
  const onStartup = makeEvent();
  const onClicked = makeEvent();
  const waiting = new Map();
  let nextId = 1;

  // A message from the app page or a railway page, answered once by whichever listener takes it.
  function answer({ key, msg, sender }) {
    const reply = (result) => call('reply', key, result ?? {});
    if (!onMessage.fire(msg, sender, reply).includes(true)) reply({});
  }

  window.RailEvents = {
    reply: ({ id, result }) => { waiting.get(id)?.(result); waiting.delete(id); },
    message: answer,
    changed: (changes) => onChanged.fire(changes),
    alarm: (name) => onAlarm.fire({ name }),
    removed: (tabId) => onRemoved.fire(tabId),
    startup: () => onStartup.fire(),
    clicked: (id) => onClicked.fire(id),
  };

  const nothing = async () => {};
  window.importScripts = () => {}; // background.html loads them itself.
  window.chrome = {
    runtime: {
      getURL: (path) => new URL(`/${path}`, location.origin).href,
      sendMessage: (msg) => new Promise((resolve) => {
        waiting.set(nextId, resolve);
        call('send', nextId++, msg);
      }),
      onMessage, onStartup, onInstalled: makeEvent(), // onStartup covers the first start too.
    },
    storage: {
      local: {
        get: (keys) => call('get', keys == null ? null : [].concat(keys)),
        set: (items) => call('set', items),
        remove: (keys) => call('remove', [].concat(keys)),
      },
      onChanged,
    },
    alarms: { create: (name, { when }) => call('alarm', name, when), clear: (name) => call('alarm', name, 0), onAlarm },
    power: { requestKeepAwake: (level) => call('awake', level), releaseKeepAwake: () => call('awake', '') },
    tabs: {
      create: ({ active }) => call('tabCreate', active !== false),
      update: (id, { url, active }) => call('tabUpdate', id, url || '', !!active),
      get: (id) => call('tabGet', id),
      remove: (id) => call('tabRemove', id),
      sendMessage: (id, msg) => call('tabSend', id, msg),
      query: async () => [],
      reload: nothing,
      onRemoved,
    },
    windows: { getAll: async () => [{ id: 1 }], update: nothing },
    notifications: {
      create: (id, { title, message }) => call('notify', id, title, message),
      clear: (id) => call('unnotify', id),
      onClicked, onButtonClicked: makeEvent(),
    },
    offscreen: {
      hasDocument: async () => false,
      createDocument: ({ url }) => call('beep', url.endsWith('long')),
      closeDocument: nothing,
    },
    action: { setBadgeText: nothing, setBadgeBackgroundColor: nothing },
  };

  // The saved sign-in is locked with a key that stays inside the phone's own key store.
  window.SeatVault = {
    saveCredentials: (_, { phone, password }) => call('vaultSave', phone || '', password || ''),
    loadCredentials: () => call('vaultLoad'),
    credentialStatus: () => call('vaultStatus'),
    clearCredentials: () => call('vaultClear'),
  };
})();
