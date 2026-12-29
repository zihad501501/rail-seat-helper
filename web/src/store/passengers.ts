import { create } from 'zustand';

export interface Passenger {
  id: string;
  name: string;
  kind: 'adult' | 'child';
  gender: 'female' | 'male' | 'other' | '';
  phone: string;
  nid: string;
}
export type PassengerProblems = Partial<Record<'name' | 'phone' | 'nid', 'errName' | 'errNameLong' | 'errPhone' | 'errNid'>>;

const BN = '০১২৩৪৫৬৭৮৯';
/** Accepts Bangla digits, spaces and dashes, and the +880 form of a mobile number. */
export const digits = (text: string) => text.replace(/[০-৯]/g, (d) => String(BN.indexOf(d))).replace(/\D/g, '');
export const cleanPhone = (text: string) => digits(text).replace(/^880(?=1)/, '0');

export function checkPassenger(p: Pick<Passenger, 'name' | 'phone' | 'nid'>): PassengerProblems {
  const problems: PassengerProblems = {};
  if (p.name.trim().length < 2) problems.name = 'errName';
  else if (p.name.trim().length > 60) problems.name = 'errNameLong';
  if (p.phone && !/^01[3-9]\d{8}$/.test(cleanPhone(p.phone))) problems.phone = 'errPhone';
  if (p.nid && ![10, 13, 17].includes(digits(p.nid).length)) problems.nid = 'errNid';
  return problems;
}

// The AES key is made by the browser and marked non-extractable, so scripts can use it but never read it.
const DB = 'rail-seat-helper';
const request = <T>(r: IDBRequest<T>) => new Promise<T>((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });

async function open() {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore('vault');
  return request(r);
}
async function vault<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await open();
  try { return await request(work(db.transaction('vault', mode).objectStore('vault'))); } finally { db.close(); }
}

async function key() {
  const saved = await vault<CryptoKey | undefined>('readonly', (s) => s.get('key'));
  if (saved) return saved;
  const made = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  await vault('readwrite', (s) => s.put(made, 'key'));
  return made;
}
async function write(list: Passenger[]) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(), new TextEncoder().encode(JSON.stringify(list)));
  await vault('readwrite', (s) => s.put({ iv, data }, 'passengers'));
}
async function read(): Promise<Passenger[]> {
  const saved = await vault<{ iv: Uint8Array<ArrayBuffer>; data: ArrayBuffer } | undefined>('readonly', (s) => s.get('passengers'));
  if (!saved) return [];
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: saved.iv }, await key(), saved.data)));
}

interface PassengerStore {
  list: Passenger[];
  status: 'loading' | 'ready' | 'failed';
  load(): Promise<void>;
  save(passenger: Passenger): Promise<void>;
  remove(id: string): Promise<void>;
  erase(): Promise<void>;
}
export const usePassengers = create<PassengerStore>((set, get) => ({
  list: [],
  status: 'loading',
  async load() {
    try { set({ list: await read(), status: 'ready' }); } catch { set({ status: 'failed' }); }
  },
  async save(p) {
    const clean = { ...p, name: p.name.trim().replace(/\s+/g, ' '), phone: p.phone && cleanPhone(p.phone), nid: digits(p.nid) };
    const list = get().list.some((x) => x.id === p.id) ? get().list.map((x) => (x.id === p.id ? clean : x)) : [...get().list, clean];
    await write(list);
    set({ list });
  },
  async remove(id) {
    const list = get().list.filter((x) => x.id !== id);
    await write(list);
    set({ list });
  },
  async erase() {
    await vault('readwrite', (s) => s.clear());
    set({ list: [], status: 'ready' });
  },
}));
