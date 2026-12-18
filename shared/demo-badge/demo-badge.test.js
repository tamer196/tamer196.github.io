// @vitest-environment jsdom
// shared: demo-badge v1.0.0 (tamer196/tamer196.github.io/shared)
// Unit tests of <demo-badge> (PORT-51). jsdom has no <dialog>.showModal and no layout, so the dialog is stubbed and sizes,
// contrast and print are checked on the stylesheet text. The real-browser behaviour (CSP, focus, sizes, axe) is covered
// by tests/e2e/demo-badge.spec.ts.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const KEY = 'demo-badge:collapsed';
const source = readFileSync(join(import.meta.dirname, 'demo-badge.js'), 'utf8');

// --- jsdom gaps -------------------------------------------------------------------------------------------------
// jsdom has constructable stylesheets and matchMedia. The stylesheet text is recorded because jsdom only exposes the
// parsed rules, and several checks read the source CSS.
const sheetText = new WeakMap();
const replaceSync = CSSStyleSheet.prototype.replaceSync;
CSSStyleSheet.prototype.replaceSync = function recordedReplaceSync(text) {
  sheetText.set(this, text);
  return replaceSync.call(this, text);
};
HTMLDialogElement.prototype.showModal = function showModal() {
  this.setAttribute('open', '');
};
HTMLDialogElement.prototype.close = function close(returnValue) {
  if (returnValue !== undefined) this.returnValue = returnValue;
  this.removeAttribute('open');
  this.dispatchEvent(new Event('close'));
};
const nativeMatchMedia = window.matchMedia;

await import('./demo-badge.js');

// --- helpers ----------------------------------------------------------------------------------------------------
const CODE = 'https://github.com/tamer196/x';
const mount = (attrs = {}) => {
  const badge = document.createElement('demo-badge');
  for (const [k, v] of Object.entries(attrs)) badge.setAttribute(k, v);
  document.body.append(badge);
  return badge;
};
const sr = (b) => b.shadowRoot;
const q = (b, sel) => sr(b).querySelector(sel);
const links = (b) => [...sr(b).querySelectorAll('a')].map((a) => [a.textContent, a.getAttribute('href')]);
const css = (b) => sheetText.get(sr(b).adoptedStyleSheets[0]);
const pill = (b) => q(b, '.pill');
const hide = (b) => q(b, '.ib');
const desc = (b) => q(b, '.panel > p');

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  document.body.replaceChildren();
  window.matchMedia = nativeMatchMedia;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// --- scenarios ----------------------------------------------------------------------------------------------------
