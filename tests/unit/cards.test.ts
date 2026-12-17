import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { beforeAll, describe, expect, it } from 'vitest';
import { parse, stringify } from 'yaml';
import ProjectCard from '../../src/components/ProjectCard.astro';
import Projects from '../../src/components/Projects.astro';
import portfolioYaml from '../../src/data/portfolio.yaml?raw';
import { resolveProjectScreenshot } from '../../src/data/screenshots';
import { parsePortfolio } from '../../src/data/schema';

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const shot = { src: '/_astro/neon.hash.png', width: 1600, height: 1000, format: 'png' } as const;

/** The real data file, optionally edited the way a developer would edit it (data only, no code change). */
const projectsWith = (edit: (doc: Doc) => void = () => {}) => {
  const doc: Doc = parse(portfolioYaml);
  // Start from a fixed baseline so the tests do not depend on which cards the data file has switched to live (PORT-19).
  for (const p of doc.projects) {
    p.status = 'coming-soon';
    delete p.screenshot;
    delete p.screenshotAlt;
  }
  edit(doc);
  return parsePortfolio(stringify(doc)).projects;
};
const byId = (projects: ReturnType<typeof projectsWith>, id: string) => projects.find((p) => p.id === id)!;

let container: AstroContainer;
beforeAll(async () => {
  container = await AstroContainer.create();
});
const card = (project: ReturnType<typeof projectsWith>[number], screenshot?: typeof shot) =>
  container.renderToString(ProjectCard, { props: { project, screenshot } });

