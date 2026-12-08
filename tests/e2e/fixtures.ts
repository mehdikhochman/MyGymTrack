import { expect, type Page } from '@playwright/test';

/** Completes onboarding in English with an empty app. */
export async function onboard(page: Page, opts: { demo?: boolean; lang?: 'English' | 'Français' } = {}) {
  await page.goto('/');
  await page.waitForURL('**/onboarding');
  await page.getByRole('radio', { name: opts.lang ?? 'English' }).click();
  if (opts.demo) await page.getByRole('button', { name: /sample data|données d’exemple/i }).click();
  else await page.getByRole('button', { name: /Start fresh|Partir de zéro/ }).click();
  await page.waitForURL((u) => u.pathname === '/');
  await expect(page.getByRole('navigation', { name: 'Main' }).first()).toBeVisible();
}
