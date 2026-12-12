// @ts-check
import { defineConfig, fontProviders } from 'astro/config';

// Static output for GitHub Pages (System Design §5.1). Pages cannot set headers, so the Content
// Security Policy is emitted as a meta tag with hashed scripts and styles (ADR-014, §5.10).
export default defineConfig({
  site: 'https://tamer196.github.io',
  output: 'static',
  trailingSlash: 'ignore',
  build: { format: 'directory' },
  devToolbar: { enabled: false },
  server: { host: true, port: 4321 },
  security: {
    csp: {
      directives: [
        "default-src 'self'",
        "img-src 'self' data:",
        "font-src 'self'",
        "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'none'",
        "worker-src 'none'",
        "frame-src 'none'",
      ],
    },
  },
  fonts: [
    {
      provider: fontProviders.fontsource(),
      name: 'Space Grotesk',
      cssVariable: '--font-loaded-display',
      weights: ['300 700'],
      styles: ['normal'],
      subsets: ['latin'],
    },
    {
      provider: fontProviders.fontsource(),
      name: 'Inter',
      cssVariable: '--font-loaded-body',
      weights: ['100 900'],
      styles: ['normal'],
      subsets: ['latin'],
    },
  ],
});
