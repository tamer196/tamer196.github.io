#!/usr/bin/env node
// Root-path reservation rule (System Design §5.10): the portfolio is served at the root of the shared origin
// tamer196.github.io, where every other repo owns /<repo>/. The build must not emit a top-level entry that
// could shadow a project site, so only the names below are allowed.
// Usage: node scripts/check-reserved-paths.mjs [build dir]   (default: dist)
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const ALLOWED = new Set([
  'index.html',
  '404.html',
  '_astro',
  'robots.txt',
  'sitemap.xml',
  'favicon.svg',
  'apple-touch-icon.png',
  'og-image.png',
  'cv',
  'projects',
]);

/** Returns the top-level entries of `dir` that are not on the allow-list. */
export function findForbidden(dir) {
  return readdirSync(dir).filter((name) => !ALLOWED.has(name));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = resolve(process.argv[2] ?? 'dist');
  let bad;
  try {
    bad = findForbidden(dir);
  } catch {
    console.error(`check-reserved-paths: cannot read build folder "${dir}"`);
    process.exit(1);
  }
  if (bad.length > 0) {
    console.error(`check-reserved-paths: unexpected top-level entries in ${dir}: ${bad.join(', ')}`);
    console.error('They could shadow a project site at /<repo>/. Allowed: ' + [...ALLOWED].join(', '));
    process.exit(1);
  }
  console.log(`check-reserved-paths: OK (${dir})`);
}