describe('variants', () => {
  it('sample-data shows the status, the links and Reset', () => {
    const b = mount({ variant: 'sample-data', reset: '', 'code-url': CODE });
    expect(q(b, '.chip').textContent).toBe('Demo · sample data');
    expect(desc(b).textContent).toBe(
      'Sample data only. Changes stay in this browser tab and are reset when the page reloads.',
    );
    expect(links(b)).toEqual([
      ['Back to the portfolio', 'https://tamer196.github.io/'],
      ['Source code on GitHub', CODE],
    ]);
    expect(q(b, '.reset').textContent).toBe('Reset demo data');
  });

  it('sample-data is the default variant, and an unknown variant falls back to it', () => {
    expect(q(mount({ 'code-url': CODE }), '.chip').textContent).toBe('Demo · sample data');
    expect(q(mount({ variant: 'bogus', 'code-url': CODE }), '.chip').textContent).toBe('Demo · sample data');
  });

  it('read-only shows "Read-only demo" and no Reset, even with the reset attribute', () => {
    const b = mount({ variant: 'read-only', reset: '', 'code-url': CODE });
    expect(q(b, '.chip').textContent).toBe('Read-only demo');
    expect(desc(b).textContent).toContain('A browse-only snapshot.');
    expect(q(b, '.reset')).toBeNull();
    expect(q(b, 'dialog')).toBeNull();
  });

  it('no Reset button outside sample-data, and none without the reset attribute', () => {
    expect(q(mount({ variant: 'links', reset: '', 'code-url': CODE }), '.reset')).toBeNull();
    expect(q(mount({ variant: 'sample-data', 'code-url': CODE }), '.reset')).toBeNull();
  });

  it('links shows only the title and the links', () => {
    const b = mount({ variant: 'links', 'code-url': CODE });
    expect(q(b, '.title').textContent).toBe('A portfolio project by Tamer Shamma');
    expect(q(b, '.chip')).toBeNull();
    expect(desc(b)).toBeNull();
    expect(pill(b).textContent).toBe('About this demo');
    expect(links(b).map(([name]) => name)).toEqual(['Back to the portfolio', 'Source code on GitHub']);
  });

  it('docs-url and demo-url add "API docs" and "Live demo"', () => {
    const b = mount({
      variant: 'links',
      'code-url': CODE,
      'docs-url': 'https://tamer196.github.io/api/',
      'demo-url': 'https://tamer196.github.io/app/',
    });
    expect(links(b)).toEqual([
      ['Back to the portfolio', 'https://tamer196.github.io/'],
      ['Source code on GitHub', CODE],
      ['Live demo', 'https://tamer196.github.io/app/'],
      ['API docs', 'https://tamer196.github.io/api/'],
    ]);
  });

  it('the pill label follows the variant', () => {
    expect(pill(mount({ variant: 'sample-data' })).textContent).toBe('Demo · sample data');
    expect(pill(mount({ variant: 'read-only' })).textContent).toBe('Read-only demo');
  });

  it('re-renders when an attribute changes', () => {
    const b = mount({ variant: 'sample-data', 'code-url': CODE });
    b.setAttribute('variant', 'read-only');
    expect(q(b, '.chip').textContent).toBe('Read-only demo');
    b.removeAttribute('code-url');
    expect(links(b).map(([name]) => name)).toEqual(['Back to the portfolio']);
  });

  it('code-url is required: without it there is no code link and a warning', () => {
    const b = mount({ variant: 'links' });
    expect(links(b).map(([name]) => name)).toEqual(['Back to the portfolio']);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('code-url is required'));
  });

  it('is defined once: loading the module again does not throw', async () => {
    expect(customElements.get('demo-badge')).toBeDefined();
    vi.resetModules();
    await expect(import('./demo-badge.js?again')).resolves.toBeDefined();
  });
});

