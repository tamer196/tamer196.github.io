// Static checks of the shared templates against the PORT-50 acceptance criteria (pinning, ADR-013 hardening, headers).
// Run in CI by .github/workflows/ci.yml: node --test "shared/tests/*.test.mjs"
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const shared = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repo = resolve(shared, '..');
const read = (p) => readFileSync(join(shared, p), 'utf8');
const rel = (p) => relative(repo, p).replaceAll('\\', '/');

const workflows = readdirSync(join(shared, 'workflows')).map((f) => `workflows/${f}`);
const repoWorkflows = readdirSync(join(repo, '.github/workflows')).map((f) => join(repo, '.github/workflows', f));
const allWorkflows = [...workflows.map((w) => join(shared, w)), ...repoWorkflows];
const version = read('VERSION').trim();

// [file, expected name in the "shared: <name> v<version>" header]
const headers = [
  ['workflows/ci-frontend.yml', 'ci-frontend'],
  ['workflows/ci-dotnet.yml', 'ci-dotnet'],
  ['trivy-secret.yaml', 'trivy-secret'],
  ['scripts/pages-preview.mjs', 'pages-preview'],
  ['scripts/spa-fallback.mjs', 'spa-fallback'],
  ['e2e/guards.ts', 'e2e-guards'],
  ['sw-kill-switch/sw.js', 'sw-kill-switch'],
  ['docker/static-site.Dockerfile', 'static-site.Dockerfile'],
  ['docker/nginx.conf.template', 'nginx.conf.template'],
  ['compose/compose.yaml', 'compose.yaml'],
  ['compose/compose.test.yaml', 'compose.test.yaml'],
  ['compose/compose.prod.yaml', 'compose.prod.yaml'],
  ['dependabot.yml', 'dependabot'],
  ['pull_request_template.md', 'pull_request_template'],
];

describe('versioned copies', () => {
  it('shared/VERSION is a semantic version', () => assert.match(version, /^\d+\.\d+\.\d+$/));

  for (const [file, name] of headers) {
    it(`${file} starts with its "shared:" header (only a shebang or syntax directive may precede it)`, () => {
      const lines = read(file).split('\n');
      const first = lines.findIndex((l) => !l.startsWith('#!') && !l.startsWith('# syntax='));
      assert.ok(first <= 1, 'header must be the first line');
      assert.ok(
        lines[first].includes(`shared: ${name} v${version} (tamer196/tamer196.github.io/shared)`),
        `unexpected header: ${lines[first]}`,
      );
    });
  }
});

describe('demo-badge (PORT-51): own version, header in every file', () => {
  const header = /shared: demo-badge v(\d+\.\d+\.\d+) \(tamer196\/tamer196\.github\.io\/shared\)/;
  const files = ['demo-badge/demo-badge.js', 'demo-badge/demo-badge.test.js', 'demo-badge/README.md'];

  it('the component starts with its "shared:" header (it is versioned apart from the templates)', () => {
    assert.match(read(files[0]).split('\n')[0], header);
  });

  it('every file of the component carries the same version as the component', () => {
    const version = read(files[0]).match(header)[1];
    for (const f of files) assert.equal(read(f).match(header)?.[1], version, f);
  });
});

