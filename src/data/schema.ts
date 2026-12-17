import { z } from 'astro/zod';
import { parse } from 'yaml';

/** Empty optional values (null, missing, "") mean "hidden" (FR-2). */
const emptyToUndefined = (v: unknown) => (v === null || v === '' ? undefined : v);
const optional = <T extends z.ZodType>(schema: T) => z.preprocess(emptyToUndefined, schema.optional());

const GITHUB_PREFIX = 'https://github.com/tamer196/';
const PAGES_PREFIX = 'https://tamer196.github.io/';

const urlStartingWith = (prefix: string) =>
  z.url().refine((u) => u.startsWith(prefix), { message: `must start with ${prefix}` });

const nonEmpty = z.string().trim().min(1, 'must not be empty');
const kebab = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'must be kebab-case');

const profileSchema = z
  .object({
    name: nonEmpty,
    title: nonEmpty,
    pitch: nonEmpty,
    github: z.url().refine((u) => u.startsWith(GITHUB_PREFIX) || u === 'https://github.com/tamer196', {
      message: `must be the owner's GitHub profile (${GITHUB_PREFIX}…)`,
    }),
    // File name inside src/assets/profile/ (resolved at build time, a missing file fails the build). Empty = hidden.
    photo: optional(
      z
        .string()
        .regex(
          /^[\w.-]+\.(jpe?g|png|webp|avif)$/i,
          'must be a file name in src/assets/profile/ (jpg, png, webp or avif)',
        ),
    ),
    photoAlt: optional(nonEmpty),
    cv: optional(z.string().startsWith('/cv/', 'must start with /cv/ (file in public/cv/)')),
    email: optional(z.email()),
    linkedin: optional(z.string().startsWith('https://www.linkedin.com/', 'must start with https://www.linkedin.com/')),
  })
  .superRefine((p, ctx) => {
    if (p.photo && !p.photoAlt) {
      ctx.addIssue({ code: 'custom', path: ['photoAlt'], message: 'photoAlt is required when photo is set' });
    }
  });

const repoSchema = z.object({
  label: z.enum(['Code', 'API', 'Front end']),
  url: urlStartingWith(GITHUB_PREFIX),
});

const projectSchema = z
  .object({
    id: kebab,
    order: z.number().int().positive(),
    title: nonEmpty,
    pitch: nonEmpty,
    status: z.enum(['coming-soon', 'live']),
    // A coming-soon card may carry a demo URL; it is not rendered as a link until the card is live.
    demo: optional(urlStartingWith(PAGES_PREFIX)),
    repos: z.array(repoSchema).min(1).max(2),
    // File name inside src/assets/projects/ (1600x1000, 16:10). Empty = designed placeholder, no image request.
    screenshot: optional(
      z
        .string()
        .regex(
          /^[\w.-]+\.(jpe?g|png|webp|avif)$/i,
          'must be a file name in src/assets/projects/ (jpg, png, webp or avif)',
        ),
    ),
    screenshotAlt: optional(nonEmpty),
    tags: z.array(nonEmpty).min(1),
  })
  .superRefine((p, ctx) => {
    if (p.screenshot && !p.screenshotAlt) {
      ctx.addIssue({
        code: 'custom',
        path: ['screenshotAlt'],
        message: 'screenshotAlt is required when screenshot is set',
      });
    }
    if (p.status === 'live' && !p.demo) {
      ctx.addIssue({ code: 'custom', path: ['demo'], message: 'a live project needs a demo URL' });
    }
    if (new Set(p.repos.map((r) => r.label)).size !== p.repos.length) {
      ctx.addIssue({ code: 'custom', path: ['repos'], message: 'repo labels must be unique within a card' });
    }
  });

export const portfolioSchema = z
  .object({
    profile: profileSchema,
    meta: z.object({ description: nonEmpty, ogDescription: nonEmpty }),
    about: nonEmpty,
    skills: z.array(z.object({ group: nonEmpty, items: z.array(nonEmpty).min(1) })).min(1),
    projects: z.array(projectSchema).min(1),
  })
  .superRefine((d, ctx) => {
    const ids = d.projects.map((p) => p.id);
    const orders = d.projects.map((p) => p.order);
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: 'custom', path: ['projects'], message: 'project ids must be unique' });
    }
    if (new Set(orders).size !== orders.length) {
      ctx.addIssue({ code: 'custom', path: ['projects'], message: 'project order values must be unique' });
    }
  });

export type Portfolio = z.infer<typeof portfolioSchema>;
export type Project = Portfolio['projects'][number];

/** Parses and validates the YAML text. Throws an Error listing every broken rule with its path. */
export function parsePortfolio(yamlText: string): Portfolio {
  const result = portfolioSchema.safeParse(parse(yamlText));
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`);
    throw new Error(`src/data/portfolio.yaml is invalid:\n${lines.join('\n')}`);
  }
  const data = result.data;
  return { ...data, projects: [...data.projects].sort((a, b) => a.order - b.order) };
}

/** Reads the data file at build time (page frontmatter only: neither the parser nor the data ships to the browser). */
export async function loadPortfolio(): Promise<Portfolio> {
  const { default: raw } = await import('./portfolio.yaml?raw');
  return parsePortfolio(raw);
}

/** Accessible names for the card links (UX Spec §5.4). */
export function codeLinkName(label: 'Code' | 'API' | 'Front end', repoCount: number, title: string): string {
  if (repoCount === 1) return `Code: ${title}`;
  return `${label === 'Front end' ? 'Front-end' : label} code: ${title}`;
}
export function codeLinkLabel(label: 'Code' | 'API' | 'Front end', repoCount: number): string {
  return repoCount === 1 ? 'Code' : `${label === 'Front end' ? 'Front-end' : label} code`;
}
