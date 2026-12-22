// PORT-61: the Node line (ADR-001, ADR-005: Node 24 LTS) and the Playwright version must agree everywhere,
// so a Dependabot bump of one side alone fails CI instead of breaking the build or the e2e run later.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(fileURLToPath(new URL(`../../${p}`, import.meta.url)), 'utf8');
const lock = JSON.parse(read('package-lock.json')) as { packages: Record<string, { version: string }> };
const pkg = JSON.parse(read('package.json')) as { devDependencies: Record<string, string> };
const lockVersion = (name: string) => lock.packages[`node_modules/${name}`].version;
const firstMatch = (text: string, re: RegExp) => {
  const m = re.exec(text);
  if (!m) throw new Error(`no match for ${re}`);
  return m[1];
};

const NODE_LINE = '24';

describe('Node line (ADR-005: Node 24 LTS in CI and Docker)', () => {
  it('.nvmrc pins the line', () => expect(read('.nvmrc').trim()).toBe(NODE_LINE));

  it('the Dockerfile build image is on the line', () =>
    expect(firstMatch(read('Dockerfile'), /^FROM node:(\d+)\..* AS build$/m)).toBe(NODE_LINE));

  it('the dev compose image is on the line', () =>
    expect(firstMatch(read('compose.yaml'), /image:\s+node:(\d+)\./)).toBe(NODE_LINE));

  it('@types/node (package.json and lockfile) is on the line', () => {
    expect(pkg.devDependencies['@types/node'].split('.')[0]).toBe(NODE_LINE);
    expect(lockVersion('@types/node').split('.')[0]).toBe(NODE_LINE);
  });

  it('every node-version in the CI workflow is on the line', () => {
    const versions = [...read('.github/workflows/ci.yml').matchAll(/^\s+node-version:\s*(\S+)/gm)].map((m) => m[1]);
    expect(versions.length).toBeGreaterThan(0);
    for (const v of versions) expect(v).toBe(NODE_LINE);
  });
});

describe('Playwright (DOCKER_STANDARDS: the image matches the lockfile)', () => {
  const image = firstMatch(
    read('compose.test.yaml'),
    /image:\s+mcr\.microsoft\.com\/playwright:v(\d+\.\d+\.\d+)-noble/,
  );

  it('the test image tag equals the locked @playwright/test version', () =>
    expect(image).toBe(lockVersion('@playwright/test')));

  it('playwright-core is locked at the same version', () =>
    expect(lockVersion('playwright-core')).toBe(lockVersion('@playwright/test')));
});
