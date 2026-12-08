import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { onboard } from './fixtures';

test('back up, delete everything, then restore the backup', async ({ page }, info) => {
  await onboard(page, { demo: true });
  await page.goto('/profile/data');
  await expect(page.getByText('No backup yet')).toBeVisible();

  // JSON backup.
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download backup' }).click()]);
  expect(download.suggestedFilename()).toMatch(/^progress-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const file = info.outputPath('backup.json');
  await download.saveAs(file);
  const backup = JSON.parse(readFileSync(file, 'utf8'));
  expect(backup.format).toBe('progress-backup');
  expect(backup.data.sessions.length).toBeGreaterThan(20);
  await expect(page.getByText(/^Last backup:/)).toBeVisible();

  // CSV export.
  const [zip] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export CSV' }).click()]);
  expect(zip.suggestedFilename()).toMatch(/^progress-csv-.*\.zip$/);

  // Delete everything (typed confirmation), back to onboarding.
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete all data?' });
  await expect(dialog.getByRole('button', { name: 'Delete everything' })).toBeDisabled();
  await dialog.getByLabel('Type DELETE to confirm').fill('delete');
  await dialog.getByRole('button', { name: 'Delete everything' }).click();
  await page.waitForURL('**/onboarding');
  await page.getByRole('button', { name: /Start fresh/ }).click();
  await page.waitForURL((u) => u.pathname === '/');
  await page.goto('/history');
  await expect(page.getByText('Leg Day').first()).toBeHidden();

  // An invalid file is refused without changing anything.
  await page.goto('/profile/data');
  await page.getByTestId('backup-input').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') });
  await expect(page.getByRole('alert').filter({ hasText: 'not a Progress backup' })).toBeVisible();

  // Restore (replace).
  await page.getByTestId('backup-input').setInputFiles(file);
  const restore = page.getByRole('dialog', { name: 'Restore backup' });
  await expect(restore.getByRole('row', { name: /Logged workouts/ })).toBeVisible();
  await restore.getByRole('radio', { name: 'Replace' }).click();
  await expect(restore.getByText(/All data currently on this device will be deleted/)).toBeVisible();
  await restore.getByRole('button', { name: 'Delete and restore' }).click();
  await expect(page.getByText('Backup restored')).toBeVisible();
  await page.goto('/history');
  await expect(page.getByText('Leg Day').first()).toBeVisible();

  // Merging the same file again adds nothing.
  await page.goto('/profile/data');
  await page.getByTestId('backup-input').setInputFiles(file);
  await expect(page.getByRole('dialog', { name: 'Restore backup' }).getByRole('row', { name: /^Logged workouts 0/ })).toBeVisible();
});

test('import a CSV file and skip duplicates on the second import', async ({ page }) => {
  await onboard(page);
  await page.goto('/profile/data');
  const csv = Buffer.from('﻿date,activity,distance_km,duration_sec\n2026-11-02,run,5,1500\n2026-11-04,run,8,2600\n');
  await page.getByTestId('csv-input').setInputFiles({ name: 'cardio.csv', mimeType: 'text/csv', buffer: csv });
  const sheet = page.getByRole('dialog', { name: 'Import CSV' });
  await expect(sheet.getByText('Cardio sessions')).toBeVisible();
  await sheet.getByRole('button', { name: 'Import' }).click();
  await expect(page.getByText('Import complete')).toBeVisible();

  await page.getByTestId('csv-input').setInputFiles({ name: 'cardio.csv', mimeType: 'text/csv', buffer: csv });
  await expect(sheet.getByText('Nothing new to import.')).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Import' })).toBeDisabled();
});
