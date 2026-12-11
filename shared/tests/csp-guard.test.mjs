// Tests for the "CSP and service-worker guard" step of shared/workflows/ci-frontend.yml (ADR-014, SEC-05/06).
// The step's script is extracted from the workflow file, so the test always runs the real thing.
// The script runs with `bash -eo pipefail`, the shell options GitHub Actions uses for run: steps.
// Fixtures are created per run and are not committed. Needs bash (present on ubuntu-latest and in Git Bash).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const workflow = resolve(dirname(fileURLToPath(import.meta.url)), '../workflows/ci-frontend.yml');

function extractGuardScript() {
  const lines = readFileSync(workflow, 'utf8').split('\n');
  const start = lines.findIndex((l) => /- name: CSP and service-worker guard/.test(l));
  assert.notEqual(start, -1, 'guard step not found in ci-frontend.yml');
  const runAt = lines.findIndex((l, i) => i > start && /^\s+run: \|\s*$/.test(l));
  const indent = lines[runAt].match(/^\s*/)[0].length;
  const body = [];
  for (let i = runAt + 1; i < lines.length; i++) {
    if (lines[i].trim() !== '' && lines[i].match(/^\s*/)[0].length <= indent) break;
    body.push(lines[i].slice(indent + 2));
  }
  return body.join('\n');
}

const GOOD_CSP = `default-src 'self'; script-src 'self'; worker-src 'none'; object-src 'none'`;
const page = (csp) =>
  `<!doctype html><html><head><meta charset="utf-8">${
    csp === null ? '' : `<meta http-equiv="Content-Security-Policy" content="${csp}">`
  }</head><body>x</body></html>`;

const script = extractGuardScript();
const roots = [];

function runGuard(files, { buildDir } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'csp-guard-'));
  roots.push(dir);
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), content);
  }
  const res = spawnSync('bash', ['-eo', 'pipefail', '-c', script], { env: { ...process.env, BUILD_DIR: buildDir ? buildDir(dir) : dir }, encoding: 'utf8' });
  const output = `${res.stdout}${res.stderr}`.replaceAll(dir, '<build>').trim();
  console.log(`--- ${Object.keys(files).join(', ') || '(no files)'} -> exit ${res.status}\n${output}`);
  return { status: res.status, output };
}

describe('CSP and service-worker guard', () => {
  after(() => roots.forEach((r) => rmSync(r, { recursive: true, force: true })));

  it('passes when every page has a meta CSP with worker-src and no unsafe-eval', () => {
    const { status } = runGuard({ 'index.html': page(GOOD_CSP), 'about/index.html': page(GOOD_CSP), '404.html': page(GOOD_CSP), 'app.js': 'console.log(1)' });
    assert.equal(status, 0);
  });

  it('fails on a page without a CSP', () => {
    const { status, output } = runGuard({ 'index.html': page(GOOD_CSP), 'nocsp.html': page(null) });
    assert.equal(status, 1);
    assert.match(output, /no CSP meta tag/);
  });

  it('fails on a CSP without worker-src', () => {
    const { status, output } = runGuard({ 'index.html': page(`default-src 'self'`) });
    assert.equal(status, 1);
    assert.match(output, /no worker-src/);
  });

  it("fails on 'unsafe-eval'", () => {
    const { status, output } = runGuard({ 'index.html': page(`${GOOD_CSP}; script-src 'self' 'unsafe-eval'`) });
    assert.equal(status, 1);
    assert.match(output, /unsafe-eval/);
  });

  it('fails on a file containing serviceWorker.register', () => {
    const { status, output } = runGuard({ 'index.html': page(GOOD_CSP), 'main.js': "navigator.serviceWorker.register('/sw.js')" });
    assert.equal(status, 1);
    assert.match(output, /main\.js/);
    assert.match(output, /service worker registration/);
  });

  // Security review M1: worker-src must not allow a same-origin or remote script; the guard must not pass on an empty build.
  it("passes with worker-src 'none' or blob: (Pixi, Redoc), also on a meta tag spread over several lines", () => {
    assert.equal(runGuard({ 'index.html': page(`default-src 'self'; worker-src blob:`) }).status, 0);
    const multiline = `<!doctype html><html><head><meta charset="utf-8">
<meta
  http-equiv="Content-Security-Policy"
  content="default-src 'self'; worker-src 'none'">
</head></html>`;
    assert.equal(runGuard({ 'index.html': multiline }).status, 0);
  });

  it('passes when a second CSP (Angular autoCsp) has no worker-src but another one has worker-src none', () => {
    const two = `<html><head><meta http-equiv="Content-Security-Policy" content="script-src 'sha256-abc'"><meta http-equiv="Content-Security-Policy" content="default-src 'self'; worker-src 'none'"></head></html>`;
    assert.equal(runGuard({ 'index.html': two }).status, 0);
  });

  for (const value of [`'self'`, '*', `'none' 'self'`, 'https://cdn.example.com', 'data:']) {
    it(`fails on worker-src ${value}`, () => {
      const { status, output } = runGuard({ 'index.html': page(`default-src 'self'; worker-src ${value}`) });
      assert.equal(status, 1);
      assert.match(output, /worker-src allows/);
    });
  }

  it('fails when worker-src only appears outside the CSP (an HTML comment)', () => {
    const html = `<html><head><!-- worker-src 'none' --><meta http-equiv="Content-Security-Policy" content="default-src 'self'"></head></html>`;
    const { status, output } = runGuard({ 'index.html': html });
    assert.equal(status, 1);
    assert.match(output, /no worker-src/);
  });

  it('fails when BUILD_DIR is empty, missing or has no HTML pages', () => {
    for (const [files, buildDir] of [
      [{ 'index.html': page(GOOD_CSP) }, () => ''],
      [{ 'index.html': page(GOOD_CSP) }, (d) => `${d}/does-not-exist`],
      [{ 'app.js': 'console.log(1)' }, undefined],
      [{}, undefined],
    ]) {
      const { status, output } = runGuard(files, { buildDir });
      assert.equal(status, 1);
      assert.match(output, /no HTML pages/);
    }
  });
});
