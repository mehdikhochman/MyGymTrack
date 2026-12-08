import { expect, test } from '@playwright/test';
import { onboard } from './fixtures';

test('progress dashboard, exercise page and a new goal', async ({ page }) => {
  await onboard(page, { demo: true });

  await page.getByRole('link', { name: 'Progress' }).first().click();
  await expect(page.getByRole('heading', { name: 'Progress', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Strength' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Weekly sets per muscle' })).toBeVisible();

  // Exercise page with chart and records.
  await page.locator('a[href^="/progress/exercise"]').filter({ hasText: 'Leg Press' }).first().click();
  await expect(page.getByRole('heading', { name: 'Leg Press', level: 1 })).toBeVisible();
  await expect(page.getByRole('figure')).toBeVisible();
  await page.getByRole('radio', { name: 'Heavy' }).click();
  await expect(page.getByRole('heading', { name: 'Session history' })).toBeVisible();

  // Create a goal from the current level.
  await page.goto('/profile/goals');
  await page.getByRole('button', { name: 'New goal' }).first().click();
  await page.getByLabel('Goal type').selectOption('e1rm');
  await page.getByLabel('Exercise').selectOption({ label: 'Leg Extension' });
  await page.getByLabel(/^Target \(/).fill('500');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Leg Extension · Estimated 1RM')).toBeVisible();
});
