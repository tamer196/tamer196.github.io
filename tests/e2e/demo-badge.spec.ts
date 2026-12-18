// <demo-badge> in a real browser (PORT-51): strict CSPs, focus, sizes, themes, isolation and axe.
// The component is served from shared/demo-badge/ on a fixture page that Playwright answers itself, so the badge is
// tested exactly as a demo would ship it, without becoming part of the portfolio build.
import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from './guards';

const SOURCE = readFileSync(join(import.meta.dirname, '../../shared/demo-badge/demo-badge.js'));

// The strictest policies of Shared Patterns §14. Astro: only 'self' for scripts and styles (the real build adds hashes).
const POLICIES = {
  astro:
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'; worker-src 'none'; frame-src 'none'",
  angular:
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'",
} as const;

// An app stylesheet that would wreck any unprotected widget: element rules (even !important ones) cannot cross the
// shadow boundary, and the inherited page styles are reset by :host { all: initial }.
const APP_CSS = `
  a { color: rgb(255, 0, 0) !important; font-size: 40px !important; }
  button { display: none !important; }
  div, ul, li, p, aside, dialog { border: 5px solid red !important; }
  body { font-family: monospace; font-size: 30px; letter-spacing: 9px; color: rgb(255, 0, 0); text-transform: uppercase; }
`;

const SAMPLE =
  'variant="sample-data" reset code-url="https://github.com/tamer196/example" docs-url="https://tamer196.github.io/ExampleAPI/"';

interface Options {
  policy?: keyof typeof POLICIES;
  attrs?: string;
  htmlAttrs?: string;
  hostile?: boolean;
}

async function open(page: Page, { policy = 'astro', attrs = SAMPLE, htmlAttrs = '', hostile = false }: Options = {}) {
  const html = `<!doctype html>
<html lang="en" ${htmlAttrs}>
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${POLICIES[policy]}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Badge fixture</title>
${hostile ? '<link rel="stylesheet" href="/__demo-badge__/app.css">' : ''}
</head>
<body>
<main><h1>Badge fixture</h1><p>Some page content.</p></main>
<demo-badge ${attrs}></demo-badge>
<script type="module" src="/__demo-badge__/demo-badge.js"></script>
</body>
</html>`;
  await page.route('**/__demo-badge__/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/demo-badge.js')) return route.fulfill({ body: SOURCE, contentType: 'text/javascript' });
    if (path.endsWith('/app.css')) return route.fulfill({ body: APP_CSS, contentType: 'text/css' });
    return route.fulfill({ body: html, contentType: 'text/html' });
  });
  await page.goto('/__demo-badge__/page.html');
  await expect(page.locator('demo-badge aside')).toBeAttached();
}

const host = (page: Page) => page.locator('demo-badge');
const css = (loc: Locator, prop: string) => loc.evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop);
const shadowFocus = (page: Page) =>
  host(page).evaluate((el) => (el.shadowRoot?.activeElement as HTMLElement | null)?.className ?? null);

for (const policy of ['astro', 'angular'] as const) {
  test.describe(`strict CSP: ${policy}`, () => {
    test('renders styled, with no CSP violation (the guard fails the test on any)', async ({ page }) => {
      await open(page, { policy });
      const panel = page.locator('demo-badge .panel');
      await expect(panel).toBeVisible();
      await expect(page.locator('demo-badge .chip')).toHaveText('Demo · sample data');
      // Styled under style-src without 'unsafe-inline': the constructable stylesheet is applied.
      expect(await css(host(page), 'position')).toBe('fixed');
      expect(await css(panel, 'width')).toBe('296px');
      expect(await css(panel, 'background-color')).toBe('rgb(255, 255, 255)');
      const shape = await host(page).evaluate((el) => ({
        sheets: el.shadowRoot?.adoptedStyleSheets.length,
        style: el.shadowRoot?.querySelectorAll('style, [style]').length,
      }));
      expect(shape).toEqual({ sheets: 1, style: 0 });
    });

    test('real key presses work inside the open panel (Tab order, Enter, Space, Esc)', async ({ page }) => {
      await open(page, { policy });
      const active = () =>
        host(page).evaluate(
          (el) =>
            el.shadowRoot?.activeElement?.getAttribute('aria-label') ??
            el.shadowRoot?.activeElement?.textContent?.trim() ??
            null,
        );
      const hide = page.getByRole('button', { name: 'Hide demo details' });
      const reset = page.getByRole('button', { name: 'Reset demo data' });
      const dialog = page.getByRole('dialog', { name: 'Reset demo data?' });

      // Tab walks Hide -> every link -> Reset, then leaves the badge.
      await hide.focus();
      const order = [await active()];
      for (let i = 0; i < 4; i++) {
        await page.keyboard.press('Tab');
        order.push(await active());
      }
      expect(order).toEqual([
        'Hide demo details',
        'Back to the portfolio',
        'Source code on GitHub',
        'API docs',
        'Reset demo data',
      ]);
      await page.keyboard.press('Tab');
      expect(await shadowFocus(page)).toBeNull();
      await page.keyboard.press('Shift+Tab');
      await expect(reset).toBeFocused();

      // Enter and Space open the confirmation dialog.
      await page.keyboard.press('Enter');
      await expect(dialog).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(reset).toBeFocused();
      await page.keyboard.press('Space');
      await expect(dialog).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();

      // Enter on Hide collapses and persists; Esc collapses too.
      await hide.focus();
      await page.keyboard.press('Enter');
      await expect(page.locator('demo-badge .pill')).toBeFocused();
      expect(await page.evaluate(() => localStorage.getItem('demo-badge:collapsed'))).toBe('1');
      await page.keyboard.press('Enter');
      await expect(hide).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(page.locator('demo-badge .pill')).toBeFocused();
    });

    test('the Reset dialog works under the policy (focus, Esc, confirm)', async ({ page }) => {
      await open(page, { policy });
      const reset = page.getByRole('button', { name: 'Reset demo data' });
      await reset.click();
      const dialog = page.getByRole('dialog', { name: 'Reset demo data?' });
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText('The page reloads.');
      await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(reset).toBeFocused();

      await reset.click();
      await page.getByRole('button', { name: 'Cancel' }).click();
      await expect(dialog).toBeHidden();
      await expect(reset).toBeFocused();

      await page.evaluate(() => ((window as unknown as { marker: number }).marker = 1));
      await reset.click();
      const reloaded = page.waitForEvent('load');
      await page.getByRole('button', { name: 'Reset data' }).click();
      await reloaded;
      expect(await page.evaluate(() => (window as unknown as { marker?: number }).marker)).toBeUndefined();
      await expect(page.locator('demo-badge aside')).toBeVisible();
    });
  });
}

