import { expect, test } from '@playwright/test';
import { onboard } from './fixtures';

test("plan today's workout, see it on Home, skip it and restore it", async ({ page }) => {
  await onboard(page);
  const today = await page.evaluate(() => new Date().toLocaleDateString('en-GB', { weekday: 'long' }));

  await page.goto('/profile/schedule');
  await page.getByRole('button', { name: `Add to ${today}` }).click();
  await page.getByRole('radio', { name: 'Heavy' }).click();
  await page.getByLabel(/^Time/).fill('18:30');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Heavy · 18:30')).toBeVisible();

  await page.goto('/');
  await expect(page.getByText('Leg Day')).toBeVisible();
  await page.getByRole('button', { name: 'Skip today' }).click();
  await expect(page.getByText('Skipped', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Restore' }).click();
  await expect(page.getByRole('button', { name: 'Skip today' })).toBeVisible();

  // Starting from the plan preselects the planned session type.
  await page.getByRole('button', { name: 'Start', exact: true }).first().click();
  await expect(page.getByRole('radio', { name: /Heavy/ })).toHaveAttribute('aria-checked', 'true');
});
