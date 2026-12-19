import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './guards';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];

test.describe('home page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('has the title, meta description, canonical, Open Graph and Twitter tags', async ({ page }) => {
    await expect(page).toHaveTitle('Tamer Shamma · Full Stack Developer (.NET & Angular)');
    const meta = (sel: string) => page.locator(sel).getAttribute('content');
    expect(await meta('meta[name="description"]')).toBe(
      'Tamer Shamma, Full Stack Developer (.NET & Angular). Eight projects that run live in the browser as each one ships, with the code one click away.',
    );
    expect(await meta('meta[property="og:image"]')).toBe('https://tamer196.github.io/og-image.png');
    expect(await meta('meta[property="og:image:width"]')).toBe('1200');
    expect(await meta('meta[property="og:image:height"]')).toBe('630');
    expect(await meta('meta[name="twitter:card"]')).toBe('summary_large_image');
    expect(await meta('meta[name="twitter:image"]')).toBe('https://tamer196.github.io/og-image.png');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://tamer196.github.io/');
    await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', '/favicon.svg');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });

  test('serves the files crawlers and link previews fetch', async ({ request }) => {
    const robots = await request.get('/robots.txt');
    expect(robots.status()).toBe(200);
    expect(await robots.text()).toContain('Sitemap: https://tamer196.github.io/sitemap.xml');
    const sitemap = await request.get('/sitemap.xml');
    expect(sitemap.status()).toBe(200);
    expect(await sitemap.text()).toContain('<loc>https://tamer196.github.io/</loc>');
    for (const [path, type] of [
      ['/favicon.svg', 'image/svg+xml'],
      ['/og-image.png', 'image/png'],
      ['/apple-touch-icon.png', 'image/png'],
    ] as const) {
      const res = await request.get(path);
      expect(res.status(), path).toBe(200);
      expect(res.headers()['content-type'], path).toContain(type);
    }
  });

  test('has one h1, landmarks, a skip link and the 8 project cards', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tamer Shamma');
    await expect(page.locator('header, main#main, footer')).toHaveCount(3);
    await expect(page.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main');
    await expect(page.locator('article.card')).toHaveCount(8);
    await expect(page.getByRole('heading', { level: 3, name: 'Neon Serpent' })).toBeVisible();
  });

  test('Neon Serpent and Signature Demo are live with screenshots; the other cards say Coming soon', async ({
    page,
  }) => {
    const live = page.getByRole('link', { name: /^Live demo ?: Neon Serpent$/ });
    await expect(live).toHaveAttribute('href', 'https://tamer196.github.io/SnakeGame/');
    await expect(page.locator('article.card img[alt^="The Neon Serpent title screen"]')).toHaveCount(1);
    const signature = page.getByRole('link', { name: /^Live demo ?: Signature Demo$/ });
    await expect(signature).toHaveAttribute('href', 'https://tamer196.github.io/signuture-demo/');
    await expect(page.locator('article.card img[alt^="The Signature Demo signed-document step"]')).toHaveCount(1);
    await expect(page.locator('.status-soon')).toHaveCount(6);
    await expect(page.locator('.status-soon').first()).toHaveText('Coming soon');
    // Links to unfinished demos would be broken pages: only the live cards may link to a project site.
    await expect(page.locator('a[href^="https://tamer196.github.io/"]')).toHaveCount(2);
  });

  test('code links have accessible names', async ({ page }) => {
    // Chrome puts a space before the colon (the sr-only suffix is block-level), hence the optional space.
    await expect(page.getByRole('link', { name: /^Code ?: Neon Serpent$/ })).toHaveAttribute(
      'href',
      'https://github.com/tamer196/SnakeGame',
    );
    await expect(page.getByRole('link', { name: /^API code ?: Employee Management$/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /^Front-end code ?: Employee Management$/ })).toBeVisible();
  });

  // Admin go-live condition: public copy must be true at every release.
  test('does not claim every project runs live while a card says "Coming soon"', async ({ page }) => {
    const about = (await page.locator('#about .prose').textContent()) ?? '';
    const description = (await page.locator('meta[name="description"]').getAttribute('content')) ?? '';
    for (const text of [about, description]) {
      expect(text).not.toMatch(/\b(all|every)\b[^.]*\b(are|is|run|runs)\b[^.]*\blive\b/i);
    }
    // "run live" is only allowed in a sentence tied to shipping.
    for (const sentence of `${about} ${description}`.split(/(?<=\.)\s+/).filter((s) => /\blive\b/i.test(s))) {
      expect(sentence).toMatch(/\bas (it|each one) ships\b/i);
    }
  });

  test('loads the two self-hosted fonts from our own origin', async ({ page }) => {
    const loaded = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family);
    });
    expect(loaded.some((f) => f.startsWith('Space Grotesk'))).toBe(true);
    expect(loaded.some((f) => f.startsWith('Inter'))).toBe(true);
    const h1 = await page.locator('h1').evaluate((el) => getComputedStyle(el).fontFamily);
    expect(h1).toContain('Space Grotesk');
  });

  test('sets no cookies and makes no third-party request', async ({ page, context }) => {
    const hosts = new Set<string>();
    page.on('request', (r) => hosts.add(new URL(r.url()).hostname));
    await page.reload();
    await page.waitForLoadState('networkidle');
    expect([...hosts].filter((h) => h !== '127.0.0.1')).toEqual([]);
    expect(await context.cookies()).toEqual([]);
  });

  test('fits a 360 px screen without horizontal scroll', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('theme toggle switches and the choice persists across a reload', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.reload();
    const html = page.locator('html');
    await expect(html).toHaveAttribute('data-theme', 'light');
    const toggle = page.getByRole('button', { name: 'Dark theme' });
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await toggle.click();
    await expect(html).toHaveAttribute('data-theme', 'dark');
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await page.reload();
    await expect(html).toHaveAttribute('data-theme', 'dark');
    expect(await page.evaluate(() => localStorage.getItem('portfolio:theme'))).toBe('dark');
  });

  test('ignores an invalid stored theme value and falls back to the OS setting', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.evaluate(() => localStorage.setItem('portfolio:theme', '<script>alert(1)</script>'));
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });

  for (const scheme of ['light', 'dark'] as const) {
    test(`has no axe violations (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.reload();
      const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    });
  }
});

test.describe('hero, about and skills (PORT-12)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('hero shows the name, title, pitch and a GitHub link that opens in a new tab safely', async ({ page }) => {
    const hero = page.locator('section.hero');
    await expect(hero.getByRole('heading', { level: 1 })).toHaveText('Tamer Shamma');
    await expect(hero.locator('.hero-title')).toHaveText('Full Stack Developer (.NET & Angular)');
    await expect(hero.locator('.hero-pitch')).toHaveText(
      'I build clean, tested, deploy-ready web apps with .NET and Angular.',
    );
    const github = hero.getByRole('link', { name: /^GitHub/ });
    await expect(github).toHaveAttribute('href', 'https://github.com/tamer196');
    await expect(github).toHaveAttribute('target', '_blank');
    await expect(github).toHaveAttribute('rel', 'noopener');
  });

  test('about is first person and skills are grouped', async ({ page }) => {
    await expect(page.locator('#about .prose')).toContainText('I build full-stack web applications');
    const groups = page.locator('#skills .skill-group');
    await expect(groups.locator('h3')).toHaveText(['Backend', 'Frontend', 'Data', 'DevOps & testing']);
    await expect(groups.first().locator('.tags li')).toContainText(['.NET', 'ASP.NET Core']);
  });

  test('never uses a pronoun for the owner', async ({ page }) => {
    const text = (await page.locator('body').innerText()).toLowerCase();
    expect(text).not.toMatch(/\b(he|him|his|she|her|hers)\b/);
  });

  test('with every slot empty there is no photo, CV, email or LinkedIn anywhere', async ({ page }) => {
    await expect(page.locator('.hero-photo, section.hero img, footer img')).toHaveCount(0);
    await expect(page.locator('section.hero')).not.toHaveClass(/hero--photo/);
    await expect(page.locator('a[href^="mailto:"], a[href*="linkedin.com"], a[href^="/cv/"]')).toHaveCount(0);
    await expect(page.getByText(/linkedin|download cv|email/i)).toHaveCount(0);
    // Only the GitHub profile in the footer.
    await expect(page.getByRole('list', { name: 'Contact and profiles' }).getByRole('link')).toHaveText(['GitHub']);
  });

  test('hero without a photo still has its single-column layout, text first', async ({ page }) => {
    const box = await page.locator('.hero-text').boundingBox();
    expect(box?.width).toBeGreaterThan(200);
    await expect(page.getByRole('link', { name: 'View projects' })).toBeVisible();
  });
});
