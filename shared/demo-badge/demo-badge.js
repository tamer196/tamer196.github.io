// shared: demo-badge v1.0.0 (tamer196/tamer196.github.io/shared)
// <demo-badge>: cross-links and the "Demo · sample data" badge (ADR-008, ADR-014, SEC-11). Spec: Demo Badge Spec (PORT-49).
// No dependencies, Shadow DOM. Styles go through a constructable stylesheet: no <style>, no style="" (no CSP allowance).
// Size budget (ADR-016): at most 4,608 bytes (4.5 KiB) gzipped at level 9 of the minified file; checked in demo-badge.test.js.
// The CSS is kept compact on purpose (the minifier does not touch template strings).
const KEY = 'demo-badge:collapsed';
const E = 'calc(12px + env(safe-area-inset-';
const CSS = `:host{all:initial;position:fixed;z-index:2147483000;bottom:${E}bottom,0px));left:${E}left,0px));max-width:calc(100vw - 24px - env(safe-area-inset-left,0px) - env(safe-area-inset-right,0px));font:14px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;color:var(--demo-badge-fg,var(--fg));--bg:#fff;--fg:#1f2328;--mu:#59636e;--bd:#d1d9e0;--ct:#818b98;--hv:#f2f4f7;--ac:#0b57d0;--sb:#fff1c7;--st:#6a4200;--sd:#b7791f;--rb:#e3edfd;--rt:#1a4594;--dg:#b3261e;--ds:#b3261e;--od:#fff;--sc:rgb(15 18 24/.5);--sh:0 1px 2px rgb(15 18 24/.1),0 8px 24px rgb(15 18 24/.16)}
:host([theme=dark]){color-scheme:dark;--bg:#1e232a;--fg:#e6edf3;--mu:#a2acb8;--bd:#3a424d;--ct:#7d8794;--hv:#2a3038;--ac:#86b7ff;--sb:#3b2f10;--st:#f6d47e;--sd:#e3b341;--rb:#162b4a;--rt:#b0ccff;--dg:#ff9b93;--ds:#f2706a;--od:#1a0b0a;--sc:rgb(0 0 0/.6);--sh:0 1px 2px rgb(0 0 0/.4),0 8px 24px rgb(0 0 0/.45)}
:host([placement$=end]){left:auto;right:${E}right,0px))}
:host([placement=top-end]){top:${E}top,0px));bottom:auto}
@media print{:host{display:none!important}}
*{box-sizing:border-box}
svg{width:18px;height:18px;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
:focus-visible{outline:3px solid var(--demo-badge-accent,var(--ac));outline-offset:2px}
.pill,.panel{background:var(--demo-badge-bg,var(--bg));color:var(--demo-badge-fg,var(--fg));border:1px solid var(--bd);box-shadow:var(--sh)}
.pill,.chip,.ib,a,.reset,.btn{display:flex;align-items:center;font:inherit;font-weight:600;cursor:pointer}
.pill{display:inline-flex;gap:8px;min-height:44px;max-width:100%;padding:0 14px 0 12px;border-radius:99px}
.pill:hover,.ib:hover,.reset:hover,.btn:hover,a:hover{background:var(--hv)}
[data-state=expanded] .pill,[data-state=collapsed] .panel{display:none}
.panel{width:18.5rem;max-width:100%;max-height:calc(100dvh - 24px);overflow:auto;border-radius:14px;padding:6px 6px 8px}
@media(prefers-reduced-motion:no-preference){.panel{animation:in .16s cubic-bezier(.2,.7,.2,1)}@keyframes in{from{opacity:0;transform:translateY(6px)}}}
.head{display:flex;align-items:center;gap:8px;padding-inline-start:8px;min-height:44px}
.title{font-weight:600;margin-inline-end:auto}
.chip{display:inline-flex;gap:6px;margin-inline-end:auto;padding:3px 10px;border-radius:99px;cursor:auto;white-space:nowrap;background:var(--sb);color:var(--st)}
.readonly{background:var(--rb);color:var(--rt)}
.dot{width:8px;height:8px;border-radius:50%;background:var(--sd);flex:none}
.ib{display:inline-grid;place-items:center;width:44px;height:44px;border:0;border-radius:8px;background:0 0;color:var(--mu)}
.ib:hover{color:var(--demo-badge-fg,var(--fg))}
.chev{color:var(--mu);margin-inline-start:2px}
p{margin:2px 8px 6px;color:var(--mu)}
hr{height:1px;margin:4px 8px;background:var(--bd);border:0}
ul{list-style:none;margin:0;padding:0}
a,.reset{gap:10px;width:100%;min-height:44px;padding:8px;border-radius:8px;color:var(--demo-badge-accent,var(--ac));font-weight:500;text-decoration:none;text-align:start}
a:hover{text-decoration:underline}
.reset{border:0;background:0 0;color:var(--dg)}
dialog{width:min(25rem,calc(100vw - 32px));padding:20px;border-radius:14px;border:1px solid var(--bd);box-shadow:var(--sh);background:var(--bg);color:var(--fg);font:inherit}
dialog::backdrop{background:var(--sc)}
h2{margin:0 0 8px;font-size:16px}
dialog p{margin:0 0 20px}
.acts{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px}
.btn{min-height:44px;padding:0 16px;border-radius:8px;border:1px solid var(--ct);background:0 0;color:var(--fg)}
.danger,.danger:hover{background:var(--ds);border-color:var(--ds);color:var(--od)}`;

