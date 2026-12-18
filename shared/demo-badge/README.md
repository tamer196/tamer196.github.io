<!-- shared: demo-badge v1.0.0 (tamer196/tamer196.github.io/shared) -->
# `<demo-badge>`: shared demo badge and cross-links

One framework-agnostic Web Component for every demo of the portfolio. It shows the FR-21 cross-links (back to the portfolio, source code, API docs, live demo) and, in demo-mode apps, the FR-16 "Demo · sample data" label with **Reset demo data**.

* **One file:** [`demo-badge.js`](demo-badge.js), an ES module with no dependencies, Shadow DOM, at most 4.5 KiB gzipped (level 9, ADR-016; the test also logs the raw minified size). Version in its first line (`shared: demo-badge v1.0.0`).
* **No CSP allowance needed** (ADR-014, SEC-11): styles are a constructable stylesheet (`shadowRoot.adoptedStyleSheets`). There is no `<style>` element and no `style=""` attribute, so no `style-src` hash or `'unsafe-inline'` is required on any stack. It makes no network requests and sets no cookies.
* **Design:** Paca Docs › 04 Design › *Demo Badge Spec*; reference states in [`design/prototype/demo-badge/`](../../design/prototype/demo-badge/index.html).
* **Not used by** Neon Serpent (links in its menus) and Signature Demo (links in the app's own header and footer, because a corner panel would cover the touch signing pad).

## Use it

Copy `demo-badge.js` into the demo's static assets (a copy per repo, ADR-004). Keep its header line so `git grep "shared:"` shows the copied version.

### Static HTML (API docs pages, BulkyBooks snapshot)

```html
<demo-badge variant="links" code-url="https://github.com/tamer196/EmployeeManagementAPI"
            demo-url="https://tamer196.github.io/employee-managment/"></demo-badge>
<script type="module" src="demo-badge.js"></script>
```

The CSP needs `script-src 'self'` only (the file is same-origin). Nothing else.

### Vite

Put the file in `public/demo-badge.js` and load it from `index.html` as above (a plain `<script type="module" src="demo-badge.js">` is served untouched). Or import it for its side effect:

```ts
import './demo-badge.js'; // registers <demo-badge> once
```

```html
<demo-badge variant="sample-data" reset code-url="https://github.com/tamer196/x"></demo-badge>
```

### Angular (wave 2)

Register the element in the demo-mode providers with a side-effect import, and allow the custom element in the component that renders it:

```ts
// src/app/demo/providers.ts
import '../../../public/demo-badge.js'; // or load it with <script type="module"> in index.html
```

```ts
@Component({
  selector: 'app-root',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <router-outlet />
    @if (demo) {
      <demo-badge variant="sample-data" reset code-url="https://github.com/tamer196/x" docs-url="https://tamer196.github.io/x-api/"></demo-badge>
    }
  `,
})
export class AppComponent { demo = environment.demo; }
```

Use `AppComponent` bindings only for the attributes below. Do not bind URLs from user input.

## Attributes

| Attribute | Values / default | Notes |
|---|---|---|
| `variant` | `sample-data` (default), `read-only`, `links` | Status "Demo · sample data", "Read-only demo", or none (title "A portfolio project by Tamer Shamma"). An unknown value uses `sample-data`. |
| `code-url` | URL, **required** | "Source code on GitHub". Without it the row is dropped and a warning is logged. |
| `portfolio-url` | default `https://tamer196.github.io/` | "Back to the portfolio". |
| `docs-url` | optional | "API docs". |
| `demo-url` | optional | "Live demo" (used on API docs pages). |
| `reset` | boolean | Shows **Reset demo data**, `sample-data` only. A native `<dialog>` asks for confirmation, then the page reloads (`location.reload()`); cancel or Esc returns focus to the button. |
| `placement` | `bottom-start` (default), `bottom-end`, `top-end` | Fixed corner. Keep that corner free of essential controls (for example a touch pad), or pick another one. |

Attributes are read on connect and again whenever they change.

**URLs (SEC-11).** `code-url`, `docs-url`, `demo-url` and `portfolio-url` are accepted only when `new URL(value, location.href)` is `https:` or same-origin. Anything else (`javascript:`, `data:`, `http:` to another site) renders no link and logs a `console.warn` (never `console.error`, so the E2E guard does not fail on bad markup). Links open in the same tab and are built with `createElement`, text nodes and `href`, never `innerHTML`.

## Behaviour

* **Collapse.** The hide button (or **Esc** inside the panel) shrinks the badge to a pill; the pill expands it again. Collapsing moves focus to the pill, expanding to the hide button; page load never moves focus. The state is stored in `localStorage["demo-badge:collapsed"]` (`"1"` collapsed, `"0"` expanded) and is shared on purpose by every demo on `tamer196.github.io`. The stored value is untrusted input: only `"1"` collapses, anything else or a storage error means expanded.
* **Theme.** The badge mirrors `<html data-theme="light|dark">` onto its own `theme` attribute with a `MutationObserver`. Without a valid `data-theme` it follows `prefers-color-scheme` (and its changes). Do not set `theme` yourself; the component owns it.
* **Accessibility.** The root is an `<aside aria-label="About this demo">` in both states. All targets are at least 44×44 px, focus is visible, text meets 4.5:1 in light and dark, transitions are off under `prefers-reduced-motion`, it works at 360 px and at 200% zoom (the panel scrolls inside), and it is hidden in print.
* **Isolation.** Shadow DOM plus `:host{all:initial}`: app CSS cannot restyle it. The panel is opaque, so it stays readable on any page.
* **Browsers.** Needs constructable stylesheets (Chrome/Edge 73, Firefox 101, Safari 16.4). Without them the badge renders nothing, rather than showing unstyled.

## Theming variables

The only public styling hooks (set them on `demo-badge` or an ancestor):

| Variable | Default (light / dark) | Used for |
|---|---|---|
| `--demo-badge-bg` | `#FFFFFF` / `#1E232A` | panel and pill background |
| `--demo-badge-fg` | `#1F2328` / `#E6EDF3` | text |
| `--demo-badge-accent` | `#0B57D0` / `#86B7FF` | link rows and the focus ring |

An app that sets them is responsible for at least 4.5:1 contrast of `fg` and `accent` on `bg` in **each** theme it supports. Status chips, muted text and the danger colour keep the neutral tokens.

## Tests

`demo-badge.test.js` (Vitest + jsdom) runs in the portfolio repo's CI with `npm run test:ci`. It stubs what jsdom lacks (`<dialog>.showModal`, `location.reload`) and checks sizes and contrast on the stylesheet text, because jsdom has no layout. `tests/e2e/demo-badge.spec.ts` runs the real component in Chromium under the strictest CSPs of Shared Patterns §14 (Astro, Angular) and checks that no `securitypolicyviolation` fires, plus focus, sizes and axe.

```bash
docker compose -f compose.test.yaml run --rm test      # lint, unit tests, build, e2e
```