describe('workflows: pinning and hardening (ADR-013)', () => {
  for (const file of allWorkflows) {
    const text = readFileSync(file, 'utf8');
    const lines = text.split('\n');

    it(`${rel(file)}: every action is pinned to a full SHA with a # vX.Y.Z comment`, () => {
      const uses = lines.filter((l) => /^\s*(-\s+)?uses:/.test(l));
      assert.ok(uses.length > 0);
      for (const l of uses) assert.match(l, /uses:\s+[\w.-]+\/[\w./-]+@[0-9a-f]{40}\s+# v\d+\.\d+\.\d+\s*$/, l);
    });

    it(`${rel(file)}: every actions/checkout sets persist-credentials: false`, () => {
      lines.forEach((l, i) => {
        if (/uses:\s+actions\/checkout@/.test(l)) {
          assert.match(lines.slice(i + 1, i + 4).join('\n'), /persist-credentials:\s+false/, `line ${i + 1}`);
        }
      });
    });

    it(`${rel(file)}: every npm ci uses --ignore-scripts`, () => {
      for (const l of lines.filter((x) => /\bnpm ci\b/.test(x))) assert.match(l, /npm ci --ignore-scripts/, l);
    });

    it(`${rel(file)}: every Trivy fs call passes --secret-config trivy-secret.yaml`, () => {
      const calls = text.match(/\sfs\s+--scanners[\s\S]*?--no-progress/g) ?? [];
      for (const c of calls) assert.match(c, /--secret-config trivy-secret\.yaml/);
      assert.equal(calls.length, (text.match(/\bfs --scanners/g) ?? []).length);
    });

    it(`${rel(file)}: no github.event.* or head_ref interpolated into run:`, () => {
      // run: scripts only; the folded/literal block bodies are checked line by line
      let inRun = false;
      let runIndent = 0;
      lines.forEach((l, i) => {
        const indent = l.match(/^\s*/)[0].length;
        if (inRun && l.trim() !== '' && indent <= runIndent) inRun = false;
        const m = l.match(/^(\s*)(-\s+)?run:\s*(.*)$/);
        if (m) {
          inRun = /^[|>]/.test(m[3]);
          runIndent = m[1].length + (m[2] ? m[2].length : 0);
          if (!inRun) assert.doesNotMatch(m[3], /\$\{\{\s*github\.(event\.|head_ref)/, `line ${i + 1}`);
        } else if (inRun) {
          assert.doesNotMatch(l, /\$\{\{\s*github\.(event\.|head_ref)/, `line ${i + 1}`);
        }
      });
    });
  }

  it('no workflow uses pull_request_target or workflow_run', () => {
    for (const file of allWorkflows) {
      const code = readFileSync(file, 'utf8').split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
      assert.doesNotMatch(code, /pull_request_target|workflow_run/, rel(file));
    }
  });

  it('ci-frontend: the Security scan job builds and scans site:ci', () => {
    const t = read('workflows/ci-frontend.yml');
    assert.match(t, /docker build --tag site:ci --build-arg BUILD_DIR="\$BUILD_DIR" --build-arg BASE_PATH="\$BASE_PATH" "\$APP_DIR"/);
    assert.match(t, /image --severity HIGH,CRITICAL[^\n]*site:ci/);
  });

  it('every workflow with a Trivy fs scan first checks that trivy-secret.yaml exists (SEC-03)', () => {
    for (const w of ['workflows/ci-frontend.yml', 'workflows/ci-dotnet.yml']) {
      const t = read(w);
      const check = t.indexOf('test -f trivy-secret.yaml');
      const scan = t.indexOf('fs --scanners');
      assert.ok(check !== -1 && scan !== -1 && check < scan, `${w}: missing "test -f trivy-secret.yaml" before the Trivy fs scan`);
    }
  });

  it('ci-frontend carries the workflow-hardening rules as a header comment', () => {
    const header = read('workflows/ci-frontend.yml').split('\nname: CI')[0];
    for (const rule of ['pull_request_target', 'github.event.', 'full commit SHA', 'persist-credentials: false', 'npm ci --ignore-scripts', '--secret-config trivy-secret.yaml']) {
      assert.ok(header.includes(rule), `header lacks: ${rule}`);
    }
  });

  it('ci-frontend and ci-dotnet use the same pinned Trivy image (tag + digest)', () => {
    const re = /TRIVY_IMAGE: (aquasec\/trivy:[\d.]+@sha256:[0-9a-f]{64})/;
    assert.match(read('workflows/ci-frontend.yml'), re);
    assert.equal(read('workflows/ci-frontend.yml').match(re)[1], read('workflows/ci-dotnet.yml').match(re)[1]);
  });
});

describe('docker and compose: npm ci --ignore-scripts', () => {
  for (const file of ['docker/static-site.Dockerfile', 'compose/compose.yaml', 'compose/compose.test.yaml', 'compose/compose.prod.yaml']) {
    it(file, () => {
      for (const l of read(file).split('\n').filter((x) => /\bnpm ci\b/.test(x) && !/^\s*#/.test(x))) {
        assert.match(l, /npm ci --ignore-scripts/, l);
      }
    });
  }

  it('static-site.Dockerfile runs the runtime stage as non-root: USER 101 after the root-only apk upgrade (PORT-62, Trivy DS-0002)', () => {
    const t = read('docker/static-site.Dockerfile');
    const runtime = t.slice(t.indexOf('AS runtime'));
    const users = runtime.split('\n').filter((l) => /^USER\s/.test(l));
    assert.ok(users.length > 0, 'runtime stage has no USER');
    assert.equal(users.at(-1), 'USER 101', 'the last USER of the runtime stage must be 101');
    assert.ok(runtime.indexOf('apk upgrade --no-cache') < runtime.lastIndexOf('USER 101'), 'apk upgrade must run before the final USER 101');
  });

  it('static-site.Dockerfile pins nginx-unprivileged to 1.31.7 or newer (1.30.6 has open fixed CVEs, PORT-62)', () => {
    const m = read('docker/static-site.Dockerfile').match(/^FROM nginxinc\/nginx-unprivileged:(\d+)\.(\d+)\.(\d+)-alpine/m);
    assert.ok(m);
    const [maj, min, pat] = m.slice(1).map(Number);
    assert.ok(maj > 1 || min > 31 || (min === 31 && pat >= 7), `nginx ${maj}.${min}.${pat} is too old`);
  });

  it('static-site.Dockerfile pins its base images (no latest) and has a HEALTHCHECK', () => {
    const t = read('docker/static-site.Dockerfile');
    // literal FROM lines: Dependabot cannot read ARG defaults (FROM ${IMAGE})
    assert.match(t, /^FROM node:\d+\.\d+\.\d+-alpine[\d.]+ AS build$/m);
    assert.match(t, /^FROM nginxinc\/nginx-unprivileged:\d+\.\d+\.\d+-alpine[\d.]+ AS runtime$/m);
    assert.doesNotMatch(t, /^FROM \$\{/m);
    assert.doesNotMatch(t, /:latest/);
    assert.match(t, /HEALTHCHECK/);
  });
});

describe('dependabot.yml (SEC-07, SEC-12)', () => {
  const text = read('dependabot.yml');
  it('npm has a cooldown of 7 days', () => {
    const npm = text.split(/\n {2}- package-ecosystem: /).find((b) => b.startsWith('npm'));
    assert.match(npm, /cooldown: \{ default-days: 7 \}/);
  });
  it('github-actions and docker also have a cooldown of 7 days (SEC-07 supply chain)', () => {
    for (const eco of ['github-actions', 'docker']) {
      const block = text.split(/\n {2}- package-ecosystem: /).find((b) => b.startsWith(`${eco}\n`));
      assert.match(block, /cooldown: \{ default-days: 7 \}/, eco);
    }
  });
  it('the commented nuget entry has a cooldown of 7 days', () => {
    assert.match(text, /#\s+- package-ecosystem: nuget[\s\S]*#\s+cooldown: \{ default-days: 7 \}/);
  });
  it('has a docker-compose entry', () => assert.match(text, /^ {2}- package-ecosystem: docker-compose/m));
});

describe('pull_request_template.md', () => {
  const text = read('pull_request_template.md');
  it('has the CSP/service-worker, storage and lockfile-host checklist items', () => {
    assert.match(text, /- \[ \] No third-party runtime requests; every HTML page keeps its CSP; no service worker/);
    assert.match(text, /- \[ \] Browser storage: prefixed keys, read through an allow-list, no user input stored/);
    assert.match(text, /- \[ \] Lockfile: no new `resolved` host other than registry\.npmjs\.org/);
  });
});
