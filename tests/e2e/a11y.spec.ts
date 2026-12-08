import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { onboard } from './fixtures';

const SCREENS = [
  '/', '/train', '/progress', '/progress/exercise?id=ex_leg_press', '/history', '/history/cardio', '/history/body', '/history/photos',
  '/profile', '/profile/exercises', '/profile/schedule', '/profile/goals', '/profile/targets', '/profile/coaching', '/profile/data', '/profile/install',
];

for (const scheme of ['light', 'dark'] as const) {
  test(`no WCAG A/AA violations on the main screens (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await onboard(page, { demo: true });
    const report: string[] = [];
    for (const path of SCREENS) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(400); // charts and live queries settle
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      for (const v of violations) report.push(`${path} ${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
    }
    expect(report, report.join('\n')).toEqual([]);
  });
}
