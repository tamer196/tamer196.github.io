import { describe, expect, it } from 'vitest';
import { parse, stringify } from 'yaml';
import portfolioYaml from '../../src/data/portfolio.yaml?raw';
import { codeLinkLabel, codeLinkName, parsePortfolio } from '../../src/data/schema';

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const base = (): Doc => parse(portfolioYaml);
const load = (doc: Doc) => parsePortfolio(stringify(doc));
const failsWith = (doc: Doc, text: string | RegExp) => expect(() => load(doc)).toThrow(text);

describe('portfolio.yaml (the real data file)', () => {
  const data = parsePortfolio(portfolioYaml);

  it('is valid and lists the eight projects in order', () => {
    expect(data.projects).toHaveLength(8);
    expect(data.projects.map((p) => p.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('keeps the optional personal slots empty (hidden) in wave 1', () => {
    expect(data.profile.photo).toBeUndefined();
    expect(data.profile.photoAlt).toBeUndefined();
    expect(data.profile.cv).toBeUndefined();
    expect(data.profile.email).toBeUndefined();
    expect(data.profile.linkedin).toBeUndefined();
  });

  it('uses the meta description from UX Spec §5.7', () => {
    expect(data.meta.description).toBe(
      'Tamer Shamma, Full Stack Developer (.NET & Angular). Eight projects that run live in the browser as each one ships, with the code one click away.',
    );
    expect(data.meta.ogDescription).toBe(
      'Eight projects that run live in the browser as each one ships, with the code one click away.',
    );
  });

  // Admin go-live condition (PORT-11): public copy must be true at every release.
  it('does not claim that all projects run live while a card says "Coming soon"', () => {
    const someComingSoon = data.projects.some((p) => p.status === 'coming-soon');
    const sentences = [data.about, data.meta.description, data.meta.ogDescription]
      .flatMap((t) => t.split(/(?<=[.!?])\s+/))
      .filter((s) => /\blive\b/i.test(s));
    expect(sentences.length).toBeGreaterThan(0);
    if (someComingSoon) {
      for (const s of sentences) {
        // A claim about "live" is only allowed when it is tied to shipping ("as it ships", "as each one ships").
        expect(s, `unconditional live claim: "${s}"`).toMatch(/\bas (it|each one) ships\b/i);
        expect(s, `"all/every" live claim: "${s}"`).not.toMatch(
          /\b(all|every)\b[^.]*\b(are|is|run|runs)\b[^.]*\blive\b/i,
        );
      }
    }
  });
});

describe('validation rules (System Design §5.4)', () => {
  it('rule 1: required fields must be present and non-empty', () => {
    const d = base();
    d.profile.name = '  ';
    failsWith(d, /profile\.name/);
    const d2 = base();
    delete d2.about;
    failsWith(d2, /about/);
  });

  it('rule 1: empty optional fields (null, missing, "") mean hidden', () => {
    const d = base();
    d.profile.cv = null;
    d.profile.email = '';
    delete d.profile.linkedin;
    const p = load(d).profile;
    expect([p.cv, p.email, p.linkedin]).toEqual([undefined, undefined, undefined]);
  });

  it('rule 2: ids are unique kebab-case and order is unique', () => {
    const d = base();
    d.projects[1].id = d.projects[0].id;
    failsWith(d, 'project ids must be unique');
    const d2 = base();
    d2.projects[1].order = d2.projects[0].order;
    failsWith(d2, 'order values must be unique');
    const d3 = base();
    d3.projects[0].id = 'Neon_Serpent';
    failsWith(d3, 'kebab-case');
  });

  it('rule 3: status live requires demo, and demo must be on tamer196.github.io', () => {
    const d = base();
    d.projects[0].status = 'live';
    d.projects[0].demo = null;
    failsWith(d, 'a live project needs a demo URL');
    const d2 = base();
    d2.projects[0].demo = 'https://example.com/demo/';
    failsWith(d2, 'must start with https://tamer196.github.io/');
  });

  it('rule 3: a coming-soon card may carry a demo URL', () => {
    expect(() => load(base())).not.toThrow();
  });

  it('rule 4: repo URLs must be on github.com/tamer196, 1 or 2 per card, labels unique', () => {
    const d = base();
    d.projects[0].repos[0].url = 'https://github.com/someone-else/repo';
    failsWith(d, 'must start with https://github.com/tamer196/');
    const d2 = base();
    d2.projects[0].repos = [];
    failsWith(d2, /repos/);
    const d3 = base();
    d3.projects[2].repos[1].label = d3.projects[2].repos[0].label;
    failsWith(d3, 'repo labels must be unique');
    const d4 = base();
    d4.projects[0].repos = [1, 2, 3].map((n) => ({ label: 'Code', url: `https://github.com/tamer196/r${n}` }));
    failsWith(d4, /repos/);
  });

  it('rule 6: email, LinkedIn and CV paths are checked', () => {
    const d = base();
    d.profile.email = 'not-an-email';
    failsWith(d, /profile\.email/);
    const d2 = base();
    d2.profile.linkedin = 'https://example.com/in/x';
    failsWith(d2, 'must start with https://www.linkedin.com/');
    const d3 = base();
    d3.profile.cv = 'cv/file.pdf';
    failsWith(d3, 'must start with /cv/');
    const d4 = base();
    Object.assign(d4.profile, { email: 'a@b.dev', linkedin: 'https://www.linkedin.com/in/x', cv: '/cv/x.pdf' });
    expect(load(d4).profile.email).toBe('a@b.dev');
  });

  it('rule 5: photo needs alt text and must be an image file name', () => {
    const d = base();
    d.profile.photo = 'tamer.jpg';
    failsWith(d, 'photoAlt is required when photo is set');
    const d2 = base();
    Object.assign(d2.profile, { photo: '../secret.txt', photoAlt: 'x' });
    failsWith(d2, /profile\.photo/);
    const d3 = base();
    Object.assign(d3.profile, { photo: 'tamer.jpg', photoAlt: 'Portrait of Tamer Shamma' });
    expect(load(d3).profile.photo).toBe('tamer.jpg');
  });

  it('rule 7: any number of cards is allowed (the "8 cards" rule is content, checked by E2E)', () => {
    const d = base();
    d.projects = d.projects.slice(0, 2);
    expect(load(d).projects).toHaveLength(2);
  });

  it('sorts cards by order, not by their position in the file', () => {
    const d = base();
    d.projects.reverse();
    expect(load(d).projects.map((p) => p.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('lists every broken rule with its path in one error message', () => {
    const d = base();
    d.profile.name = '';
    d.projects[0].id = 'BAD';
    expect(() => load(d)).toThrow(/profile\.name[\s\S]*projects\.0\.id/);
  });
});

describe('accessible link names (UX Spec §5.4)', () => {
  it('uses "Code" for a single repo', () => {
    expect(codeLinkLabel('Code', 1)).toBe('Code');
    expect(codeLinkName('Code', 1, 'Neon Serpent')).toBe('Code: Neon Serpent');
  });
  it('uses "API code" and "Front-end code" for a pair', () => {
    expect(codeLinkLabel('API', 2)).toBe('API code');
    expect(codeLinkLabel('Front end', 2)).toBe('Front-end code');
    expect(codeLinkName('Front end', 2, 'Bulky (Angular)')).toBe('Front-end code: Bulky (Angular)');
  });
});
