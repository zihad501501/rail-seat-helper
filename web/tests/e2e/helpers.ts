import type { Page } from '@playwright/test';
import { EMPTY_TRIP } from '../../src/store/app';

export const PATHS = ['', '/privacy', '/credits', '/app', '/app/trip', '/app/seats', '/app/booking', '/app/passengers', '/app/history', '/app/notifications', '/app/connect', '/app/settings'];

/** A journey date a few days ahead in Bangladesh, which is already on sale. */
export const soon = () => new Date(Date.now() + 6 * 3_600_000 + 5 * 86_400_000).toISOString().slice(0, 10);
export const trip = () => ({ ...EMPTY_TRIP, from: 'Dhaka', to: 'Chattogram', date: soon(), classes: ['SNIGDHA'], trains: ['742'], seats: 2 });

/** Starts the page as a returning visitor would find it. */
export async function returning(page: Page, state: Record<string, unknown> = {}, theme?: 'light' | 'dark') {
  await page.addInitScript(([saved, look]) => {
    if (!localStorage.getItem('rail-seat-helper')) localStorage.setItem('rail-seat-helper', saved!);
    if (look && !localStorage.getItem('theme')) localStorage.setItem('theme', look);
  }, [JSON.stringify({ version: 1, state: { trip: trip(), prefs: { engine: 'practice' }, ...state } }), theme] as const);
}

/** Anything the browser complained about, such as an error or something the security policy blocked. */
export function complaints(page: Page) {
  const found: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') found.push(m.text()); });
  page.on('pageerror', (e) => found.push(e.message));
  return found;
}
