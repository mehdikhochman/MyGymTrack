import { expect, test } from '@playwright/test';
import { onboard } from './fixtures';

test('start the legs plan, see the week, start Monday with notes and the heavy type', async ({ page }) => {
  await onboard(page);
  await page.getByRole('link', { name: 'Train' }).first().click();
  await page.getByRole('button', { name: 'View plan' }).click();
  const sheet = page.getByRole('dialog', { name: 'Legs: size + athletic' });
  await expect(sheet.getByRole('heading', { name: /Monday/ })).toBeVisible();
  await expect(sheet.getByText('Smith Machine Romanian Deadlift')).toBeVisible();
  await sheet.getByRole('button', { name: 'Start this plan' }).click();
  await page.waitForURL((u) => u.pathname === '/');

  // Home: week 1 of 7 with the learning-weeks rule.
  await expect(page.getByText('Week 1 of 7')).toBeVisible();
  await expect(page.getByText(/stop with 2–3 reps left/).first()).toBeVisible();

  // Schedule: Monday heavy, Wednesday medium, Friday light, Saturday run.
  await page.goto('/profile/schedule');
  await expect(page.getByText('Heavy legs (Monday)')).toBeVisible();
  await expect(page.getByText('Run').first()).toBeVisible();

  // Train: three workouts; Monday starts as Heavy, shows the notes and this week's rule.
  await page.goto('/train');
  await expect(page.getByRole('heading', { name: 'Moderate legs (Wednesday)' })).toBeVisible();
  await page.getByRole('heading', { name: 'Heavy legs (Monday)' }).locator('xpath=ancestor::div[contains(@class,"rounded-")][1]').getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('dialog').getByRole('radio', { name: /Heavy/ })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('dialog').getByRole('button', { name: 'Start' }).click();
  await page.waitForURL('**/train/active');
  await expect(page.getByText(/Week 1 of 7 ·/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Box Jump' })).toBeVisible();
  await expect(page.getByText('Max height, step down, full reset each rep.')).toBeVisible();
  await expect(page.getByText(/Set 4 is the back-off/)).toBeVisible();
});