// 24-grid stroke icons.
const ICON = {
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
  back: 'M19 12H5M11 6l-6 6 6 6',
  code: 'M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16',
  docs: 'M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5',
  demo: 'M5 3l14 9-14 9z',
  eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 11v6M12 7.5v.5',
  reset: 'M4 4v6h6M5.6 15a7 7 0 1 0 1.2-7.4L4 10',
};
const VARIANTS = {
  'sample-data': [
    'Demo · sample data',
    'Sample data only. Changes stay in this browser tab and are reset when the page reloads.',
  ],
  'read-only': [
    'Read-only demo',
    'A browse-only snapshot. Sign-in, cart and checkout need the full app, which runs with Docker (see the code).',
  ],
  links: ['About this demo'],
};
// [attribute, link text, icon]: the order of the rows.
const LINKS = [
  ['portfolio-url', 'Back to the portfolio', 'back'],
  ['code-url', 'Source code on GitHub', 'code'],
  ['demo-url', 'Live demo', 'demo'],
  ['docs-url', 'API docs', 'docs'],
];

const el = (tag, attrs, ...kids) => {
  const e = document.createElement(tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  e.append(...kids);
  return e;
};
const button = (cls, attrs, ...kids) => el('button', { class: cls, type: 'button', ...attrs }, ...kids);
const icon = (name, cls) => {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', ICON[name]);
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  if (cls) svg.setAttribute('class', cls);
  svg.append(path);
  return svg;
};
// SEC-11: only https: or same-origin URLs become links. Anything else is dropped with a warning (not an error).
const safeUrl = (value, name) => {
  try {
    const u = new URL(value, location.href);
    if (u.protocol === 'https:' || (u.origin !== 'null' && u.origin === location.origin)) return u.href;
  } catch {
    /* falls through to the warning */
  }
  console.warn(`<demo-badge>: ${name} must be https: or same-origin, link not shown`);
};
// System Design §15 rule 5: storage is untrusted input. Only "1" collapses; junk or an error means expanded.
const readCollapsed = () => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};

let sheet;
class DemoBadge extends HTMLElement {
  static observedAttributes = ['variant', 'reset', 'code-url', 'portfolio-url', 'docs-url', 'demo-url', 'placement'];
  #on = false;
  #collapsed = false;
  #mq = window.matchMedia?.('(prefers-color-scheme: dark)');
  #theme = () => {
    const t = document.documentElement.getAttribute('data-theme');
    this.setAttribute('theme', t === 'light' || t === 'dark' ? t : this.#mq?.matches ? 'dark' : 'light');
  };
  #watch = new MutationObserver(this.#theme);