test.describe('behaviour', () => {
  test('links are real links to the right places, in the same tab', async ({ page }) => {
    await open(page);
    const link = (name: string) => page.getByRole('link', { name });
    await expect(link('Back to the portfolio')).toHaveAttribute('href', 'https://tamer196.github.io/');
    await expect(link('Source code on GitHub')).toHaveAttribute('href', 'https://github.com/tamer196/example');
    await expect(link('API docs')).toHaveAttribute('href', 'https://tamer196.github.io/ExampleAPI/');
    await expect(page.locator('demo-badge a[target]')).toHaveCount(0);
  });

  test('collapse: the pill, aria-expanded, focus, Esc and persistence across reloads', async ({ page }) => {
    await open(page);
    const hide = page.getByRole('button', { name: 'Hide demo details' });
    await expect(hide).toHaveAttribute('aria-expanded', 'true');
    expect(await shadowFocus(page)).toBeNull(); // page load never moves focus
    await hide.click();
    const pill = page.locator('demo-badge .pill');
    await expect(pill).toBeVisible();
    await expect(pill).toHaveAttribute('aria-expanded', 'false');
    await expect(pill).toBeFocused();
    await expect(page.locator('demo-badge .panel')).toBeHidden();
    expect(await page.evaluate(() => localStorage.getItem('demo-badge:collapsed'))).toBe('1');

    await page.reload();
    await expect(page.locator('demo-badge .pill')).toBeVisible();
    expect(await shadowFocus(page)).toBeNull();

    await page.locator('demo-badge .pill').click();
    await expect(hide).toBeFocused();
    expect(await page.evaluate(() => localStorage.getItem('demo-badge:collapsed'))).toBe('0');
    await page.keyboard.press('Escape'); // focus is inside the panel
    await expect(page.locator('demo-badge .pill')).toBeFocused();
  });

  test('a junk stored value means expanded', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('demo-badge:collapsed', '<img src=x onerror=alert(1)>'));
    await open(page);
    await expect(page.locator('demo-badge .panel')).toBeVisible();
    await expect(page.locator('demo-badge .pill')).toBeHidden();
  });

  test('variants: read-only has no Reset, links shows its title', async ({ page }) => {
    await open(page, { attrs: 'variant="read-only" reset code-url="https://github.com/tamer196/example"' });
    await expect(page.locator('demo-badge .chip')).toHaveText('Read-only demo');
    await expect(page.getByRole('button', { name: 'Reset demo data' })).toHaveCount(0);
    await page.goto('about:blank');
    await open(page, { attrs: 'variant="links" code-url="https://github.com/tamer196/example"' });
    await expect(page.getByText('A portfolio project by Tamer Shamma')).toBeVisible();
    await expect(page.locator('demo-badge .panel > p')).toHaveCount(0);
  });

  test('a javascript: URL renders no link and only warns', async ({ page }) => {
    const warnings: string[] = [];
    page.on('console', (m) => m.type() === 'warning' && warnings.push(m.text()));
    await open(page, { attrs: 'variant="links" code-url="javascript:alert(1)"' });
    await expect(page.getByRole('link', { name: 'Back to the portfolio' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Source code on GitHub' })).toHaveCount(0);
    await expect(page.locator('demo-badge a[href^="javascript"]')).toHaveCount(0);
    expect(warnings.join('\n')).toContain('code-url must be https: or same-origin');
  });
});

test.describe('look', () => {
  test('follows <html data-theme> live, and the OS setting without it', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await open(page);
    const panel = page.locator('demo-badge .panel');
    await expect(host(page)).toHaveAttribute('theme', 'light');
    expect(await css(panel, 'background-color')).toBe('rgb(255, 255, 255)');
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await expect(host(page)).toHaveAttribute('theme', 'dark');
    expect(await css(panel, 'background-color')).toBe('rgb(30, 35, 42)');
    await page.evaluate(() => document.documentElement.removeAttribute('data-theme'));
    await expect(host(page)).toHaveAttribute('theme', 'light');
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(host(page)).toHaveAttribute('theme', 'dark');
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
    await expect(host(page)).toHaveAttribute('theme', 'light');
  });

  test('every target is at least 44 x 44 px (panel and dialog, both themes)', async ({ page }) => {
    for (const theme of ['light', 'dark']) {
      await page.goto('about:blank');
      await open(page, { htmlAttrs: `data-theme="${theme}"` });
      await page.getByRole('button', { name: 'Reset demo data' }).click();
      const sizes = await host(page).evaluate((el) =>
        [...(el.shadowRoot?.querySelectorAll('button, a') ?? [])]
          .filter((e) => e.getClientRects().length > 0)
          .map((e) => {
            const r = e.getBoundingClientRect();
            return { name: e.textContent?.trim() || e.getAttribute('aria-label'), w: r.width, h: r.height };
          }),
      );
      expect(sizes.length).toBeGreaterThanOrEqual(6);
      for (const s of sizes) {
        expect(s.h, `${theme} ${s.name} height`).toBeGreaterThanOrEqual(43.99);
        expect(s.w, `${theme} ${s.name} width`).toBeGreaterThanOrEqual(43.99);
      }
    }
  });

  test('app CSS cannot restyle it (Shadow DOM isolation)', async ({ page }) => {
    await open(page, { hostile: true });
    const link = page.getByRole('link', { name: 'Back to the portfolio' });
    expect(await css(link, 'color')).toBe('rgb(11, 87, 208)');
    expect(await css(link, 'font-size')).toBe('14px');
    await expect(page.getByRole('button', { name: 'Hide demo details' })).toBeVisible();
    const panel = page.locator('demo-badge .panel');
    expect(await css(panel, 'border-top-width')).toBe('1px');
    expect(await css(panel, 'letter-spacing')).toBe('normal');
    expect(await css(panel, 'text-transform')).toBe('none');
    expect(await css(panel, 'font-size')).toBe('14px');
    expect(await css(panel, 'color')).toBe('rgb(31, 35, 40)');
    expect(await css(panel, 'font-family')).toContain('system-ui');
  });

  test('is hidden in print, and has no animation under reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);
    expect(await css(page.locator('demo-badge .panel'), 'animation-name')).toBe('none');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    expect(await css(page.locator('demo-badge .panel'), 'animation-name')).toBe('in');
    await page.emulateMedia({ media: 'print' });
    await expect(host(page)).toBeHidden();
  });

  test('fits a 360 px screen and leaves the corner it was given', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await open(page, { attrs: `${SAMPLE} placement="bottom-end"` });
    const box = await page.locator('demo-badge .panel').boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(11.9);
    expect(box!.x + box!.width).toBeLessThanOrEqual(360 - 11.9 + 0.1);
    expect(box!.y + box!.height).toBeLessThanOrEqual(640);
    expect(await css(host(page), 'right')).toBe('12px');
  });
});

test.describe('accessibility (axe)', () => {
  const TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'];
  for (const theme of ['light', 'dark']) {
    for (const width of [360, 1280]) {
      test(`${theme}, ${width} px: expanded, collapsed and with the dialog open`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await open(page, { htmlAttrs: `data-theme="${theme}"` });
        const scan = async (label: string) => {
          const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
          expect(violations, `${label}: ${JSON.stringify(violations.map((v) => v.id))}`).toEqual([]);
        };
        await scan('expanded');
        await page.getByRole('button', { name: 'Reset demo data' }).click();
        await scan('dialog');
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: 'Hide demo details' }).click();
        await scan('collapsed');
      });
    }
  }

  test('is one landmark named "About this demo", with a visible focus ring', async ({ page }) => {
    await open(page);
    await expect(page.getByRole('complementary', { name: 'About this demo' })).toHaveCount(1);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    const ring = await host(page).evaluate((el) => {
      const active = el.shadowRoot?.activeElement;
      return active ? getComputedStyle(active).outlineWidth : null;
    });
    expect(ring).toBe('3px');
  });
});
