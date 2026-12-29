import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { BookingSettings, EngineKind, RunStatus, Source } from '@/engine/types';

/** A booking attempt, as far as this browser saw it. Only the user can say that they paid. */
export interface AttemptRecord {
  id: string;
  at: number;
  engine: EngineKind;
  source: Source;
  from: string;
  to: string;
  date: string;
  status: Exclude<RunStatus, 'idle'>;
  message: string;
  held: string[];
  log: [number, string][];
  outcome: 'unknown' | 'paid' | 'not-paid';
  reference: string;
}

export type NoteKind = 'armed' | 'soon' | 'opening' | 'held' | 'stopped' | 'connected' | 'disconnected' | 'signin' | 'check' | 'slow' | 'planReady' | 'planFailed';
export interface Note {
  id: string;
  at: number;
  kind: NoteKind;
  source: Source;
  read: boolean;
  /** Raw values. The words are chosen when it is shown, so they follow the language. */
  from?: string;
  to?: string;
  seats?: string[];
  message?: string;
}

export interface Prefs {
  engine: EngineKind;
  sound: boolean;
  browserNotifications: boolean;
  sidebarNarrow: boolean;
}

export const EMPTY_TRIP: BookingSettings = {
  from: '', to: '', date: '', openTime: '08:00', seats: 1, allowFewer: false, window: false, autoContinue: true, notifyOnPayment: true,
  passengers: [], classes: [], trains: [], wanted: [],
};
const DEFAULT_PREFS: Prefs = { engine: 'extension', sound: true, browserNotifications: false, sidebarNarrow: false };

/** Seat names belong to one train and class, so changing either makes the chosen ones meaningless. */
const planKey = (s: BookingSettings) => `${s.trains[0] ?? ''}|${s.classes[0] ?? ''}`;

export function changeTrip(trip: BookingSettings, patch: Partial<BookingSettings>): BookingSettings {
  const next = { ...trip, ...patch };
  if (next.from !== trip.from || next.to !== trip.to) Object.assign(next, { trains: patch.trains ?? [], wanted: patch.wanted ?? [] });
  else if (planKey(next) !== planKey(trip) && planKey(trip) !== '|') next.wanted = patch.wanted ?? [];
  if (next.passengers.length > Math.max(0, next.seats - 1)) next.passengers = next.passengers.slice(0, Math.max(0, next.seats - 1));
  return next;
}

interface AppStore {
  trip: BookingSettings;
  /** Ids of the saved passengers travelling. Names are looked up when a booking starts, so none are kept here unencrypted. */
  companions: string[];
  prefs: Prefs;
  records: AttemptRecord[];
  notes: Note[];
  setTrip(patch: Partial<BookingSettings>): void;
  setCompanions(ids: string[]): void;
  setPrefs(patch: Partial<Prefs>): void;
  saveRecord(record: AttemptRecord): void;
  markOutcome(id: string, outcome: AttemptRecord['outcome'], reference?: string): void;
  clearRecords(): void;
  addNote(note: Note): void;
  readNotes(): void;
  clearNotes(): void;
  eraseAll(): void;
}

/** Storage is missing on the server and can be blocked in a browser. The app then works, but forgets when it closes. */
const safeStorage = {
  getItem: (key: string) => { try { return localStorage.getItem(key); } catch { return null; } },
  setItem: (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* Full or blocked. */ } },
  removeItem: (key: string) => { try { localStorage.removeItem(key); } catch { /* Blocked. */ } },
};

export const STORE_KEY = 'rail-seat-helper';

export const useApp = create<AppStore>()(persist((set) => ({
  trip: EMPTY_TRIP,
  companions: [],
  prefs: DEFAULT_PREFS,
  records: [],
  notes: [],
  setTrip: (patch) => set((s) => {
    const trip = changeTrip(s.trip, patch);
    return { trip, companions: s.companions.slice(0, Math.max(0, trip.seats - 1)) };
  }),
  setCompanions: (companions) => set({ companions }),
  setPrefs: (patch) => set((s) => ({ prefs: { ...s.prefs, ...patch } })),
  saveRecord: (record) => set((s) => {
    const old = s.records.find((r) => r.id === record.id);
    // What the user marked is theirs, so a later update from the booking tool never changes it.
    const next = old ? { ...record, at: old.at, outcome: old.outcome, reference: old.reference } : record;
    return { records: [next, ...s.records.filter((r) => r.id !== record.id)].sort((a, b) => b.at - a.at).slice(0, 100) };
  }),
  markOutcome: (id, outcome, reference) => set((s) => ({
    records: s.records.map((r) => (r.id === id && r.source === 'live' ? { ...r, outcome, reference: reference ?? r.reference } : r)),
  })),
  clearRecords: () => set({ records: [] }),
  addNote: (note) => set((s) => ({ notes: [note, ...s.notes].slice(0, 60) })),
  readNotes: () => set((s) => (s.notes.some((n) => !n.read) ? { notes: s.notes.map((n) => ({ ...n, read: true })) } : s)),
  clearNotes: () => set({ notes: [] }),
  eraseAll: () => set({ trip: EMPTY_TRIP, companions: [], prefs: DEFAULT_PREFS, records: [], notes: [] }),
}), {
  name: STORE_KEY,
  version: 1,
  storage: createJSONStorage(() => safeStorage),
  skipHydration: true, // The server knows none of this, so it is loaded after the first paint.
  merge: (saved, current) => {
    const s = (saved ?? {}) as Partial<AppStore>;
    return { ...current, ...s, trip: { ...current.trip, ...s.trip }, prefs: { ...current.prefs, ...s.prefs } };
  },
}));
