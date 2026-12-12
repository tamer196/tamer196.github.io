#!/usr/bin/env node
// shared: spa-fallback v1.0.0 (tamer196/tamer196.github.io/shared)
// GitHub Pages serves 404.html for unknown paths; a copy of index.html lets the SPA router render deep links.
import { copyFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
if (!dir) {
  console.error('usage: node scripts/spa-fallback.mjs <build-dir>');
  process.exit(1);
}
copyFileSync(join(dir, 'index.html'), join(dir, '404.html'));
console.log(`spa-fallback: wrote ${join(dir, '404.html')}`);
