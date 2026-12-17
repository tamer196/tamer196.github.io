# tamer196.github.io

Developer portfolio of Tamer Shamma, live at **<https://tamer196.github.io>**.

A static site built with [Astro](https://astro.build) and deployed to GitHub Pages on every push to `main`. It lists the owner's projects as cards (screenshot, one-line pitch, stack tags, **Live demo** and **Code** links). A card says **Coming soon** until its live demo is on GitHub Pages.

This repository also holds the canonical, versioned CI / Pages / Docker templates that every project repo copies: see [`shared/`](shared/README.md). They are not part of the website.

## Features

- One page (`/`) with Hero, About, Skills and Projects, plus a styled `404.html`.
- No trackers: no cookies, no analytics, no third-party requests. A hash-based Content Security Policy (`default-src 'self'`) enforces it in the browser.
- Light and dark theme (stored under `portfolio:theme`), keyboard friendly, WCAG 2.2 AA checked by axe-core in the E2E tests.
- Self-hosted fonts (Space Grotesk and Inter), SVG favicon, Open Graph / Twitter image, `robots.txt`, `sitemap.xml`.
- All content comes from one data file, [`src/data/portfolio.yaml`](src/data/portfolio.yaml). The build fails with a clear message if a rule is broken (for example a `live` card without a demo URL).

## Tech stack

Astro 7 (`output: 'static'`), TypeScript 6 (strict), Zod validation, Vitest (unit), Playwright + axe-core (E2E), ESLint + Prettier, Docker (Node 24 build, non-root nginx runtime), GitHub Actions.

## Run it (Docker first)

Astro 7 needs Node 24 (or ≥ 22.23.4), so run everything through Docker.

| Goal                                     | Command                                             | Open                       |
| ---------------------------------------- | --------------------------------------------------- | -------------------------- |
| Dev server with hot reload               | `docker compose up`                                 | <http://localhost:3000/>   |
| Production-like site (nginx, like Pages) | `docker compose -f compose.prod.yaml up --build`    | <http://localhost:3000/>   |
| Lint, unit tests, build and E2E          | `docker compose -f compose.test.yaml run --rm test` | exits with the test result |

Change the host port with `WEB_PORT` (see `.env.example`). Stop a stack with `docker compose [-f <file>] down`.

### Without Docker (Node 24)

```bash
npm ci --ignore-scripts
npm start             # dev server on http://localhost:4321
npm run lint          # prettier, eslint, astro check
npm run test:ci       # unit tests with a coverage threshold
npm run build:pages   # build into dist/ and check the reserved root paths
npm run e2e           # Playwright against dist/ through the GitHub Pages emulation
```

## Editing the content

Edit [`src/data/portfolio.yaml`](src/data/portfolio.yaml) only. Empty optional values (`cv`, `email`, `linkedin`) are hidden. When a project's demo is live, set its `status` to `live` in the same pull request that ships the demo; keep the About text and meta description true at every release (never claim that all projects run live while a card says **Coming soon**).

Project cards: each `projects` entry takes an optional `screenshot` (file name in `src/assets/projects/`, 16:10, source 1600x1000, as JPG, PNG, WebP or AVIF) with a required `screenshotAlt`. The build makes AVIF and WebP at 480, 800 and 1200 px. Without a screenshot the card shows a designed placeholder with the title. A missing or non-16:10 file fails the build. To add a card, add an entry with the next free `order`; to switch one, set `status: live` (needs `demo`, a `https://tamer196.github.io/<repo>/` URL). No code change is needed.

## Deployment and root paths

`.github/workflows/ci.yml` builds, lints, tests and scans on every pull request. On a push to `main` it also deploys with `actions/configure-pages`, `actions/upload-pages-artifact` and `actions/deploy-pages`; a failing build blocks the deploy.

This site owns the **root** of `tamer196.github.io`. Every project repo owns its own `/<repo>/`, so the build must never emit a top-level file or folder named like a repository. `scripts/check-reserved-paths.mjs` runs after the build and fails on anything outside an allow-list (`index.html`, `404.html`, `_astro/`, `robots.txt`, `sitemap.xml`, `favicon.svg`, `apple-touch-icon.png`, `og-image.png`, `cv/`, `projects/`). The root `404.html` only answers paths no project site owns, so it cannot hide a project site.

## Quality bar (PORT-14)

- **Theme**: first visit follows the OS (`prefers-color-scheme`); a pre-paint script in `<head>` sets `data-theme` so there is no flash. The toggle stores only `light` or `dark` under `portfolio:theme` in `localStorage` (read through an allow-list; no cookies, nothing is written until the visitor chooses).
- **Accessibility**: WCAG 2.2 AA. Contrast is verified by `node design/tools/build-tokens.mjs --check`; axe-core, keyboard-path, focus-ring, reduced-motion and 44 px target checks run in `tests/e2e/quality.spec.ts` at 360 to 1920 px in both themes.
- **Lighthouse**: Performance, Accessibility, Best Practices and SEO must each score at least 90, in mobile and desktop mode (median of 5 runs, `lighthouserc.mobile.json` and `lighthouserc.desktop.json`). CI runs it after the E2E step, so a regression fails the pull request. Locally, after `npm run build:pages`:

  ```bash
  npm run lighthouse   # reports land in .lighthouseci/ (git-ignored)
  # In Docker (the Playwright image ships Chromium):
  docker compose -f compose.test.yaml run --rm test sh -c "npm ci --ignore-scripts && npm run build:pages && npm run lighthouse"
  ```

## Credits

Fonts: [Space Grotesk](https://github.com/floriankarsten/space-grotesk) and [Inter](https://rsms.me/inter/), both SIL Open Font License 1.1, delivered through [Fontsource](https://fontsource.org). Icons are original SVGs drawn for this project.
