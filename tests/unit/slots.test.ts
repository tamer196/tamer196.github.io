import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { beforeAll, describe, expect, it } from 'vitest';
import { parse, stringify } from 'yaml';
import Footer from '../../src/components/Footer.astro';
import Hero from '../../src/components/Hero.astro';
import portfolioYaml from '../../src/data/portfolio.yaml?raw';
import { resolveProfilePhoto } from '../../src/data/photo';
import { parsePortfolio } from '../../src/data/schema';

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const photoMeta = { src: '/_astro/tamer.hash.jpg', width: 480, height: 480, format: 'jpg' } as const;

const profileWith = (extra: Record<string, unknown> = {}) => {
  const doc: Doc = parse(portfolioYaml);
  Object.assign(doc.profile, extra);
  return parsePortfolio(stringify(doc)).profile;
};
const FILLED = {
  photo: 'tamer.jpg',
  photoAlt: 'Portrait of Tamer Shamma',
  cv: '/cv/tamer-shamma-cv.pdf',
  email: 'tamer@example.com',
  linkedin: 'https://www.linkedin.com/in/tamer-shamma',
};

let container: AstroContainer;
beforeAll(async () => {
  container = await AstroContainer.create();
});
const render = async (profile: ReturnType<typeof profileWith>, withPhoto = false) => ({
  hero: await container.renderToString(Hero, { props: { profile, photo: withPhoto ? photoMeta : undefined } }),
  footer: await container.renderToString(Footer, { props: { profile } }),
});

describe('Hero (FR-1)', () => {
  it('shows the name, the title, the pitch and a GitHub link that opens in a new tab with rel="noopener"', async () => {
    const { hero } = await render(profileWith());
    expect(hero).toContain('<h1 id="hero-title">Tamer Shamma</h1>');
    expect(hero).toContain('Full Stack Developer (.NET &amp; Angular)');
    expect(hero).toContain('I build clean, tested, deploy-ready web apps with .NET and Angular.');
    expect(hero).toMatch(/<a[^>]*href="https:\/\/github\.com\/tamer196"[^>]*target="_blank"[^>]*rel="noopener"/);
  });
});

describe('Empty personal slot stays hidden (FR-2, NFR-PRIV-3)', () => {
  it('renders no photo, CV, email or LinkedIn anywhere when the data file has none', async () => {
    const { hero, footer } = await render(profileWith());
    const html = `${hero}${footer}`;
    expect(hero).not.toContain('hero-photo');
    expect(hero).not.toContain('hero--photo');
    expect(html).not.toMatch(/<img/i);
    expect(html).not.toMatch(/CV|PDF/);
    expect(html).not.toMatch(/mailto:|Email/);
    expect(html).not.toMatch(/LinkedIn|linkedin\.com/i);
    expect(html).not.toMatch(/href="(#|)"/);
  });

  it.each([
    ['photo', { photo: 'tamer.jpg', photoAlt: 'Portrait of Tamer Shamma' }, /<img|hero-photo|hero--photo/],
    ['CV', { cv: '/cv/tamer-shamma-cv.pdf' }, /Download CV|\/cv\//],
    ['email', { email: 'tamer@example.com' }, /mailto:|Email/],
    ['LinkedIn', { linkedin: 'https://www.linkedin.com/in/tamer-shamma' }, /LinkedIn|linkedin\.com/],
  ] as const)('filling only %s shows it and nothing else', async (slot, value, marker) => {
    const { hero, footer } = await render(profileWith(value), slot === 'photo');
    expect(`${hero}${footer}`).toMatch(marker);
    const others = Object.entries({
      photo: /<img|hero-photo/,
      CV: /Download CV/,
      email: /mailto:/,
      LinkedIn: /LinkedIn/,
    }).filter(([name]) => name !== slot);
    for (const [name, re] of others) expect(`${hero}${footer}`, `${name} leaked`).not.toMatch(re);
  });
});

describe('Filling a slot is a data change only (FR-2)', () => {
  it('shows LinkedIn in the hero and the footer once the URL is in the data file', async () => {
    const { hero, footer } = await render(profileWith({ linkedin: FILLED.linkedin }));
    for (const html of [hero, footer]) expect(html).toContain(`href="${FILLED.linkedin}"`);
  });

  it('shows photo, CV, email and LinkedIn when all are filled', async () => {
    const { hero, footer } = await render(profileWith(FILLED), true);
    expect(hero).toContain('class="hero hero--photo"');
    expect(hero).toMatch(/<img[^>]*alt="Portrait of Tamer Shamma"/);
    expect(hero).toMatch(/loading="eager"/);
    expect(hero).toMatch(/fetchpriority="high"/);
    expect(hero).toMatch(/<a[^>]*href="\/cv\/tamer-shamma-cv\.pdf"[^>]*download/);
    expect(hero).toContain('Download CV');
    expect(hero).toContain('<span class="sr-only">(PDF)</span>');
    expect(footer).toContain('href="mailto:tamer@example.com"');
    expect(footer).toContain(`href="${FILLED.linkedin}"`);
  });
});

describe('Photo fallback', () => {
  it('keeps the single-column hero with its decorative background when no photo is set', async () => {
    const { hero } = await render(profileWith());
    expect(hero).toContain('class="hero"');
    expect(hero).toContain('hero-text');
    expect(hero).toContain('View projects');
  });
});

describe('resolveProfilePhoto', () => {
  const files = { '../assets/profile/tamer.jpg': { default: photoMeta } } as never;
  it('returns undefined for an empty slot', () => expect(resolveProfilePhoto(undefined, files)).toBeUndefined());
  it('finds the file in src/assets/profile', () => expect(resolveProfilePhoto('tamer.jpg', files)).toBe(photoMeta));
  it('fails the build when the file is missing', () => {
    expect(() => resolveProfilePhoto('nope.jpg', files)).toThrow(/profile\.photo "nope\.jpg" was not found/);
  });
});
