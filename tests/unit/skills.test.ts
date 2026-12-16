import { describe, expect, it } from 'vitest';
import portfolioYaml from '../../src/data/portfolio.yaml?raw';
import { parsePortfolio } from '../../src/data/schema';

/**
 * AC "every listed skill is used in at least one portfolio project".
 * Evidence: which cards use the skill (stacks in PRD §9 and the test/CI plan in System Design §5, §9).
 * Adding a skill to portfolio.yaml fails this test until its evidence is added here, so the Skills
 * section can never list something no project uses.
 */
const USED_IN: Record<string, string[]> = {
  '.NET': [
    'employee-management',
    'bulky-angular',
    'bookstore-abp',
    'bulkybooks-mvc',
    'reportingtool',
    'eshop-microservices',
  ],
  'ASP.NET Core': ['employee-management', 'bulkybooks-mvc'],
  'EF Core': ['employee-management', 'bulkybooks-mvc'],
  'ASP.NET Identity': ['bulky-angular', 'bulkybooks-mvc'],
  'ABP Framework': ['bookstore-abp'],
  Angular: [
    'signature-demo',
    'employee-management',
    'bulky-angular',
    'bookstore-abp',
    'reportingtool',
    'eshop-microservices',
  ],
  TypeScript: ['neon-serpent', 'signature-demo'],
  PrimeNG: ['employee-management'],
  Vite: ['neon-serpent'],
  'SQL Server': ['employee-management', 'reportingtool'],
  'EF Core migrations': ['employee-management', 'bulky-angular', 'bookstore-abp'],
  Docker: ['employee-management', 'bulky-angular', 'bookstore-abp', 'eshop-microservices'],
  'GitHub Actions': ['neon-serpent', 'signature-demo', 'reportingtool'],
  xUnit: ['employee-management', 'bulky-angular', 'bookstore-abp', 'reportingtool'],
  Vitest: ['neon-serpent', 'signature-demo'],
  Playwright: ['neon-serpent', 'signature-demo'],
};

describe('Skills section data (FR-1, FR-3)', () => {
  const data = parsePortfolio(portfolioYaml);
  const skills = data.skills.flatMap((g) => g.items);
  const projectIds = new Set(data.projects.map((p) => p.id));

  it('groups the skills into the four groups of UX Spec §5.3', () => {
    expect(data.skills.map((g) => g.group)).toEqual(['Backend', 'Frontend', 'Data', 'DevOps & testing']);
  });

  it('lists every skill once', () => {
    expect(new Set(skills).size).toBe(skills.length);
  });

  it('has evidence for every listed skill, and no evidence for a skill that is not listed', () => {
    expect(Object.keys(USED_IN).sort()).toEqual([...skills].sort());
  });

  it('points every skill at one or more existing projects', () => {
    for (const [skill, ids] of Object.entries(USED_IN)) {
      expect(ids.length, `${skill} is used in no project`).toBeGreaterThan(0);
      for (const id of ids) expect(projectIds.has(id), `${skill}: unknown project ${id}`).toBe(true);
    }
  });
});
