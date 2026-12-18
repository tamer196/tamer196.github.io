import AxeBuilder from '@axe-core/playwright';
import { expect, test as base } from '@playwright/test';

// The browser logs "Failed to load resource: 404" for the 404 document itself, so the shared guard (which fails on any
// console error) cannot be used here. This fixture keeps its other checks: page errors, third-party requests, CSP.
const test = base.extend<{ guards: void }>({
  guards: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on('console', (m) => {
        if (m.type() === 'error' && !/status of 404/.test(m.text())) problems.push(`console error: ${m.text()}`);
      });
      page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
      page.on('request', (r) => {
        const u = new URL(r.url());
        if (!['localhost', '127.0.0.1'].includes(u.hostname)) problems.push(`third-party request: ${r.url()}`);
      });
      await use();
      expect(problems, problems.join('\n')).toEqual([]);
    },
    { auto: true },
  ],
});

test.describe('404 page', () => {
  test('an unknown path shows the styled 404 page with status 404 and a link home', async ({ page }) => {
    const res = await page.goto('/does-not-exist');
    expect(res?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
    await expect(page).toHaveTitle('Page not found · Tamer Shamma');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
    const home = page.getByRole('link', { name: 'Back to the portfolio' });
    await expect(home).toHaveAttribute('href', '/');
    await expect(page.getByRole('link', { name: 'Browse the projects' })).toHaveAttribute('href', '/#projects');
    await home.click();
    await expect(page).toHaveURL('/');
  });

  test('renders correctly at a deep path (absolute asset URLs)', async ({ page }) => {
    const res = await page.goto('/some/deep/missing/path');
    expect(res?.status()).toBe(404);
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bg).not.toBe('rgba(0, 0, 0, 0)'); // the stylesheet loaded
  });

  test('is not listed in the sitemap', async ({ request }) => {
    expect(await (await request.get('/sitemap.xml')).text()).not.toContain('404');
  });

  test('has no axe violations', async ({ page }) => {
    await page.goto('/does-not-exist');
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
});

test.describe('404 page quality bar (PORT-14)', () => {
  test('the stored theme choice also applies', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/');
    await page.getByRole('button', { name: 'Dark theme' }).click();
    await page.goto('/this-page-does-not-exist');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  });

  for (const scheme of ['light', 'dark'] as const) {
    test(`has no axe violations (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto('/no-such-page');
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    });
  }

  test('fits 360 px without horizontal scroll', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/no-such-page');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test.describe('root paths', () => {
  test('the build emits only reserved top-level files, so no project site at /<repo>/ is shadowed', async ({
    request,
  }) => {
    // Project repos own /<repo>/; here that path is unknown to the portfolio and must be a 404, not a page.
    for (const repo of ['SnakeGame', 'signuture-demo', 'ReportingTool']) {
      const res = await request.get(`/${repo}/`);
      expect(res.status(), repo).toBe(404);
    }
  });
});
