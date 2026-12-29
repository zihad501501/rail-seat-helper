import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { bn } from '../../src/i18n/bn';
import { en } from '../../src/i18n/en';
import { complaints, PATHS, returning } from './helpers';

const DICTIONARIES = { en, bn };
const WIDTHS = [320, 390, 768, 1024, 1440, 1920];

for (const locale of ['en', 'bn'] as const) {
  for (const path of PATHS) {
    test(`/${locale}${path} loads cleanly and fits every width`, async ({ page }) => {
      const errors = complaints(page);
      await returning(page);
      const reply = await page.goto(`/${locale}${path}`);
      expect(reply?.status()).toBe(200);
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      await expect(page.locator('h1')).toHaveCount(1);
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(over, `overflow at ${width}`).toBeLessThanOrEqual(0);
      }
      expect(errors).toEqual([]);
    });

    for (const theme of ['light', 'dark'] as const) {
      test(`/${locale}${path} is accessible in ${theme}`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await returning(page, {}, theme);
        await page.goto(`/${locale}${path}`);
        await expect(page.locator('h1')).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        if (path === '/app/seats') {
          await page.getByRole('button', { name: DICTIONARIES[locale].seats.load }).click();
          await expect(page.locator('[data-seat]').first()).toBeVisible();
        }
        const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
        expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => `${n.target} ${n.any[0]?.message ?? ''}`).join(' | ')}`)).toEqual([]);
      });
    }
  }
}

test('unknown pages answer 404', async ({ page }) => {
  for (const path of ['/nowhere', '/en/nowhere', '/fr/app']) expect((await page.goto(path))?.status(), path).toBe(404);
  await expect(page.locator('h1')).toBeVisible();
});

test('search engines get what they need', async ({ page, request }) => {
  await page.goto('/bn');
  await expect(page.locator('link[rel=alternate][hreflang=en]')).toHaveCount(1);
  await expect(page.locator('meta[property="og:image"]')).toHaveCount(1);
  await expect(page.locator('meta[name=description]')).toHaveAttribute('content', /[\u0980-\u09ff]/);
  for (const path of ['/sitemap.xml', '/robots.txt', '/manifest.webmanifest', '/icon.svg', '/og.jpg']) expect((await request.get(path)).status(), path).toBe(200);
});

test('pages are sent with a strict set of headers', async ({ request }) => {
  const headers = (await request.get('/en/app')).headers();
  expect(headers['content-security-policy']).toContain("connect-src 'self' http://127.0.0.1:8765");
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['x-powered-by']).toBeUndefined();
});
