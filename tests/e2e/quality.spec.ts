// PORT-14: theme, accessibility and responsive quality bar (UX Spec §4, §7; FR-8, NFR-A11Y-1, NFR-COMP-1/2/3).
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './guards';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];
const WIDTHS = [360, 414, 768, 1024, 1280, 1920];
const KEY = 'portfolio:theme';

test.describe('theme follows the OS on a first visit', () => {
  for (const scheme of ['dark', 'light'] as const) {
    test(`${scheme} OS setting and nothing stored: ${scheme} theme, toggle in sync, nothing written`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto('/');
      await expect(page.locator('html')).toHaveAttribute('data-theme', scheme);
      await expect(page.getByRole('button', { name: 'Dark theme' })).toHaveAttribute(
        'aria-pressed',
        String(scheme === 'dark'),
      );
      // Visiting must not store anything: only a deliberate choice is persisted.
      expect(await page.evaluate((k) => localStorage.getItem(k), KEY)).toBeNull();
    });
  }

  test('dark OS: the page never paints with the light theme (no flash)', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    // Record the theme and the page background at every frame from the first one on.
    await page.addInitScript(() => {
      const seen: string[] = [];
      (window as unknown as { __themes: string[] }).__themes = seen;
      const sample = () => {
        const root = document.documentElement;
        seen.push(
          `${root.dataset.theme ?? 'none'}|${document.body ? getComputedStyle(document.body).backgroundColor : '-'}`,
        );
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    await page.goto('/');
    await page.waitForTimeout(300);
    const seen = await page.evaluate(() => (window as unknown as { __themes: string[] }).__themes);
    expect(seen.length).toBeGreaterThan(0);
    for (const s of seen) {
      expect(s.startsWith('dark|'), s).toBe(true);
      expect(s, 'light page background painted').not.toContain('rgb(247, 247, 245)');
    }
  });

  test('the theme is set before the first paint (script sits in <head>, before the body)', async ({ request }) => {
    const html = await (await request.get('/')).text();
    const script = html.indexOf('portfolio:theme');
    expect(script).toBeGreaterThan(-1);
    expect(script).toBeLessThan(html.indexOf('<body'));
  });
});

test.describe('toggle persistence', () => {
  test('light choice survives a reload and only the functional value is stored, no cookies', async ({
    page,
    context,
  }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/');
    await page.getByRole('button', { name: 'Dark theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.getByRole('button', { name: 'Dark theme' })).toHaveAttribute('aria-pressed', 'false');

    const stored = await page.evaluate(() => Object.fromEntries(Object.entries(localStorage)));
    expect(stored).toEqual({ [KEY]: 'light' });
    expect(await page.evaluate(() => sessionStorage.length)).toBe(0);
    expect(await context.cookies()).toEqual([]);
    expect(await page.evaluate(() => document.cookie)).toBe('');
  });

  test('blocked storage: the OS theme applies and the toggle still works for the session', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('blocked', 'SecurityError');
        },
      });
    });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.getByRole('button', { name: 'Dark theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  });

  test('the toggle works with the keyboard', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/');
    const toggle = page.getByRole('button', { name: 'Dark theme' });
    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.keyboard.press('Space');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  });
});

test.describe('accessibility', () => {
  test('keyboard: every interactive element is reachable in DOM order and shows a visible focus ring', async ({
    page,
  }) => {
    await page.goto('/');
    const interactive = await page
      .locator('a[href], button')
      .evaluateAll((els) => els.filter((e) => (e as HTMLElement).offsetParent !== null).length);
    expect(interactive).toBeGreaterThan(10);

    const focused: string[] = [];
    for (let i = 0; i < interactive; i++) {
      await page.keyboard.press('Tab');
      const info = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body) return null;
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return {
          label:
            (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40) ||
            el.getAttribute('aria-label') ||
            el.tagName,
          outlineStyle: cs.outlineStyle,
          outlineWidth: parseFloat(cs.outlineWidth),
          visible: r.width > 0 && r.height > 0 && r.bottom > 0,
        };
      });
      expect(info, `Tab ${i + 1} left the page`).not.toBeNull();
      expect(info?.visible, info?.label).toBe(true);
      expect(info?.outlineStyle, info?.label).toBe('solid');
      expect(info?.outlineWidth, info?.label).toBeGreaterThanOrEqual(3);
      focused.push(info?.label ?? '');
    }
    expect(focused[0]).toBe('Skip to content');
    expect(new Set(focused).size).toBeGreaterThan(10);
  });

  test('skip link moves focus to the main landmark', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(page.locator('main#main')).toBeFocused();
  });

  for (const scheme of ['light', 'dark'] as const) {
    test(`focus ring contrast is at least 3:1 against the page (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto('/');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Tab');
      const { ring, bg } = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement;
        return { ring: getComputedStyle(el).outlineColor, bg: getComputedStyle(document.body).backgroundColor };
      });
      const lum = (rgb: string) => {
        const [r, g, b] = (rgb.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map((v) => {
          const c = Number(v) / 255;
          return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const [a, b] = [lum(ring), lum(bg)].sort((x, y) => y - x);
      expect((a + 0.05) / (b + 0.05)).toBeGreaterThanOrEqual(3);
    });
  }

  for (const scheme of ['light', 'dark'] as const) {
    test(`axe: no violations at any width, incl. colour contrast (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      for (const width of [360, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto('/');
        const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
        expect(
          results.violations.map((v) => `${width}px ${v.id} (${v.impact}): ${v.help}`),
          `axe ${scheme} ${width}px`,
        ).toEqual([]);
      }
    });
  }

  test('axe: no violations with the toggle in the opposite state to the OS', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/');
    await page.getByRole('button', { name: 'Dark theme' }).click();
    const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });

  test('prefers-reduced-motion: no smooth scrolling and no transition or animation time', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe('auto');
    const longest = await page.evaluate(() => {
      const secs = (v: string) =>
        Math.max(0, ...v.split(',').map((s) => parseFloat(s) * (s.trim().endsWith('ms') ? 0.001 : 1)));
      return Math.max(
        0,
        ...[...document.querySelectorAll('*')].map((el) => {
          const cs = getComputedStyle(el);
          return Math.max(secs(cs.transitionDuration), secs(cs.animationDuration));
        }),
      );
    });
    expect(longest).toBe(0);
  });

  test('motion allowed: smooth scrolling is on (so the reduce test above proves something)', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/');
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe('smooth');
  });
});

test.describe('responsive: 360 to 1920 px', () => {
  for (const width of WIDTHS) {
    test(`${width}px: no horizontal scroll and every target is at least 44 px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/');
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);

      const small = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('a[href], button')]
          .filter((e) => !e.closest('.skip-link') && e.getClientRects().length > 0)
          .map((e) => {
            const r = e.getBoundingClientRect();
            return {
              text: (e.textContent ?? e.getAttribute('aria-label') ?? '').trim().slice(0, 30),
              w: r.width,
              h: r.height,
            };
          })
          .filter((t) => t.h < 44 || t.w < 44),
      );
      expect(small, `targets under 44 px at ${width}px`).toEqual([]);
    });
  }

  test('a 320 px wide viewport (400% zoom on 1280 px, WCAG 1.4.10) reflows without horizontal scroll', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
