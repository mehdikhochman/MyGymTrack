import { expect, test } from '@playwright/test';
import { onboard } from './fixtures';

test('works offline: open screens and log a workout without a connection', async ({ page, context }) => {
  await onboard(page);
  // Wait until the service worker controls the page and has cached the app.
  await page.waitForFunction(async () => {
    const reg = await navigator.serviceWorker.ready;
    return !!reg.active && !!navigator.serviceWorker.controller;
  }, null, { timeout: 30_000 });
  await page.waitForFunction(async () => (await caches.keys()).length > 0 && (await (await caches.open((await caches.keys())[0])).keys()).length > 20, null, { timeout: 30_000 });

  await context.setOffline(true);
  await expect(page.getByRole('status').filter({ hasText: 'Offline' })).toBeVisible();

  // Full page loads come from the cache.
  await page.goto('/train');
  await page.getByRole('heading', { name: 'Leg Day' }).locator('xpath=ancestor::div[contains(@class,"rounded-")][1]').getByRole('button', { name: 'Start' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start' }).click();
  await page.waitForURL('**/train/active');
  await page.getByLabel('Weight (kg)').first().fill('120');
  await page.getByLabel('Reps').first().fill('10');
  await page.getByRole('button', { name: 'Complete set' }).first().click();
  await expect(page.getByRole('button', { name: 'Undo set' })).toHaveCount(1);

  // Still offline: reload and the set is still there.
  await page.reload();
  await page.waitForURL('**/train/active');
  await expect(page.getByRole('button', { name: 'Undo set' })).toHaveCount(1);
  await expect(page.getByLabel('Weight (kg)').first()).toHaveValue('120');
  await context.setOffline(false);
});
