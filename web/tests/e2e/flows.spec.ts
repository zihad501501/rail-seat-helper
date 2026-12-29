import { expect, test, type Page } from '@playwright/test';
import { bn } from '../../src/i18n/bn';
import { en } from '../../src/i18n/en';
import { complaints, returning } from './helpers';

const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('rail-seat-helper') ?? '{}').state);

test('plans a trip from nothing', async ({ page }) => {
  await page.goto('/en/app/trip');
  const problems = page.getByRole('complementary').filter({ hasText: en.trip.summary });
  await expect(problems).toContainText(en.problems.from);

  const from = page.getByRole('combobox', { name: en.trip.from });
  await from.fill('dhak');
  await from.press('Enter');
  const to = page.getByRole('combobox', { name: en.trip.to });
  await to.fill('চট্টগ্রাম'); // Either script works in either language.
  await page.getByRole('option', { name: 'Chattogram' }).click();
  await expect(to).toHaveValue('Chattogram');

  await page.getByRole('radiogroup', { name: en.trip.date }).locator('label').nth(5).click();
  await page.getByRole('button', { name: /TURNA|Turna/ }).first().click();
  await page.getByRole('button', { name: /^SNIGDHA/ }).click();
  await expect(problems).not.toContainText(en.trip.problems);
  const trip = (await saved(page)).trip;
  expect(trip).toMatchObject({ from: 'Dhaka', to: 'Chattogram', classes: ['SNIGDHA'] });
  expect(trip.trains).toHaveLength(1);

  await page.reload();
  await expect(from).toHaveValue('Dhaka');
  await page.getByRole('button', { name: en.trip.swap }).click();
  await expect(from).toHaveValue('Chattogram');
});

test('rehearses a booking, and says at every step that it is practice', async ({ page }) => {
  const errors = complaints(page);
  await returning(page);
  await page.goto('/en/app/seats');
  await expect(page.getByRole('note')).toContainText(en.engine.practiceNote);
  await page.getByRole('button', { name: en.seats.load }).click();
  const free = page.getByRole('button', { name: /, free$/ });
  await expect(free.first()).toBeVisible();
  await expect(page.getByText(en.seats.notLive)).toBeVisible();
  const names = [];
  for (let i = 0; i < 2; i += 1) {
    names.push((await free.first().getAttribute('aria-label'))!.split(',')[0]);
    await free.first().click();
  }
  await expect(page.getByRole('button', { name: `${names[1]}, free, choice 2` })).toHaveAttribute('aria-pressed', 'true');

  await page.goto('/en/app/booking');
  await page.getByRole('button', { name: en.booking.rehearse }).click();
  await expect(page.getByText(en.booking.until)).toBeVisible();
  const heading = page.getByRole('heading', { name: en.booking.heldPracticeTitle });
  await expect(heading).toBeVisible({ timeout: 30_000 });
  for (const name of names) await expect(page.getByRole('listitem').filter({ hasText: new RegExp(`^${name}$`) })).toBeVisible();
  await expect(page.getByText(en.booking.heldTitle)).toHaveCount(0);
  await expect(page.getByRole('button', { name: en.booking.paid })).toHaveCount(0);
  await expect(page.getByRole('note')).toBeVisible();

  await page.goto('/en/app/history');
  await expect(page.getByText(en.history.outcomePractice)).toBeVisible();
  await page.goto('/en/app/notifications');
  await expect(page.getByText(en.notifications.heldPractice)).toBeVisible();
  expect(errors).toEqual([]);
});

test('stops a rehearsal only after asking', async ({ page }) => {
  await returning(page);
  await page.goto('/en/app/booking');
  await page.getByRole('button', { name: en.booking.rehearse }).click();
  await page.getByRole('button', { name: en.booking.stop, exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: en.booking.keep }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText(en.booking.until)).toBeVisible();
  await page.getByRole('button', { name: en.booking.stop, exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: en.booking.stop, exact: true }).click();
  await expect(page.getByRole('heading', { name: en.booking.stopped })).toBeVisible();
});

test('offers no booking without a booking tool', async ({ page }) => {
  await returning(page, { prefs: { engine: 'extension' } });
  await page.goto('/en/app/booking');
  await expect(page.getByText(en.booking.needEngineBody)).toBeVisible();
  await expect(page.getByRole('button', { name: en.booking.now })).toHaveCount(0);
});

