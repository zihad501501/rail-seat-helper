import { create } from 'zustand';
import { createAgentEngine } from '@/engine/agent';
import { createExtensionEngine } from '@/engine/extension';
import { createPracticeEngine } from '@/engine/practice';
import { needsPerson } from '@/i18n/engine-text';
import { SeatCore } from '@/engine/vendor/core';
import type { Engine, EngineKind, EngineState, Run } from '@/engine/types';
import { useApp, type AttemptRecord, type Note, type NoteKind } from './app';

interface EngineStore {
  engine: Engine | null;
  /** Null while nothing answers. */
  state: EngineState | null;
  /** False until the first answer, so pages don't flash "not connected". */
  settled: boolean;
}
export const useEngine = create<EngineStore>(() => ({ engine: null, state: null, settled: false }));

type NoteDraft = Omit<Note, 'id' | 'at' | 'read'>;
const active = (run?: Run) => run?.status === 'armed' || run?.status === 'watching';

/** What changed between two states that the user should hear about. */
export function notesFor(before: EngineState | null, after: EngineState | null): NoteDraft[] {
  if (!before || !after) return [];
  const { run } = after;
  const old = before.run;
  const trip = { from: after.settings?.from, to: after.settings?.to };
  const make = (kind: NoteKind, extra: Partial<NoteDraft> = {}): NoteDraft => ({ kind, source: after.source, ...trip, ...extra });
  const notes: NoteDraft[] = [];
  const fresh = run.startedAt !== old.startedAt;

  if (run.status === 'armed' && (old.status !== 'armed' || fresh)) notes.push(make('armed'));
  if (run.status === 'watching' && old.status === 'armed' && !fresh) notes.push(make('opening'));
  if (run.status === 'held' && old.status !== 'held') notes.push(make('held', { seats: run.held }));
  if (run.status === 'stopped' && active(old)) notes.push(make('stopped', { message: run.message }));
  if (active(run) && run.message !== old.message) {
    const need = needsPerson(run.message);
    if (need && need !== needsPerson(old.message)) notes.push(make(need));
  }
  if (before.plan.status === 'reading' && after.plan.status === 'done') notes.push(make('planReady'));
  if (before.plan.status === 'reading' && after.plan.status === 'stopped' && after.plan.message) notes.push(make('planFailed', { message: after.plan.message }));
  return notes;
}

/** The history entry for a run, or null when there is nothing to record. */
export function recordFor(kind: EngineKind, state: EngineState): AttemptRecord | null {
  const { run, settings } = state;
  if (run.status === 'idle' || !run.startedAt || !settings) return null;
  return {
    id: `${kind}:${run.startedAt}`, at: run.startedAt, engine: kind, source: state.source,
    from: settings.from, to: settings.to, date: settings.date, status: run.status, message: run.message ?? '',
    held: run.held ?? [], log: run.log ?? [], outcome: 'unknown', reference: '',
  };
}

type NoteListener = (note: Note) => void;
let onNote: NoteListener = () => {};
/** Lets the page show each new note as a toast. */
export const setNoteListener = (listener: NoteListener) => { onNote = listener; };

function announce(draft: NoteDraft) {
  const note: Note = { ...draft, id: crypto.randomUUID(), at: Date.now(), read: false };
  useApp.getState().addNote(note);
  onNote(note);
}

let soonTimer: ReturnType<typeof setTimeout> | undefined;
let soonFor = 0;
function planReminder({ run, source, settings }: EngineState) {
  if (run.status !== 'armed' || !run.openAt) { clearTimeout(soonTimer); soonFor = 0; return; }
  if (soonFor === run.openAt) return;
  clearTimeout(soonTimer);
  soonFor = run.openAt;
  const wait = run.openAt - 10 * SeatCore.MINUTE - Date.now();
  if (wait > 0 && wait < 2 ** 31) soonTimer = setTimeout(() => announce({ kind: 'soon', source, from: settings?.from, to: settings?.to }), wait);
}

let last: EngineState | null = null;
let unsubscribe = () => {};

/** Switches to a booking tool. The connection outlives page and language changes. */
export function selectEngine(kind: EngineKind, force = false) {
  const current = useEngine.getState().engine;
  if (current?.kind === kind && !force) return;
  unsubscribe();
  current?.dispose();
  last = null;
  const engine = kind === 'extension' ? createExtensionEngine() : kind === 'agent' ? createAgentEngine() : createPracticeEngine();
  useEngine.setState({ engine, state: null, settled: false });
  unsubscribe = engine.subscribe((state) => {
    if (kind !== 'practice' && !!state !== !!last) {
      if (state) announce({ kind: 'connected', source: state.source });
      else if (last) announce({ kind: 'disconnected', source: last.source });
    }
    for (const note of notesFor(last, state)) announce(note);
    if (state) {
      const record = recordFor(kind, state);
      const known = record && useApp.getState().records.find((r) => r.id === record.id);
      if (record && (!known || known.status !== record.status || known.message !== record.message)) useApp.getState().saveRecord(record);
      planReminder(state);
    }
    last = state;
    useEngine.setState({ state, settled: true });
  });
}
