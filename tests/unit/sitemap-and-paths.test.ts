import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GET, PAGES } from '../../src/pages/sitemap.xml';
import { ALLOWED, findForbidden } from '../../scripts/check-reserved-paths.mjs';

describe('sitemap.xml', () => {
  it('lists the home page with an absolute URL and never the 404 page', async () => {
    const res = await (GET as (ctx: { site: URL }) => Response | Promise<Response>)({
      site: new URL('https://tamer196.github.io'),
    });
    const xml = await res.text();
    expect(res.headers.get('content-type')).toContain('application/xml');
    expect(xml).toContain('<loc>https://tamer196.github.io/</loc>');
    expect(xml).not.toContain('404');
    expect(PAGES).toEqual(['/']);
  });
});

describe('root-path reservation (System Design §5.10)', () => {
  const build = (names: string[]) => {
    const dir = mkdtempSync(join(tmpdir(), 'reserved-'));
    for (const n of names) {
      if (n.endsWith('/')) mkdirSync(join(dir, n));
      else writeFileSync(join(dir, n), 'x');
    }
    return dir;
  };

  it('accepts exactly the allowed top-level entries', () => {
    const dir = build(['index.html', '404.html', '_astro/', 'robots.txt', 'sitemap.xml', 'favicon.svg']);
    expect(findForbidden(dir)).toEqual([]);
  });

  it('rejects a folder that could shadow a project site such as /SnakeGame/', () => {
    const dir = build(['index.html', 'SnakeGame/', 'notes.txt']);
    expect(findForbidden(dir).sort()).toEqual(['SnakeGame', 'notes.txt']);
  });

  it('allows cv/ and projects/ for later tasks', () => {
    expect(ALLOWED.has('cv') && ALLOWED.has('projects')).toBe(true);
  });
});
