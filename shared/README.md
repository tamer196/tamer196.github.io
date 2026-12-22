# shared/ — reusable CI, Pages and Docker templates

This folder holds the **canonical, versioned templates** that every repository of this portfolio copies: the GitHub Actions workflows, the GitHub Pages emulation scripts, the static-site Docker files, Dependabot and pull-request templates, and the browser-security pieces (Content Security Policy guard, end-to-end guards, service-worker kill switch).

**It is not part of the website.** The deployed site is built from the portfolio sources only; nothing in `shared/` is uploaded to GitHub Pages.

**Current version:** see [`VERSION`](VERSION) (every template file also starts with a `shared: <name> v<version>` header line).

## Why it lives in this repo

Each project repo is meant to be readable on its own: a visitor opening `.github/workflows/ci.yml` in any of them sees the real pipeline, with job names that stay under the repo's control. GitHub's reusable workflows would hide that and rename required checks, and workflow templates do not work for personal accounts. So the templates are **copied** into each repo instead of being called across repos. They live here, in the repo that is already the portfolio's home, so no extra repository is needed. A change lands here first (pull request, reviewed, tested by this repo's CI), and the adopting repos are re-synced by small follow-up pull requests.

## Contents

| File | What it is |
|---|---|
| `workflows/ci-frontend.yml` | CI for a static front end: lint, tests, build, CSP and service-worker guard, audit, E2E on a Pages emulation, Trivy scans (repo and built image), deploy to GitHub Pages |
| `workflows/ci-dotnet.yml` | CI for a .NET API (wave 2): build, test, scan, API docs site, Pages deploy, publish to GHCR |
| `trivy-secret.yaml` | Extra Trivy secret rules for .NET config shapes the built-in rules miss |
| `scripts/pages-preview.mjs` | Zero-dependency server that behaves like GitHub Pages (base path, `/repo` → `/repo/` redirect, `404.html` with status 404) |
| `scripts/spa-fallback.mjs` | Copies `index.html` to `404.html` so SPA deep links survive a refresh on Pages |
| `e2e/guards.ts` | Playwright fixture that fails a test on console errors, third-party requests and CSP violations |
| `sw-kill-switch/sw.js` | Service-worker kill switch. **Never deployed** unless the runbook is used |
| `docker/static-site.Dockerfile`, `docker/nginx.conf.template` | Multi-stage static site image: non-root nginx on 8080, serves `BASE_PATH`, `404.html` with status 404 |
| `compose/compose.yaml`, `compose.test.yaml`, `compose.prod.yaml` | Development, test and production-like Compose templates |
| `dependabot.yml`, `pull_request_template.md` | Dependency update policy (monthly, grouped, 7-day cooldown) and the PR checklist |
| `demo-badge/demo-badge.js`, `README.md`, `demo-badge.test.js` | The `<demo-badge>` Web Component (cross-links, "Demo · sample data", Reset): one dependency-free ES module with its own version (`shared: demo-badge v1.0.0`), usage per stack and Vitest + jsdom tests. Copy the `.js` file into each demo's static assets (ADR-004). See [`demo-badge/README.md`](demo-badge/README.md) |
| `tests/` | Tests for the templates themselves. They run in this repo's CI and are **not** copied into other repos |

## How to adopt

### Static front end (portfolio, Neon Serpent, Signature Demo, later Angular front ends)

1. Copy `workflows/ci-frontend.yml` → `.github/workflows/ci.yml`. Edit only the `env:` block (`APP_DIR`, `BUILD_DIR`, `BASE_PATH`) and the first job's `name:` (`Front end (Angular)` for Angular repos, `Front end` otherwise).
2. Copy `trivy-secret.yaml` → the **repo root**.
3. Copy `scripts/pages-preview.mjs` (and `spa-fallback.mjs` for single-page apps) into `scripts/` next to your `package.json`. Copy `e2e/guards.ts` → `tests/e2e/guards.ts` and import `test`/`expect` from it in every E2E spec.
4. Provide these npm scripts in `package.json`:

   | Script | Must do |
   |---|---|
   | `lint` | Linter and formatter check; exit ≠ 0 on problems |
   | `test:ci` | Unit tests, headless, single run, with a coverage threshold |
   | `build:pages` | Build exactly the Pages artifact into `BUILD_DIR`, for `BASE_PATH`. Angular: `ng build -c production,pages && node scripts/spa-fallback.mjs <BUILD_DIR>` |
   | `e2e` | Playwright smoke against `pages-preview` serving `BUILD_DIR` at `BASE_PATH`, with the guards |
   | `lighthouse` | Portfolio only |

   **Runner and Playwright.** `ubuntu-latest` is Ubuntu 26.04. Playwright **1.61 or newer** supports it (it ships the 26.04 dependency list; 1.56 to 1.60 do not, and `npx playwright install --with-deps` fails). If the repo's `@playwright/test` is older than 1.61, set `runs-on: ubuntu-24.04` on the Front end job (and on any other job that installs Playwright browsers) until you upgrade.

   **App in a subfolder** (SnakeGame: `web/`). Set `APP_DIR` in `ci.yml`, and keep the `Dockerfile`, `docker/nginx.conf.template` and `.dockerignore` **inside that folder**: the Docker build context is the app folder, not the repo root (`docker build web`, and `context: ./web` in the Compose files). The Security job already builds with `"$APP_DIR"` as the context; the Trivy `fs` scan still runs on the repo root.

   **Image base.** Both base images are written inline in the `FROM` lines, not as `ARG` defaults, because Dependabot's docker ecosystem only reads literal `FROM image:tag` lines: it proposes new `node` and `nginx-unprivileged` tags monthly (7-day cooldown), and the Trivy image scan catches anything published in between. The `Dockerfile` removes the unused nginx modules and runs `apk upgrade --no-cache` as root, which refreshes the Alpine libraries but **not nginx**: nginx stays pinned by the base tag. Keep the explicit `USER 101` after it (Trivy rule DS-0002, HIGH).

