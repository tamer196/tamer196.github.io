# Design assets (PORT-49)

Design source for the portfolio site and the shared `<demo-badge>`. Not deployed: the site build (`src/`) copies what it needs.
Spec: Paca Docs › 04 Design (UX Spec — Portfolio, Demo Badge Spec).

| Path | What |
|---|---|
| `tokens.json` → `tokens.css` | Portfolio tokens (light/dark). PORT-11/14 copy `tokens.css` to `src/styles/tokens.css`. |
| `demo-badge-tokens.json` → `demo-badge-tokens.css` | Neutral badge tokens for PORT-51 (`.db-host` → `:host`). |
| `tools/build-tokens.mjs` | Generates the CSS and checks WCAG contrast: `node design/tools/build-tokens.mjs [file.json] [--check]` (no dependencies, Node ≥ 18). |
| `prototype/index.html` | Portfolio, real wave-1 state: no photo, GitHub only, 2 live cards (one with screenshot, one placeholder). |
| `prototype/slots-filled.html` | All personal slots filled (photo, CV, email, LinkedIn). Sample photo is a placeholder SVG. |
| `prototype/404.html` | Styled 404 page. |
| `prototype/demo-badge/` | All badge states + a live interactive badge (`demo-badge.css` = reference styles). |
| `og/og-image.png` | Open Graph image 1200×630 → copy to `public/og-image.png`. `og/og-image.html` is its source. |
| `prototype/assets/favicon.svg` | Favicon → `public/favicon.svg` (render a 180×180 PNG for `apple-touch-icon.png`). |

View locally (static, no build): serve this folder with any static server, e.g.
`docker run --rm -p 4500:80 -v "$PWD/design:/usr/share/nginx/html:ro" nginx:1.27-alpine` → http://localhost:4500/prototype/

Fonts: Inter and Space Grotesk (SIL OFL 1.1, from Fontsource), self-hosted in `prototype/fonts/` with their licences. Icons are original SVGs drawn for this project (no third-party icon set). The Neon Serpent screenshot is from the owner's `SnakeGame` repo.
