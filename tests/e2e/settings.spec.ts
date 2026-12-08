import { expect, test } from '@playwright/test';
import { onboard } from './fixtures';

test('onboard in French, switch language, theme and units, create an exercise', async ({ page }) => {
  await onboard(page, { lang: 'Français' });
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await page.getByRole('link', { name: 'Profil' }).first().click();

  // Language.
  await page.getByRole('radio', { name: 'English' }).click();
  await expect(page.getByRole('heading', { name: 'Profile', level: 1 })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');

  // Theme.
  await page.getByRole('radiogroup', { name: 'Theme' }).getByRole('radio', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.getByRole('radiogroup', { name: 'Theme' }).getByRole('radio', { name: 'Light' }).click();
  await expect(page.locator('html')).not.toHaveClass(/dark/);

  // Units: weights are entered in pounds.
  await page.getByRole('radiogroup', { name: 'Weight' }).getByRole('radio', { name: 'lb' }).click();
  await expect(page.getByRole('radiogroup', { name: 'Weight' }).getByRole('radio', { name: 'lb' })).toHaveAttribute('aria-checked', 'true');

  // Persisted after reload.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Profile', level: 1 })).toBeVisible();
  await expect(page.getByRole('radiogroup', { name: 'Weight' }).getByRole('radio', { name: 'lb' })).toHaveAttribute('aria-checked', 'true');

  // Custom exercise.
  await page.getByRole('link', { name: 'Exercise library' }).click();
  await page.getByRole('button', { name: 'New exercise' }).click();
  const form = page.getByRole('dialog', { name: 'New exercise' });
  await form.getByLabel('Name').fill('Zercher Squat');
  await form.getByLabel('Primary muscle').selectOption('quads');
  await form.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('searchbox', { name: 'Search exercises' }).fill('zercher');
  await expect(page.getByText('Zercher Squat')).toBeVisible();
  await expect(page.getByText('Custom')).toBeVisible();

  // Logging uses the chosen unit.
  await page.goto('/train');
  await page.getByRole('heading', { name: 'Leg Day' }).locator('xpath=ancestor::div[contains(@class,"rounded-")][1]').getByRole('button', { name: 'Start' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start' }).click();
  await page.waitForURL('**/train/active');
  await expect(page.getByLabel('Weight (lb)').first()).toBeVisible();
});
