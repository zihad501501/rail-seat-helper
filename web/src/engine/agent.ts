import { type Engine, type EngineState, type StartResult } from './types';

export const AGENT_URL = process.env.NEXT_PUBLIC_AGENT_URL || 'http://127.0.0.1:8765';
const TOKEN_KEY = 'rsh-agent-token'; // Kept for this tab only. The agent forgets it when it closes.
const POLL_MS = 1_000;

export type PairError = 'unreachable' | 'wrong-code' | 'locked' | 'origin';

const headers = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${sessionStorage.getItem(TOKEN_KEY) ?? ''}` });

export const isAgentPaired = () => typeof window !== 'undefined' && !!sessionStorage.getItem(TOKEN_KEY);
export const forgetAgent = () => sessionStorage.removeItem(TOKEN_KEY);

/** Swaps the one-time code shown in the agent's window for a token. */
export async function pairAgent(code: string): Promise<PairError | null> {
  let reply: Response;
  try {
    reply = await fetch(`${AGENT_URL}/pair`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: code.replace(/\D/g, '') }),
    });
  } catch { return 'unreachable'; }
  if (reply.status === 403) return 'origin';
  if (reply.status === 429) return 'locked';
  if (!reply.ok) return 'wrong-code';
  sessionStorage.setItem(TOKEN_KEY, (await reply.json()).token);
  return null;
}

/** Drives the Python agent running on this computer. Only 127.0.0.1 is ever contacted. */
export function createAgentEngine(): Engine {
  const listeners = new Set<(s: EngineState | null) => void>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;
  let failures = 0;

  async function call<T>(path: string, body?: unknown): Promise<T> {
    const reply = await fetch(`${AGENT_URL}${path}`, body === undefined
      ? { headers: headers(), cache: 'no-store' }
      : { method: 'POST', headers: headers(), body: JSON.stringify(body) });
    if (reply.status === 401) forgetAgent();
    if (!reply.ok) throw new Error((await reply.json().catch(() => null))?.detail ?? `agent-${reply.status}`);
    return reply.json();
  }

  async function poll() {
    clearTimeout(timer);
    if (disposed || !isAgentPaired()) { listeners.forEach((l) => l(null)); return; }
    try {
      const state = await call<EngineState>('/state');
      failures = 0;
      listeners.forEach((l) => l(state));
    } catch {
      failures += 1;
      if (failures >= 3 || !isAgentPaired()) listeners.forEach((l) => l(null));
    }
    if (!disposed) timer = setTimeout(poll, Math.min(POLL_MS * 2 ** Math.min(failures, 4), 15_000));
  }

  const send = async (path: string, body: unknown = {}): Promise<StartResult> => {
    const reply = await call<{ problems?: string[] }>(path, body);
    await poll();
    return reply.problems?.length ? { ok: false, problems: reply.problems } : { ok: true };
  };

  return {
    kind: 'agent',
    subscribe(listener) {
      listeners.add(listener);
      void poll();
      return () => { listeners.delete(listener); };
    },
    start: (settings) => send('/start', settings),
    stop: async () => { await send('/stop'); },
    done: async () => { await send('/done'); },
    readPlan: (settings) => send('/plan', settings),
    cancelPlan: async () => { await send('/plan/cancel'); },
    dispose() { disposed = true; clearTimeout(timer); listeners.clear(); },
  };
}