5. Put a **meta CSP** on every HTML page, using the policy for your stack (next section). The CI guard fails the build if a page has no CSP, no `worker-src`, contains `'unsafe-eval'`, or registers a service worker.
6. Add `.nvmrc` containing `24` and install with `npm ci --ignore-scripts`, also locally. If one package truly needs its install script, run `npm rebuild <package>` for that package only and say so in the PR.
7. Copy `docker/static-site.Dockerfile` → `Dockerfile`, `docker/nginx.conf.template` → `docker/nginx.conf.template`, and the three files from `compose/`. Set the build args and the host port. Your `.dockerignore` must contain `.git`, `.env`, `node_modules`, `dist`, `.angular`, `.astro`, `playwright-report` and `test-results`.
8. Copy `dependabot.yml` → `.github/dependabot.yml` (keep the ecosystems you use, point the npm `directory` at the folder with `package.json`) and `pull_request_template.md` → `.github/pull_request_template.md`.
9. Browser storage: prefix every key with the repo name, read stored values through an allow-list inside `try/catch`, and never store user input. All sites share the origin `tamer196.github.io`.
10. Check locally: `npm run lint && npm run test:ci && npm run build:pages && npm run e2e`, then `docker compose -f compose.prod.yaml up --build` and open `http://localhost:<port><BASE_PATH>`.

### .NET backend (wave 2)

Copy `workflows/ci-dotnet.yml` → `.github/workflows/ci.yml`, edit its `env:` block (`SOLUTION`, `DOCKERFILE`, `IMAGE`) and copy `trivy-secret.yaml` to the repo root. Dependabot uses the commented `nuget` entry of `dependabot.yml`. The remaining wave-2 pieces (API docs site, fail-closed configuration, demo-user seeding) are added to this folder later.

### Keep the version header

Every copied file keeps its `shared: <name> vX.Y.Z (tamer196/tamer196.github.io/shared)` line. To see which version a repo copied, run `git grep "shared:"` in it. Rules for changing the templates:

* Patch: a fix that adopters should copy. Minor: an optional addition. Major: a breaking change to the contract (scripts, job names, attributes); it needs an architecture decision record.
* Bump `VERSION` and the file headers in the same pull request.

## Workflow-hardening rules (apply to every workflow in every repo)

* Never use `pull_request_target` or `workflow_run` together with a checkout of pull-request code.
* Never interpolate `${{ github.event.* }}` or `${{ github.head_ref }}` into `run:`; pass such values through `env:`.
* Pin every action to a full commit SHA that you verified is on the upstream tag (`gh api repos/<owner>/<action>/git/ref/tags/<tag>`), with a `# vX.Y.Z` comment.
* Every `actions/checkout` sets `persist-credentials: false`.
* Every install uses `npm ci --ignore-scripts`.
* Every Trivy `fs` call passes `--secret-config trivy-secret.yaml`.

## Content Security Policy per stack

All sites live on one origin, so **every HTML page carries a meta CSP** as the first element in `<head>` after `<meta charset>`. No site registers a service worker, uses cookies or analytics, or makes third-party requests. How each stack emits the policy:

**Astro (portfolio).** Use Astro's `security.csp` and check in the pull request that the emitted `script-src` and `style-src` contain only hashes and `'self'`, never `'unsafe-inline'` or `'unsafe-eval'`.

```js
// astro.config.mjs (excerpt)
export default defineConfig({
  site: 'https://tamer196.github.io',
  output: 'static',
  security: {
    csp: {
      directives: [
        "default-src 'self'", "img-src 'self' data:", "font-src 'self'", "connect-src 'self'",
        "object-src 'none'", "base-uri 'self'", "form-action 'none'", "worker-src 'none'", "frame-src 'none'",
      ],
    },
  },
});
```

**Angular.** Keep `security.autoCsp: true` in the `production` configuration **and** add a second meta tag in `src/index.html`, right after `<meta charset>`. The browser enforces both, so the effective script policy is the hashed one from `autoCsp`. `style-src 'unsafe-inline'` is needed for Angular component styles (an accepted risk). Use `form-action 'none'` if the app has no forms.

```html
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'">
```

**Vite + PixiJS (Neon Serpent), Pages build only.** Inject the policy only in `--mode pages` so the desktop and mobile builds stay untouched, and `import 'pixi.js/unsafe-eval'` once at start so Pixi never needs `'unsafe-eval'`. `head-prepend` puts the tag at the very top of `<head>`.

```ts
// vite.config.ts (excerpt)
const PAGES_CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' blob:; connect-src 'self' data: blob:; worker-src blob:; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'none'";

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [
    {
      name: 'pages-csp',
      transformIndexHtml: () =>
        mode === 'pages'
          ? [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: PAGES_CSP }, injectTo: 'head-prepend' }]
          : [],
    },
  ],
}));
```

`blob:` in `worker-src` allows dedicated workers built from blobs (Pixi, Redoc). It does **not** allow service workers, which need a same-origin script URL.

## Service-worker kill switch

If a service worker was ever registered on this origin, deploy `sw-kill-switch/sw.js` at the **same path** as that worker and keep it there for at least 90 days. The step-by-step runbook is kept with the release documentation.
