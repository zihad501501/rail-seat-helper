import { spawn, type ChildProcess } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { en } from '../../src/i18n/en';
import { returning, trip } from './helpers';

/** Needs the Python tool. Set BDRAIL to its command, such as ../.venv/bin/bdrail. */
const command = process.env.BDRAIL;
test.skip(!command, 'BDRAIL is not set');
test.describe.configure({ mode: 'serial' });

let agent: ChildProcess;
let output = '';
const latestCode = () => [...output.replace(/\x1b\[[\d;]*m/g, '').matchAll(/Pairing code: (\d{4}) (\d{4})/g)].at(-1)?.slice(1).join(' ');

test.beforeAll(async ({ baseURL }) => {
  agent = spawn(command!, ['--mock', 'agent', '--allow-origin', baseURL!], { cwd: '../bdrailway_bot', env: { ...process.env, PYTHONUNBUFFERED: '1' } });
  agent.stdout!.on('data', (d) => { output += d; });
  agent.stderr!.on('data', (d) => { output += d; });
  await expect.poll(() => fetch('http://127.0.0.1:8765/state').then((r) => r.status, () => 0), { timeout: 15_000 }).toBe(403);
});
test.afterAll(() => { agent?.kill(); });

test('pairs with the local agent and books in simulation', async ({ page, context, baseURL }) => {
  await context.grantPermissions(['local-network-access'], { origin: baseURL }).catch(() => {});
  await returning(page, { prefs: { engine: 'agent' }, trip: { ...trip(), wanted: ['KA-12', 'KA-13'] } });
  await page.goto('/en/app/connect');
  const code = page.getByLabel(en.connect.code);
  await code.fill('0000 0000');
  await page.getByRole('button', { name: en.connect.pair }).click();
  await expect(page.locator('#code-error')).toHaveText(en.connect.errCode);
  await code.fill(latestCode()!);
  await page.getByRole('button', { name: en.connect.pair }).click();
  await expect(page.getByText(en.connect.paired)).toBeVisible();
  await expect(page.getByRole('note')).toContainText(en.engine.agentSimNote);

  await page.goto('/en/app/booking');
  await page.getByRole('button', { name: en.booking.now }).click();
  await expect(page.getByText(en.booking.until)).toBeVisible();
  await expect(page.getByRole('heading', { name: en.booking.heldPracticeTitle })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('listitem').filter({ hasText: /^KA-12$/ })).toBeVisible();
  await page.getByRole('button', { name: en.booking.done }).click();
  await expect(page.getByRole('button', { name: en.booking.now })).toBeVisible();
});

test('shows when the agent goes away', async ({ page, context, baseURL }) => {
  await context.grantPermissions(['local-network-access'], { origin: baseURL }).catch(() => {});
  await returning(page, { prefs: { engine: 'agent' } });
  await page.goto('/en/app/connect');
  await page.getByLabel(en.connect.code).fill(latestCode()!);
  await page.getByRole('button', { name: en.connect.pair }).click();
  await expect(page.getByText(en.connect.paired)).toBeVisible();
  agent.kill();
  await page.goto('/en/app/booking');
  await expect(page.getByText(en.booking.needEngineBody)).toBeVisible({ timeout: 25_000 });
});