describe('reset', () => {
  const setup = () => {
    const b = mount({ variant: 'sample-data', reset: '', 'code-url': CODE });
    return { b, dialog: q(b, 'dialog'), reset: q(b, '.reset') };
  };

  it('has the confirm copy and a native dialog form', () => {
    const { dialog, reset } = setup();
    expect(reset.getAttribute('aria-haspopup')).toBe('dialog');
    expect(dialog.querySelector('h2').textContent).toBe('Reset demo data?');
    expect(dialog.querySelector('p').textContent).toBe(
      'This discards every change made in this session and restores the original sample data. The page reloads.',
    );
    expect(dialog.querySelector('form').getAttribute('method')).toBe('dialog');
    const [cancel, confirm] = dialog.querySelectorAll('button');
    expect([cancel.textContent, cancel.value, cancel.hasAttribute('autofocus')]).toEqual(['Cancel', 'cancel', true]);
    expect([confirm.textContent, confirm.value]).toEqual(['Reset data', 'reset']);
    expect(dialog.getAttribute('aria-labelledby')).toBe(dialog.querySelector('h2').id);
    expect(dialog.getAttribute('aria-describedby')).toBe(dialog.querySelector('p').id);
  });

  it('activating Reset opens the modal dialog with focus on Cancel', () => {
    const { b, dialog, reset } = setup();
    const show = vi.spyOn(dialog, 'showModal');
    reset.click();
    expect(show).toHaveBeenCalledOnce();
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(sr(b).activeElement).toBe(dialog.querySelector('button[value="cancel"]'));
  });

  it('cancelling returns focus to the Reset button and does not reload', () => {
    const { b, dialog, reset } = setup();
    const reload = stubReload();
    reset.click();
    dialog.close('cancel');
    expect(sr(b).activeElement).toBe(reset);
    expect(reload).not.toHaveBeenCalled();
  });

  it('closing with Esc (no return value) behaves like Cancel', () => {
    const { b, dialog, reset } = setup();
    reset.click();
    dialog.close();
    expect(sr(b).activeElement).toBe(reset);
  });

  // jsdom cannot navigate and window.location is not configurable, so the component's global `location` is stubbed.
  const stubReload = () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { href: window.location.href, origin: window.location.origin, reload });
    return reload;
  };

  it('confirming reloads the page', () => {
    const { dialog, reset } = setup();
    const reload = stubReload();
    reset.click();
    expect(reload).not.toHaveBeenCalled(); // not before the user confirms
    dialog.close('reset');
    expect(reload).toHaveBeenCalledOnce();
  });

  it('a stale "reset" return value does not reload the next time', () => {
    const { dialog, reset } = setup();
    const reload = stubReload();
    reset.click();
    dialog.close('reset');
    reload.mockClear();
    reset.click();
    expect(dialog.returnValue).toBe('');
    dialog.close('cancel');
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('collapse', () => {
  it('starts expanded, with the controls wired to the panel', () => {
    const b = mount({ 'code-url': CODE });
    expect(q(b, 'aside').dataset.state).toBe('expanded');
    expect(hide(b).getAttribute('aria-expanded')).toBe('true');
    expect(hide(b).getAttribute('aria-label')).toBe('Hide demo details');
    expect(hide(b).getAttribute('aria-controls')).toBe(q(b, '.panel').id);
  });

  it('collapses to the pill, persists "1", and moves focus to the pill', () => {
    const b = mount({ 'code-url': CODE });
    hide(b).click();
    expect(q(b, 'aside').dataset.state).toBe('collapsed');
    expect(pill(b).getAttribute('aria-expanded')).toBe('false');
    expect(pill(b).getAttribute('aria-controls')).toBe(q(b, '.panel').id);
    expect(localStorage.getItem(KEY)).toBe('1');
    expect(sr(b).activeElement).toBe(pill(b));
  });

  it('expands again, persists "0", and moves focus to the hide button', () => {
    const b = mount({ 'code-url': CODE });
    hide(b).click();
    pill(b).click();
    expect(q(b, 'aside').dataset.state).toBe('expanded');
    expect(localStorage.getItem(KEY)).toBe('0');
    expect(sr(b).activeElement).toBe(hide(b));
  });

  it('Esc inside the panel collapses it, other keys do not', () => {
    const b = mount({ 'code-url': CODE });
    q(b, 'a').dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    expect(q(b, 'aside').dataset.state).toBe('expanded');
    q(b, 'a').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(q(b, 'aside').dataset.state).toBe('collapsed');
  });

  it('never cancels a non-Escape keydown inside the panel (Tab, Enter, Space keep working)', () => {
    const b = mount({ 'code-url': CODE, reset: '', variant: 'sample-data' });
    for (const key of ['Tab', 'Enter', ' ', 'ArrowDown']) {
      for (const target of [hide(b), q(b, 'a'), q(b, '.panel')]) {
        const e = new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true });
        target.dispatchEvent(e);
        expect(e.defaultPrevented, `${key} on ${target.className || target.tagName}`).toBe(false);
      }
    }
    expect(q(b, 'aside').dataset.state).toBe('expanded');
  });

  it('is collapsed on load when "1" is stored, and page load does not move focus', () => {
    localStorage.setItem(KEY, '1');
    const b = mount({ 'code-url': CODE });
    expect(q(b, 'aside').dataset.state).toBe('collapsed');
    expect(sr(b).activeElement).toBeNull();
  });

  it('survives a reload (a new element reads the stored state)', () => {
    hide(mount({ 'code-url': CODE })).click();
    document.body.replaceChildren();
    expect(q(mount({ 'code-url': CODE }), 'aside').dataset.state).toBe('collapsed');
  });

  it.each(['0', '', 'true', 'yes', '2', '1 ', '<img src=x onerror=alert(1)>', 'null'])(
    'a stored value other than "1" ("%s") means expanded',
    (junk) => {
      localStorage.setItem(KEY, junk);
      expect(q(mount({ 'code-url': CODE }), 'aside').dataset.state).toBe('expanded');
    },
  );

  it('a storage error on read falls back to expanded', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    expect(q(mount({ 'code-url': CODE }), 'aside').dataset.state).toBe('expanded');
  });

  it('a storage error on write is ignored and the state still changes for this page', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    const b = mount({ 'code-url': CODE });
    expect(() => hide(b).click()).not.toThrow();
    expect(q(b, 'aside').dataset.state).toBe('collapsed');
  });

  it('keeps its state when an attribute re-renders it', () => {
    const b = mount({ 'code-url': CODE });
    hide(b).click();
    b.setAttribute('variant', 'links');
    expect(q(b, 'aside').dataset.state).toBe('collapsed');
  });
});