test('checks, encrypts, edits and removes passengers', async ({ page }) => {
  await returning(page);
  await page.goto('/en/app/passengers');
  await page.getByRole('button', { name: en.passengers.add }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(en.passengers.phone).fill('0123');
  await dialog.getByRole('button', { name: en.common.save }).click();
  await expect(dialog.getByText(en.passengers.errName)).toBeVisible();
  await expect(dialog.getByText(en.passengers.errPhone)).toBeVisible();
  await expect(dialog.getByLabel(en.passengers.name)).toBeFocused();
  await dialog.getByLabel(en.passengers.name).fill('Rahima Khatun');
  await dialog.getByLabel(en.passengers.phone).fill('+880 1712-345678');
  await dialog.getByLabel(en.passengers.nid).fill('1234567890');
  await dialog.getByRole('button', { name: en.common.save }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Rahima Khatun' })).toContainText('ending 678');

  await page.reload();
  await expect(page.getByText('Rahima Khatun')).toBeVisible();
  const stored = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open('rail-seat-helper', 1); r.onsuccess = () => ok(r.result); });
    const get = <T,>(k: string) => new Promise<T>((ok) => { const r = db.transaction('vault').objectStore('vault').get(k); r.onsuccess = () => ok(r.result); });
    const { data } = await get<{ data: ArrayBuffer }>('passengers');
    return { text: new TextDecoder().decode(data), extractable: (await get<CryptoKey>('key')).extractable, local: JSON.stringify({ ...localStorage }) };
  });
  expect(stored.extractable).toBe(false);
  for (const secret of ['Rahima', '1234567890', '01712345678']) expect(stored.text + stored.local).not.toContain(secret);

  await page.getByRole('button', { name: 'Remove: Rahima Khatun' }).click();
  await page.getByRole('dialog').getByRole('button', { name: en.common.remove }).click();
  await expect(page.getByText(en.passengers.empty)).toBeVisible();
  await page.getByRole('button', { name: en.passengers.undo }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Rahima Khatun' })).toBeVisible();
});

test('remembers the theme, and follows the device until one is chosen', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/en');
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: en.common.toLight }).first().click();
  await expect(html).toHaveAttribute('data-theme', 'light');
  await page.goto('/bn/app');
  await expect(html).toHaveAttribute('data-theme', 'light');
});

test('switches language in place, and remembers it', async ({ page }) => {
  await returning(page);
  await page.goto('/en/app/trip');
  await page.getByRole('link', { name: 'বাংলা' }).first().click();
  await expect(page).toHaveURL(/\/bn\/app\/trip$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(bn.trip.title);
  await expect(page.getByRole('combobox', { name: bn.trip.from })).toHaveValue('ঢাকা');
  await page.goto('/');
  await expect(page).toHaveURL(/\/bn$/);
});

test('no English is left in the Bangla pages', async ({ page }) => {
  await returning(page);
  for (const path of ['', '/app', '/app/trip', '/app/seats', '/app/booking', '/app/settings', '/privacy']) {
    await page.goto(`/bn${path}`);
    await expect(page.locator('h1')).toBeVisible();
    const phrases = await page.evaluate(() => {
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const found: string[] = [];
      while (walk.nextNode()) {
        const el = walk.currentNode.parentElement!;
        if (el.closest('script, style, code, [lang=en]') || !el.checkVisibility()) continue;
        const text = walk.currentNode.textContent!.trim();
        if (!/[\u0980-\u09ff]/.test(text) && /[a-z]{3,} [a-z]{2,}/i.test(text)) found.push(text);
      }
      return found;
    });
    expect(phrases, path).toEqual([]);
  }
});

test('works on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await returning(page);
  await page.goto('/en/app');
  const bar = page.getByRole('navigation', { name: en.nav.main });
  await bar.getByRole('link', { name: en.nav.seats }).click();
  await expect(page).toHaveURL(/seats$/);
  await page.getByRole('button', { name: en.seats.load }).click();
  const seat = page.getByRole('button', { name: /, free$/ }).first();
  const box = (await seat.boundingBox())!;
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(40);
  await bar.getByRole('button', { name: en.common.moreInfo }).click();
  await page.getByRole('dialog').getByRole('link', { name: en.nav.settings }).click();
  await expect(page).toHaveURL(/settings$/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('works from the keyboard', async ({ page }) => {
  await returning(page);
  await page.goto('/en/app');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: en.skip })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main')).toBeFocused();
});

test('erases everything', async ({ page }) => {
  await returning(page);
  await page.goto('/en/app/settings');
  await page.getByRole('button', { name: en.settings.erase }).click();
  await page.getByRole('dialog').getByRole('button', { name: en.settings.erase }).click();
  await expect(page.getByText(en.settings.erased)).toBeVisible();
  expect((await saved(page)).trip.from).toBe('');
});

test('contacts nothing but its own server', async ({ page, baseURL }) => {
  const elsewhere: string[] = [];
  page.on('request', (r) => { if (!r.url().startsWith(baseURL!) && !/^(data|blob):/.test(r.url())) elsewhere.push(r.url()); });
  await returning(page, { prefs: { engine: 'extension' } });
  for (const path of ['/en', '/en/app', '/en/app/seats', '/en/app/settings']) { await page.goto(path); await page.waitForLoadState('networkidle'); }
  expect(elsewhere).toEqual([]);
});
