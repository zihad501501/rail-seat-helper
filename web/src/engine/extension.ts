import { type Engine, type EngineState, type StartResult } from './types';

/** Must match `CHANNEL` in bdrailway_bot/chrome_extension/src/bridge.js. */
export const CHANNEL = 'rail-seat-helper/1';
const REPLY_MS = 8_000;
/** The bridge answers at once when it is there, so a missing extension is known quickly. */
const HELLO_MS = 1_500;

interface FromExtension {
  channel: string;
  dir: 'ext';
  id?: string;
  event?: 'ready' | 'state' | 'gone';
  ok?: boolean;
  data?: unknown;
  state?: EngineState;
}

/** Talks to the bridge script that the extension adds to this page once the user has connected it. */
export function createExtensionEngine(): Engine {
  const listeners = new Set<(s: EngineState | null) => void>();
  const waiting = new Map<string, (m: FromExtension) => void>();
  const emit = (state: EngineState | null) => listeners.forEach((l) => l(state));

  function onMessage(event: MessageEvent<FromExtension>) {
    const msg = event.data;
    if (event.source !== window || event.origin !== location.origin || msg?.channel !== CHANNEL || msg.dir !== 'ext') return;
    if (msg.id) waiting.get(msg.id)?.(msg);
    if (msg.event === 'ready') void refresh();
    if (msg.event === 'state' && msg.state) emit({ ...msg.state, source: 'live' });
    if (msg.event === 'gone') emit(null);
  }
  window.addEventListener('message', onMessage);

  function ask<T>(cmd: string, data?: unknown, patience = REPLY_MS): Promise<T> {
    const id = crypto.randomUUID();
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => { waiting.delete(id); reject(new Error('no-reply')); }, patience);
      waiting.set(id, (msg) => {
        clearTimeout(timer);
        waiting.delete(id);
        if (msg.ok) resolve(msg.data as T);
        else reject(new Error(String(msg.data ?? 'refused')));
      });
      window.postMessage({ channel: CHANNEL, dir: 'page', id, cmd, data }, location.origin);
    });
  }

  async function refresh() {
    try {
      const state = await ask<EngineState>('state', undefined, HELLO_MS);
      emit({ ...state, source: 'live' });
    } catch { emit(null); }
  }

  const start = async (cmd: string, settings: unknown): Promise<StartResult> => {
    const reply = await ask<{ problems?: string[] }>(cmd, { settings });
    return reply?.problems?.length ? { ok: false, problems: reply.problems } : { ok: true };
  };

  return {
    kind: 'extension',
    subscribe(listener) {
      listeners.add(listener);
      void refresh();
      return () => { listeners.delete(listener); };
    },
    start: (settings) => start('start', settings),
    stop: () => ask('stop'),
    done: () => ask('done'),
    readPlan: (settings) => start('plan', settings),
    cancelPlan: () => ask('cancelPlan'),
    findWays: (settings) => start('ways', settings),
    cancelWays: () => ask('cancelWays'),
    showRailwayTab: () => ask('showTab'),
    testAlert: () => ask('testAlert'),
    dispose() { window.removeEventListener('message', onMessage); listeners.clear(); waiting.clear(); },
  };
}