describe('styles and CSP (ADR-014, SEC-11)', () => {
  it('uses a constructable stylesheet, one shared by every instance', () => {
    const a = mount({ 'code-url': CODE });
    const b = mount({ variant: 'links', 'code-url': CODE });
    expect(sr(a).adoptedStyleSheets).toHaveLength(1);
    expect(sr(a).adoptedStyleSheets[0]).toBe(sr(b).adoptedStyleSheets[0]);
    expect(sr(a).adoptedStyleSheets[0].cssRules.length).toBeGreaterThan(20); // jsdom parsed it
    expect(css(a)).toContain(':host{');
  });

  it.each(['sample-data', 'read-only', 'links'])(
    '%s: no <style> element and no style attribute in the shadow root',
    (variant) => {
      const b = mount({ variant, reset: '', 'code-url': CODE, 'docs-url': 'https://tamer196.github.io/api/' });
      hide(b).click();
      pill(b).click();
      expect(sr(b).querySelector('style, link, [style]')).toBeNull();
      expect(b.hasAttribute('style')).toBe(false);
    },
  );

  it('the source never writes HTML, styles or inline handlers', () => {
    expect(source).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function/);
    expect(source).not.toMatch(/createElement\(['"]style['"]\)|\.style\.cssText|setAttribute\(['"]style['"]/);
    expect(source).not.toMatch(/\son[a-z]+=["']/i); // no inline handler attributes
  });

  it('makes no network requests', () => {
    expect(source).not.toMatch(/\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|\bimport\(|@import|url\(/);
    expect(source.replace('http://www.w3.org/2000/svg', '')).not.toMatch(/http:\/\//);
  });
});

describe('safe links (SEC-11)', () => {
  const unsafe = [
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'http://evil.example/',
    'ftp://example.com/',
    'vbscript:msgbox(1)',
    'https://',
    '//:',
  ];

  it.each(['code-url', 'docs-url', 'demo-url', 'portfolio-url'])(
    '%s: unsafe URLs render no link and only warn',
    (attr) => {
      const err = vi.spyOn(console, 'error').mockImplementation(() => {});
      for (const url of unsafe) {
        const b = mount({
          variant: 'links',
          'code-url': CODE,
          'docs-url': 'https://a.example/',
          'demo-url': 'https://b.example/',
          [attr]: url,
        });
        const hrefs = links(b).map(([, href]) => href);
        expect(hrefs.length, `${attr}=${url}`).toBe(3);
        expect(
          hrefs.every((h) => h.startsWith('https://')),
          `${attr}=${url}`,
        ).toBe(true);
        expect(hrefs, `${attr}=${url}`).not.toContain(url);
      }
      expect(console.warn).toHaveBeenCalledWith(expect.stringContaining(`${attr} must be https: or same-origin`));
      expect(err).not.toHaveBeenCalled();
    },
  );

  it('a javascript: code-url leaves no link at all for it', () => {
    const b = mount({ variant: 'links', 'code-url': 'javascript:alert(1)' });
    expect(links(b)).toEqual([['Back to the portfolio', 'https://tamer196.github.io/']]);
    expect(sr(b).querySelector('a[href^="javascript"]')).toBeNull();
  });

  it('accepts https: and same-origin URLs (relative ones resolve against the page)', () => {
    const b = mount({
      variant: 'links',
      'code-url': CODE,
      'docs-url': '/docs/',
      'demo-url': `${location.origin}/demo/`,
    });
    expect(links(b)).toEqual([
      ['Back to the portfolio', 'https://tamer196.github.io/'],
      ['Source code on GitHub', CODE],
      ['Live demo', `${location.origin}/demo/`],
      ['API docs', `${location.origin}/docs/`],
    ]);
  });

  it('a custom portfolio-url replaces the default', () => {
    const b = mount({ variant: 'links', 'code-url': CODE, 'portfolio-url': 'https://example.com/home' });
    expect(links(b)[0]).toEqual(['Back to the portfolio', 'https://example.com/home']);
  });

  it('markup in a URL attribute never becomes elements', () => {
    const b = mount({ variant: 'links', 'code-url': 'https://x.example/"><img src=x onerror=alert(1)>' });
    expect(sr(b).querySelector('img')).toBeNull();
    expect(sr(b).querySelectorAll('a')).toHaveLength(2);
  });
});

describe('theme', () => {
  const osDark = (matches) => {
    const listeners = new Set();
    const mq = {
      matches,
      addEventListener: (_, fn) => listeners.add(fn),
      removeEventListener: (_, fn) => listeners.delete(fn),
      fire(next) {
        mq.matches = next;
        for (const fn of listeners) fn();
      },
    };
    window.matchMedia = vi.fn(() => mq);
    return mq;
  };
  const tick = () => new Promise((resolve) => setTimeout(resolve));

  it('mirrors <html data-theme> onto the host and follows later changes', async () => {
    document.documentElement.dataset.theme = 'dark';
    const b = mount({ 'code-url': CODE });
    expect(b.getAttribute('theme')).toBe('dark');
    document.documentElement.dataset.theme = 'light';
    await tick();
    expect(b.getAttribute('theme')).toBe('light');
  });

  it('without data-theme it follows prefers-color-scheme, including changes', () => {
    const mq = osDark(true);
    const b = mount({ 'code-url': CODE });
    expect(b.getAttribute('theme')).toBe('dark');
    mq.fire(false);
    expect(b.getAttribute('theme')).toBe('light');
  });

  it('an unknown data-theme value is ignored (the OS setting applies)', () => {
    osDark(true);
    document.documentElement.dataset.theme = 'sepia';
    expect(mount({ 'code-url': CODE }).getAttribute('theme')).toBe('dark');
  });

  it('data-theme beats the OS setting', () => {
    osDark(true);
    document.documentElement.dataset.theme = 'light';
    expect(mount({ 'code-url': CODE }).getAttribute('theme')).toBe('light');
  });

  it('falls back to light where matchMedia does not exist', () => {
    window.matchMedia = undefined;
    expect(mount({ 'code-url': CODE }).getAttribute('theme')).toBe('light');
  });

  it('stops observing when removed', async () => {
    const mq = osDark(false);
    const b = mount({ 'code-url': CODE });
    b.remove();
    document.documentElement.dataset.theme = 'dark';
    mq.fire(true);
    await tick();
    expect(b.getAttribute('theme')).toBe('light');
  });

  it('observes again when it is added back', async () => {
    const b = mount({ 'code-url': CODE });
    b.remove();
    document.body.append(b);
    document.documentElement.dataset.theme = 'dark';
    await tick();
    expect(b.getAttribute('theme')).toBe('dark');
  });
});

describe('accessibility and isolation (markup and stylesheet)', () => {
  it('is an <aside> named "About this demo" in both states', () => {
    const b = mount({ 'code-url': CODE });
    const aside = q(b, 'aside');
    expect(aside.getAttribute('aria-label')).toBe('About this demo');
    hide(b).click();
    expect(q(b, 'aside')).toBe(aside);
    expect(sr(b).querySelectorAll('aside')).toHaveLength(1);
  });

  it('icons are decorative and every control has a name', () => {
    const b = mount({ reset: '', 'code-url': CODE });
    for (const svg of sr(b).querySelectorAll('svg')) expect(svg.getAttribute('aria-hidden')).toBe('true');
    for (const c of sr(b).querySelectorAll('button, a')) {
      expect((c.getAttribute('aria-label') ?? c.textContent).trim(), c.outerHTML).not.toBe('');
    }
  });

  it('every interactive row is at least 44 px', () => {
    const sheet = css(mount());
    for (const sel of ['.pill', '.ib', 'a,.reset', '.btn']) {
      const rule = sheet.split('\n').find((l) => l.startsWith(`${sel}{`));
      expect(rule, sel).toMatch(/(min-height|height):44px/);
    }
    expect(sheet).toMatch(/\.ib\{[^}]*width:44px/);
  });

  it('has a visible focus ring, no transitions under reduced motion, and is hidden in print', () => {
    const sheet = css(mount());
    expect(sheet).toMatch(/:focus-visible\{outline:3px solid/);
    expect(sheet).toMatch(/@media\(prefers-reduced-motion:no-preference\)\{\.panel\{animation:/);
    expect(sheet).not.toMatch(/transition:/);
    expect(sheet).toMatch(/@media print\{:host\{display:none!important\}\}/);
  });

  it('is isolated and uses only the three public tuning variables', () => {
    const b = mount({ 'code-url': CODE });
    const sheet = css(b);
    expect(b.shadowRoot.mode).toBe('open');
    expect(sheet).toMatch(/^:host\{all:initial;position:fixed;z-index:2147483000;/);
    expect(sheet).toContain('env(safe-area-inset-bottom');
    expect([...new Set(sheet.match(/--demo-badge-[a-z]+/g))].sort()).toEqual([
      '--demo-badge-accent',
      '--demo-badge-bg',
      '--demo-badge-fg',
    ]);
  });

  it('supports the three placements', () => {
    const sheet = css(mount());
    expect(sheet).toContain(':host([placement$=end]){left:auto;right:');
    expect(sheet).toContain(':host([placement=top-end]){top:');
  });

  describe('contrast (WCAG AA) in both themes', () => {
    const vars = (block) =>
      Object.fromEntries([...block.matchAll(/--([a-z]+):(#[0-9a-f]{3,6})/g)].map((m) => [m[1], m[2]]));
    const lum = (hex) => {
      const h = hex.length === 4 ? [...hex.slice(1)].map((c) => c + c).join('') : hex.slice(1);
      const [r, g, b] = [0, 2, 4]
        .map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
        .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (a, b) => {
      const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
      return (hi + 0.05) / (lo + 0.05);
    };
    const themes = () => {
      const sheet = css(mount());
      const light = vars(sheet.match(/^:host\{[^}]*\}/)[0]);
      const dark = { ...light, ...vars(sheet.match(/:host\(\[theme=dark\]\)\{[^}]*\}/)[0]) };
      return { light, dark };
    };
    // text on its background: body, muted, links, danger, chips, and the solid danger button
    const text = [
      ['fg', 'bg'],
      ['mu', 'bg'],
      ['mu', 'hv'],
      ['fg', 'hv'],
      ['ac', 'bg'],
      ['ac', 'hv'],
      ['dg', 'bg'],
      ['dg', 'hv'],
      ['st', 'sb'],
      ['rt', 'rb'],
      ['od', 'ds'],
    ];

    it.each(['light', 'dark'])('%s: every text pair is at least 4.5:1', (theme) => {
      const t = themes()[theme];
      for (const [fg, bg] of text) expect(ratio(t[fg], t[bg]), `${theme} ${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    });

    it.each(['light', 'dark'])('%s: control borders and the status dot are at least 3:1', (theme) => {
      const t = themes()[theme];
      expect(ratio(t.ct, t.bg), 'control border').toBeGreaterThanOrEqual(3);
      expect(ratio(t.sd, t.sb), 'status dot').toBeGreaterThanOrEqual(3);
    });
  });
});

describe('size budget (AC "Small and private")', () => {
  // ADR-016: the gate is the gzipped size (level 9) of the minified file. The raw minified size is only logged.
  const GZIPPED_MAX = 4608; // 4.5 KiB

  it('is at most 4.5 KiB gzipped (level 9) when minified', async () => {
    const { minifySync } = await import('rolldown/experimental');
    const { gzipSync } = await import('node:zlib');
    const min = minifySync('demo-badge.js', source, {
      module: true,
      compress: true,
      mangle: true,
      codegen: { removeWhitespace: true },
    });
    expect(min.errors).toEqual([]);
    const gzipped = gzipSync(min.code, { level: 9 }).length;
    console.info(`demo-badge size: ${Buffer.byteLength(min.code)} B minified, ${gzipped} B gzipped (limit ${GZIPPED_MAX})`);
    expect(gzipped, `gzipped: ${gzipped} B`).toBeLessThanOrEqual(GZIPPED_MAX);
  });

  it('is a plain ES module with the version header and no imports', () => {
    expect(source.split('\n')[0]).toBe('// shared: demo-badge v1.0.0 (tamer196/tamer196.github.io/shared)');
    expect(source).not.toMatch(/^\s*import\s/m);
  });
});
