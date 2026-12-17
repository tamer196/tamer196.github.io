// PORT-14: Lighthouse CI for the built site (dist/), mobile then desktop. Each run must score >= 90 in
// Performance, Accessibility, Best Practices and SEO (see lighthouserc.*.json). Run `npm run build:pages` first.
// The browser is the Playwright Chromium, so CI and the Docker test image need no separate Chrome.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chromium } from '@playwright/test';

if (!existsSync('dist/index.html')) {
  console.error('dist/index.html is missing: run "npm run build:pages" first.');
  process.exit(1);
}
const chrome = process.env.CHROME_PATH || chromium.executablePath();
if (!existsSync(chrome)) {
  console.error(`Chromium not found at ${chrome}: run "npx playwright install chromium" (or set CHROME_PATH).`);
  process.exit(1);
}

let failed = false;
for (const mode of ['mobile', 'desktop']) {
  console.log(`\n=== Lighthouse (${mode}) ===`);
  const run = spawnSync('npx', ['lhci', 'autorun', `--config=lighthouserc.${mode}.json`], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, CHROME_PATH: chrome },
  });
  if (run.status !== 0) failed = true;
}
process.exit(failed ? 1 : 0);
