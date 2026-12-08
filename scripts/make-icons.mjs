// Renders the Progress logo to the PNG icons used by the PWA manifest and iOS.
// Usage: PW_CHROMIUM_PATH=/path/to/chrome node scripts/make-icons.mjs
import { chromium } from '@playwright/test';

const ACCENT = '#19e66a';
const INK = '#04210f';
const mark = (rounded, pad) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="100%" height="100%">
  <rect width="64" height="64" rx="${rounded ? 16 : 0}" fill="${ACCENT}"/>
  <g transform="translate(${pad} ${pad}) scale(${(64 - 2 * pad) / 64})">
    <path d="M14 46 L27 33 L35 40 L50 22" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M40 20 H52 V32" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>`;

const ICONS = [
  { file: 'public/icon-192.png', size: 192, svg: mark(true, 0) },
  { file: 'public/icon-512.png', size: 512, svg: mark(true, 0) },
  // Maskable: full-bleed background, artwork inside the 80 % safe zone.
  { file: 'public/icon-maskable-512.png', size: 512, svg: mark(false, 8) },
  // iOS rounds the corners itself.
  { file: 'public/apple-touch-icon.png', size: 180, svg: mark(false, 4) },
];

const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined });
for (const icon of ICONS) {
  const page = await browser.newPage({ viewport: { width: icon.size, height: icon.size } });
  await page.setContent(`<html><body style="margin:0;background:transparent">${icon.svg}</body></html>`);
  await page.screenshot({ path: icon.file, omitBackground: true });
  await page.close();
}
await browser.close();
console.log('icons written');
