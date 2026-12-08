import { expect, test } from '@playwright/test';
import { onboard } from './fixtures';

// 2×2 red PNG.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==', 'base64');

test('log a run, see pace and edit it from the unified history', async ({ page }) => {
  await onboard(page);
  // en-US devices default to miles: switch to km for exact assertions.
  await page.goto('/profile');
  const km = page.getByRole('radiogroup', { name: 'Distance' }).getByRole('radio', { name: 'km' });
  await km.click();
  await expect(km).toHaveAttribute('aria-checked', 'true');
  await page.goto('/history/cardio?new=1&activity=run');
  await page.getByLabel(/^Distance/).fill('5');
  await page.getByLabel('Duration').fill('25:00');
  await expect(page.getByText('5:00 /km')).toBeVisible();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: 'Records' })).toBeVisible();
  await expect(page.getByText('5 km').first()).toBeVisible();

  await page.goto('/history?show=cardio');
  await page.getByRole('button', { name: /Run 5 km/ }).click();
  await page.getByLabel('Duration').fill('30:00');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('30:00 · 6:00 /km')).toBeVisible();
});

test('log body measurements and a progress photo', async ({ page }) => {
  await onboard(page);
  await page.goto('/history/body?new=1');
  await page.getByLabel(/^Body weight/).fill('80.5');
  await page.getByLabel('Left thigh').fill('58');
  await page.getByLabel('Right thigh').fill('58.4');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText(/80\.5 kg · Left thigh 58 cm · Right thigh 58\.4 cm/)).toBeVisible();

  await page.goto('/history/photos');
  await page.getByLabel('Choose photo').setInputFiles({ name: 'front.png', mimeType: 'image/png', buffer: PNG });
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('button', { name: /Front ·/ })).toBeVisible();
  await expect(page.getByText(/Photos use about/)).toBeVisible();
});