describe('Eight cards', () => {
  it('renders one card per entry, each with a title, a pitch and stack tags', async () => {
    const html = await container.renderToString(Projects, { props: { projects: projectsWith() } });
    expect(html.match(/<article class="card"/g)).toHaveLength(8);
    for (const title of [
      'Neon Serpent',
      'Signature Demo',
      'Employee Management',
      'Bulky (Angular)',
      'BookStore (ABP)',
      'BulkyBooks (MVC)',
      'ReportingTool',
      'EShop Microservices',
    ]) {
      expect(html).toContain(title);
    }
    expect(html.match(/aria-label="Tech stack"/g)).toHaveLength(8);
    expect(html.match(/class="card-pitch"/g)).toHaveLength(8);
  });

  it('shows the designed placeholder (no image request) when there is no screenshot', async () => {
    const html = await card(byId(projectsWith(), 'signature-demo'));
    expect(html).toContain('card-media--placeholder');
    expect(html).toMatch(/card-media--placeholder" aria-hidden="true"/);
    expect(html).not.toMatch(/<img|<picture/);
  });

  it('shows the screenshot as AVIF + WebP in 16:10 with alt text when the data file names one', async () => {
    const project = byId(
      projectsWith((d) =>
        Object.assign(d.projects[0], { screenshot: 'neon.png', screenshotAlt: 'Neon Serpent title screen' }),
      ),
      'neon-serpent',
    );
    const html = await card(project, shot);
    expect(html).not.toContain('card-media--placeholder');
    expect(html).toContain('<picture');
    expect(html).toMatch(/type="image\/avif"/);
    expect(html).toMatch(/type="image\/webp"/);
    expect(html).toContain('alt="Neon Serpent title screen"');
    expect(html).toMatch(/width="1600"/);
    expect(html).toMatch(/height="1000"/);
    expect(html).toContain('loading="lazy"');
    expect(html).toContain(
      'sizes="(min-width: 64rem) 22rem, (min-width: 40rem) calc(50vw - 3rem), calc(100vw - 2.5rem)"',
    );
  });
});

describe('Front/back pair', () => {
  it('shows one status control and two labelled code links, with accessible names', async () => {
    const html = await card(byId(projectsWith(), 'employee-management'));
    expect(html).toMatch(
      /<a [^>]*href="https:\/\/github\.com\/tamer196\/EmployeeManagementAPI"[^>]*>.*API code<span class="sr-only">: Employee Management<\/span><\/a>/,
    );
    expect(html).toMatch(
      /<a [^>]*href="https:\/\/github\.com\/tamer196\/employee-managment"[^>]*>.*Front-end code<span class="sr-only">: Employee Management<\/span><\/a>/,
    );
    expect(html.match(/<a /g)).toHaveLength(2);
    expect(html.match(/class="card-code"/g)).toHaveLength(1); // both links in one group, so they wrap together
  });
});

describe('Coming soon', () => {
  it('shows a "Coming soon" text label, no Live demo link and no link to the demo URL, and the code links still work', async () => {
    const project = byId(projectsWith(), 'neon-serpent');
    expect(project.status).toBe('coming-soon');
    expect(project.demo).toBeTruthy(); // the URL is in the data but must not be rendered
    const html = await card(project);
    expect(html).toMatch(/<span class="status-soon">[\s\S]*Coming soon\s*<\/span>/);
    expect(html).not.toContain('Live demo');
    expect(html).not.toContain('tamer196.github.io');
    expect(html).not.toMatch(/disabled|aria-disabled|tabindex/);
    expect(html).toMatch(
      /<a [^>]*href="https:\/\/github\.com\/tamer196\/SnakeGame"[^>]*>.*Code<span class="sr-only">: Neon Serpent<\/span><\/a>/,
    );
  });
});

describe('Live', () => {
  it('links "Live demo: <title>" to the Pages URL in the same tab, next to the code link', async () => {
    const project = byId(
      projectsWith((d) => (d.projects[0].status = 'live')),
      'neon-serpent',
    );
    const html = await card(project);
    expect(html).toMatch(
      /<a class="btn btn-primary btn-sm" href="https:\/\/tamer196\.github\.io\/SnakeGame\/">.*Live demo<span class="sr-only">: Neon Serpent<\/span><\/a>/,
    );
    expect(html).not.toContain('Coming soon');
    expect(html).not.toContain('target=');
    expect(html).toMatch(/href="https:\/\/github\.com\/tamer196\/SnakeGame"/);
  });
});

describe('Adding or switching a card is a data-file change only', () => {
  it('switches one card to live and adds a new card without touching any component', async () => {
    const projects = projectsWith((d) => {
      d.projects[1].status = 'live';
      d.projects.push({
        id: 'new-one',
        order: 9,
        title: 'New One',
        pitch: 'A ninth project.',
        status: 'coming-soon',
        repos: [{ label: 'Code', url: 'https://github.com/tamer196/new-one' }],
        tags: ['Astro'],
      });
    });
    const html = await container.renderToString(Projects, { props: { projects } });
    expect(html.match(/<article class="card"/g)).toHaveLength(9);
    expect(html.match(/Live demo<span/g)).toHaveLength(1);
    expect(html.match(/class="status-soon"/g)).toHaveLength(8);
    expect(html).toContain('href="https://tamer196.github.io/signuture-demo/"');
  });

  it('accessible names always carry the project title: no link is just "Live demo" or "Code"', async () => {
    const projects = projectsWith((d) => d.projects.forEach((p: Doc) => (p.status = 'live')));
    const html = await container.renderToString(Projects, { props: { projects } });
    const links = [
      ...html.matchAll(/<a [^>]*href="https:\/\/(?:github\.com\/tamer196|tamer196\.github\.io)[^>]*>(.*?)<\/a>/g),
    ];
    expect(links.length).toBe(8 + 11); // 8 demo links + 11 repo links
    for (const [, inner] of links) expect(inner).toMatch(/<span class="sr-only">: [^<]+<\/span>$/);
  });
});

describe('Screenshot data rules (build fails with a readable message)', () => {
  const fail = (edit: (d: Doc) => void, text: string | RegExp) => expect(() => projectsWith(edit)).toThrow(text);

  it('requires alt text with a screenshot and a plain file name', () => {
    fail((d) => (d.projects[0].screenshot = 'neon.png'), 'screenshotAlt is required when screenshot is set');
    fail(
      (d) => Object.assign(d.projects[0], { screenshot: '../x.png', screenshotAlt: 'x' }),
      /projects\.0\.screenshot/,
    );
    expect(() =>
      projectsWith((d) => Object.assign(d.projects[0], { screenshot: 'neon.png', screenshotAlt: 'x' })),
    ).not.toThrow();
  });

  it('empty screenshot means placeholder', () => {
    const p = projectsWith((d) => (d.projects[0].screenshot = ''))[0];
    expect(p.screenshot).toBeUndefined();
  });

  it('resolves existing files and fails on a missing or non-16:10 file', () => {
    const available = {
      '../assets/projects/neon.png': { default: shot },
      '../assets/projects/wide.png': { default: { ...shot, width: 1280, height: 720 } },
    };
    expect(resolveProjectScreenshot(undefined, available)).toBeUndefined();
    expect(resolveProjectScreenshot('neon.png', available)).toBe(shot);
    expect(() => resolveProjectScreenshot('gone.png', available)).toThrow(/gone\.png.*not found/);
    expect(() => resolveProjectScreenshot('wide.png', available)).toThrow(/1280x720.*16:10/);
  });
});