  connectedCallback() {
    this.#on = true;
    this.#collapsed = readCollapsed();
    this.#theme();
    this.#watch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    this.#mq?.addEventListener('change', this.#theme);
    this.#render();
  }
  disconnectedCallback() {
    this.#on = false;
    this.#watch.disconnect();
    this.#mq?.removeEventListener('change', this.#theme);
  }
  attributeChangedCallback() {
    if (this.#on) this.#render();
  }

  #render() {
    const root = this.shadowRoot ?? this.attachShadow({ mode: 'open' });
    if (!('adoptedStyleSheets' in root)) return; // needs constructable stylesheets (Chrome 73, Firefox 101, Safari 16.4)
    if (!sheet) (sheet = new CSSStyleSheet()).replaceSync(CSS);
    root.adoptedStyleSheets = [sheet];

    const variant = VARIANTS[this.getAttribute('variant')] ? this.getAttribute('variant') : 'sample-data';
    const [label, text] = VARIANTS[variant];
    const sample = variant === 'sample-data';
    const lead = () => (sample ? el('span', { class: 'dot' }) : icon(variant === 'links' ? 'info' : 'eye'));

    const pill = button('pill', { 'aria-expanded': 'false', 'aria-controls': 'p' }, lead(), label, icon('up', 'chev'));
    const hide = button('ib', { 'aria-label': 'Hide demo details', 'aria-expanded': 'true', 'aria-controls': 'p' }, icon('down'));
    const head =
      variant === 'links'
        ? el('span', { class: 'title' }, 'A portfolio project by Tamer Shamma')
        : el('span', { class: sample ? 'chip' : 'chip readonly' }, lead(), label);
    const panel = el('div', { class: 'panel', id: 'p' }, el('div', { class: 'head' }, head, hide));
    if (text) panel.append(el('p', {}, text));

    const list = el('ul');
    for (const [attr, name, ic] of LINKS) {
      const raw = this.getAttribute(attr) || (attr === 'portfolio-url' ? 'https://tamer196.github.io/' : '');
      if (!raw && attr === 'code-url') console.warn('<demo-badge>: code-url is required');
      const href = raw && safeUrl(raw, attr);
      if (!href) continue;
      const a = el('a', {}, icon(ic), name);
      a.href = href;
      list.append(el('li', {}, a));
    }
    panel.append(list);

    const aside = el('aside', { 'aria-label': 'About this demo' }, pill, panel);
    const toggle = (collapsed) => {
      this.#collapsed = collapsed;
      aside.dataset.state = collapsed ? 'collapsed' : 'expanded';
      try {
        localStorage.setItem(KEY, collapsed ? '1' : '0');
      } catch {
        /* the state then lives for this page only */
      }
      (collapsed ? pill : hide).focus();
    };
    aside.dataset.state = this.#collapsed ? 'collapsed' : 'expanded';
    pill.onclick = () => toggle(false);
    hide.onclick = () => toggle(true);
    // A block body, never an expression: an `on*` handler that returns false cancels the event, which would block Tab.
    panel.onkeydown = (e) => {
      if (e.key === 'Escape') toggle(true);
    };

    if (sample && this.hasAttribute('reset')) {
      const reset = button('reset', { 'aria-haspopup': 'dialog' }, icon('reset'), 'Reset demo data');
      const cancel = el('button', { class: 'btn', value: 'cancel', autofocus: '' }, 'Cancel');
      const dialog = el(
        'dialog',
        { 'aria-labelledby': 't', 'aria-describedby': 'd' },
        el(
          'form',
          { method: 'dialog' },
          el('h2', { id: 't' }, 'Reset demo data?'),
          el('p', { id: 'd' }, 'This discards every change made in this session and restores the original sample data. The page reloads.'),
          el('div', { class: 'acts' }, cancel, el('button', { class: 'btn danger', value: 'reset' }, 'Reset data')),
        ),
      );
      reset.onclick = () => {
        dialog.returnValue = '';
        dialog.showModal();
        cancel.focus();
      };
      dialog.onclose = () => (dialog.returnValue === 'reset' ? location.reload() : reset.focus());
      panel.append(el('hr'), reset);
      aside.append(dialog);
    }
    root.replaceChildren(aside);
  }
}

if (!customElements.get('demo-badge')) customElements.define('demo-badge', DemoBadge);
