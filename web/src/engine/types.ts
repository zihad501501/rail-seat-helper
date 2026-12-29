/** What the user asks for. The field names match the extension's own settings, so no translation is needed. */
export interface BookingSettings {
  from: string;
  to: string;
  date: string;
  openTime: string;
  seats: number;
  allowFewer: boolean;
  window: boolean;
  autoContinue: boolean;
  notifyOnPayment: boolean;
  passengers: string[];
  classes: string[];
  trains: string[];
  wanted: string[];
}

export type RunStatus = 'idle' | 'armed' | 'watching' | 'held' | 'stopped';

export interface Run {
  status: RunStatus;
  trip?: string;
  message?: string;
  /** When this run began. Together with the engine it identifies the run. */
  startedAt?: number;
  openAt?: number;
  clockOffset?: number;
  held?: string[];
  errors?: number;
  log?: [at: number, message: string][];
}

/** One background job: reading a seat plan, or looking for other tickets. */
export interface Job {
  status: 'idle' | 'reading' | 'done' | 'stopped';
  message?: string;
  settings?: BookingSettings;
}

export interface WayLeg { from: string; to: string; date: string; departs: string; cls: string; available: number; fare: number }
export interface Way { kind: 'direct' | 'longer' | 'split'; number: string; name: string; legs: WayLeg[]; fare: number }
export type WayResults = Record<string, { number: string; classes: { cls: string; available: number; fare: number }[] }[]>;
export interface WaysJob extends Job { trip?: BookingSettings; results?: WayResults; checkedAt?: number }

export interface SeatMap {
  /** Every coach of this class, in train order. */
  all: string[];
  /** Rows of seat names per coach. An empty string is a gap, such as the aisle. */
  coaches: Record<string, string[][]>;
  /** Booked seats, known only for the one trip they were read for. */
  booked: Record<string, { trip: string; at: number; seats: string[] }>;
}

/** `live` comes from the railway site through the user's own browser. `simulated` is invented on purpose. */
export type Source = 'live' | 'simulated';
export type EngineKind = 'extension' | 'agent' | 'practice';

export interface EngineState {
  version: string;
  source: Source;
  run: Run;
  settings: BookingSettings | null;
  seatMaps: Record<string, SeatMap>;
  plan: Job;
  ways: WaysJob;
  login: { saved: boolean; maskedPhone: string };
}

export type StartResult = { ok: true } | { ok: false; problems: string[] };

/** Everything the interface can ask of whatever does the booking. */
export interface Engine {
  kind: EngineKind;
  /** Called with every new state, and with null when the engine goes away. */
  subscribe(listener: (state: EngineState | null) => void): () => void;
  start(settings: BookingSettings): Promise<StartResult>;
  stop(): Promise<void>;
  /** Clears a finished run so a new one can be set up. */
  done(): Promise<void>;
  readPlan(settings: BookingSettings): Promise<StartResult>;
  cancelPlan(): Promise<void>;
  /** Not every engine can do these. */
  findWays?(settings: BookingSettings): Promise<StartResult>;
  cancelWays?(): Promise<void>;
  showRailwayTab?(): Promise<void>;
  testAlert?(): Promise<void>;
  dispose(): void;
}

export const IDLE_STATE: Omit<EngineState, 'version' | 'source'> = {
  run: { status: 'idle' },
  settings: null,
  seatMaps: {},
  plan: { status: 'idle' },
  ways: { status: 'idle' },
  login: { saved: false, maskedPhone: '' },
};
