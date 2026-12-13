// Runs content.js inside a railway page. Android replaces TOKEN and CODE before adding this to the page.
// Messages travel through a private channel that only the main page of the railway site is given, so adverts
// and other frames inside the page can't reach it.
(() => {
  'use strict';
  const mark = Symbol.for('rail-seat-helper');
  if (window[mark]) return false;
  Object.defineProperty(window, mark, { value: true });

  const waiting = new Map();
  const changed = [];
  const messages = [];
  let port;
  let nextId = 1;
  const ask = (kind, value) => new Promise((resolve) => {
    waiting.set(nextId, resolve);
    port.postMessage(JSON.stringify({ id: nextId++, kind, value: value ?? null }));
  });
  const chrome = {
    runtime: { sendMessage: (msg) => ask('send', msg), onMessage: { addListener: (f) => messages.push(f) } },
    storage: {
      local: { get: (keys) => ask('get', [].concat(keys)), set: (items) => ask('set', items) },
      onChanged: { addListener: (f) => changed.push(f) },
    },
  };

  function run(chrome, globalThis) {
    /*CODE*/
  }

  window.addEventListener('message', function take(event) {
    if (event.data !== '/*TOKEN*/' || !event.ports[0]) return;
    event.stopImmediatePropagation();
    window.removeEventListener('message', take, true);
    [port] = event.ports;
    port.onmessage = ({ data }) => {
      const { id, result, change, message } = JSON.parse(data);
      if (id) { waiting.get(id)?.(result); waiting.delete(id); }
      if (change) changed.forEach((f) => f(change));
      if (message) messages.forEach((f) => f(message));
    };
    run(chrome, Object.create(window));
  }, true);
  return true;
})()
