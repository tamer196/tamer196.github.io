/// <reference types="vitest/config" />
import { getViteConfig } from 'astro/config';

export default getViteConfig({
  test: {
    include: ['tests/unit/**/*.test.ts', 'shared/demo-badge/*.test.js'], // the badge tests carry a jsdom docblock
    coverage: {
      provider: 'v8',
      include: ['src/data/**/*.ts', 'src/pages/sitemap.xml.ts', 'shared/demo-badge/demo-badge.js'],
      thresholds: { lines: 60, statements: 60, functions: 60, branches: 60 },
    },
  },
});
