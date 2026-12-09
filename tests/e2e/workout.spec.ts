import { expect, test } from '@playwright/test';
import { onboard } from './fixtures';

test('create a workout, log it, survive a reload, finish and edit it', async ({ page }) => {
  await onboard(page);

  // Create a workout with one exercise.
  await page.getByRole('link', { name: 'Train' }).first().click();
  await page.getByRole('button', { name: 'New workout' }).click();
  await page.getByLabel('Workout name').fill('Push A');
  await page.getByRole('button', { name: 'Add exercise' }).click();
  await page.getByRole('searchbox', { name: 'Search exercises' }).fill('bench press');
  await page.getByRole('button', { name: /^Bench Press/ }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: 'Push A' })).toBeVisible();

  // Start it as a Heavy session.
  await page.getByRole('heading', { name: 'Push A' }).locator('xpath=ancestor::div[contains(@class,"rounded-")][1]').getByRole('button', { name: 'Start' }).click();
  await page.getByRole('radio', { name: /Heavy/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start' }).click();
  await page.waitForURL('**/train/active');

  // Log the first set, complete it with one tap.
  const weight = page.getByLabel('Weight (kg)').first();
  const reps = page.getByLabel('Reps').first();
  await weight.fill('80');
  await reps.fill('8');
  await page.getByRole('button', { name: 'Complete set' }).first().click();
  await expect(page.getByRole('button', { name: 'Undo set' })).toHaveCount(1);
  await expect(page.getByRole('timer', { name: 'Rest' })).toBeVisible();

  // Reload: the workout, the completed set and typed values come back.
  await page.reload();
  await page.waitForURL('**/train/active');
  await expect(page.getByRole('button', { name: 'Undo set' })).toHaveCount(1);
  await expect(page.getByLabel('Weight (kg)').first()).toHaveValue('80');
  await expect(page.getByRole('timer', { name: 'Rest' })).toBeVisible();

  // Second set: prefilled from the row above? Fill and complete.
  await page.getByLabel('Weight (kg)').nth(1).fill('80');
  await page.getByLabel('Reps').nth(1).fill('7');
  await page.getByRole('button', { name: 'Complete set' }).first().click();

  // Finish.
  await page.getByRole('button', { name: 'Finish' }).click();
  await page.waitForURL('**/train/summary**');
  await expect(page.getByText('Working sets', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Save workout' }).click();
  await expect(page.getByRole('heading', { name: 'Workout complete' })).toBeVisible();
  await page.getByRole('button', { name: 'Done' }).click();

  // History shows it; edit a set.
  await page.getByRole('link', { name: 'History' }).first().click();
  await page.getByRole('link', { name: /Push A/ }).click();
  await expect(page.getByText('Last Heavy')).toHaveCount(0); // first time: baseline
  await page.getByRole('button', { name: 'Undo set' }).nth(1).click();
  await page.getByLabel('Reps').nth(1).fill('9');
  await page.getByRole('button', { name: 'Complete set' }).first().click();
  await page.reload();
  await expect(page.getByLabel('Reps').nth(1)).toHaveValue('9');

  // Next Heavy session is prefilled from this one (not completed).
  await page.goto('/train');
  await page.getByRole('heading', { name: 'Push A' }).locator('xpath=ancestor::div[contains(@class,"rounded-")][1]').getByRole('button', { name: 'Start' }).click();
  await page.getByRole('radio', { name: /Heavy/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start' }).click();
  await page.waitForURL('**/train/active');
  await expect(page.getByLabel('Weight (kg)').first()).toHaveValue('80');
  await expect(page.getByText(/Last Heavy/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Undo set' })).toHaveCount(0);
});

test('a drop set follows straight on, 30% lighter, and counts as a set', async ({ page }) => {
  await onboard(page);
  await page.getByRole('link', { name: 'Train' }).first().click();
  await page.getByRole('button', { name: 'New workout' }).click();
  await page.getByLabel('Workout name').fill('Leg finisher');
  await page.getByRole('button', { name: 'Add exercise' }).click();
  await page.getByRole('searchbox', { name: 'Search exercises' }).fill('leg extension');
  await page.getByRole('button', { name: /^Leg Extension/ }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('heading', { name: 'Leg finisher' }).locator('xpath=ancestor::div[contains(@class,"rounded-")][1]').getByRole('button', { name: 'Start' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Start' }).click();
  await page.waitForURL('**/train/active');

  await page.getByLabel('Weight (kg)').first().fill('50');
  await page.getByLabel('Reps').first().fill('12');
  await page.getByRole('button', { name: 'Complete set' }).first().click();
  await expect(page.getByRole('timer', { name: 'Rest' })).toBeVisible();

  await page.getByRole('button', { name: 'Add drop set' }).click();
  await expect(page.getByRole('timer', { name: 'Rest' })).toHaveCount(0); // no rest before a drop set
  const drop = page.getByRole('button', { name: /\(Drop set\)$/ });
  await expect(drop).toHaveText('D');
  await expect(page.getByLabel('Weight (kg)').last()).toHaveValue('35');
  await page.getByLabel('Reps').last().fill('10');
  await page.getByRole('button', { name: 'Complete set' }).last().click();
  await expect(page.getByRole('button', { name: 'Undo set' })).toHaveCount(2);
});
