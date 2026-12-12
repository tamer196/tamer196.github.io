// Tests for shared/scripts/pages-preview.mjs (run in CI by .github/workflows/ci.yml: node --test "shared/tests/*.test.mjs").
// The fixture is created per run and is not committed.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = resolve(dirname(fileURLToPath(import.meta.url)), '../scripts/pages-preview.mjs');

describe('pages-preview --base /demo/', () => {
  let work;
  let server;
  let origin;
  let banner = '';

  before(async () => {
    work = mkdtempSync(join(tmpdir(), 'pages-preview-'));
    const build = join(work, 'build');
    mkdirSync(join(build, 'assets'), { recursive: true });
    writeFileSync(join(build, 'index.html'), '<h1>INDEX</h1>');
    writeFileSync(join(build, '404.html'), '<h1>NOT FOUND PAGE</h1>');
    writeFileSync(join(build, 'assets', 'app.js'), 'console.log(1)');
    mkdirSync(join(build, 'about'));
    writeFileSync(join(build, 'about', 'index.html'), '<h1>ABOUT</h1>');
    writeFileSync(join(work, 'secret.txt'), 'TOP-SECRET-OUTSIDE-BUILD'); // sibling of the build folder

    const port = 20000 + Math.floor(Math.random() * 20000);
    server = spawn(process.execPath, [script, '--dir', build, '--base', '/demo/', '--port', String(port)], {
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    origin = `http://127.0.0.1:${port}`;
    await new Promise((ok, fail) => {
      server.once('error', fail);
      server.once('exit', (code) => fail(new Error(`pages-preview exited early (${code})`)));
      server.stdout.on('data', (d) => {
        banner += String(d);
        if (banner.includes('listening')) ok();
      });
    });
  });

  after(() => {
    server?.kill();
    rmSync(work, { recursive: true, force: true });
  });

  const get = (path) => fetch(origin + path, { redirect: 'manual' });

  it('GET /demo/ serves index.html with 200', async () => {
    const res = await get('/demo/');
    assert.equal(res.status, 200);
    assert.match(await res.text(), /INDEX/);
  });

  it('GET /demo redirects with 301 to /demo/', async () => {
    const res = await get('/demo');
    assert.equal(res.status, 301);
    assert.equal(res.headers.get('location'), '/demo/');
  });

  it('serves a file with its content type', async () => {
    const res = await get('/demo/assets/app.js');
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /javascript/);
  });

  it('GET /demo/unknown/route serves 404.html with status 404', async () => {
    const res = await get('/demo/unknown/route');
    assert.equal(res.status, 404);
    assert.match(await res.text(), /NOT FOUND PAGE/);
  });

  it('GET outside the base serves 404.html with status 404', async () => {
    const res = await get('/');
    assert.equal(res.status, 404);
    assert.match(await res.text(), /NOT FOUND PAGE/);
  });

  it('listens on the loopback interface by default', () => {
    assert.match(banner, /listening on http:\/\/127\.0\.0\.1:/);
  });

  it('GET /demo/about (a folder) redirects with 301 to /demo/about/, keeping the query string', async () => {
    const res = await get('/demo/about?x=1');
    assert.equal(res.status, 301);
    assert.equal(res.headers.get('location'), '/demo/about/?x=1');
    const slash = await get('/demo/about/');
    assert.equal(slash.status, 200);
    assert.match(await slash.text(), /ABOUT/);
  });

  it('never redirects to another host (leading slashes are collapsed)', async () => {
    const res = await get('/demo//about');
    assert.ok(res.status === 404 || (res.status === 301 && res.headers.get('location').startsWith('/') && !res.headers.get('location').startsWith('//')));
  });


  it('answers 400 to a malformed URL and keeps serving (no crash)', async () => {
    const res = await get('/demo/%E0%A4%A');
    assert.equal(res.status, 400);
    const after = await get('/demo/');
    assert.equal(after.status, 200);
  });

  for (const path of ['/demo/..%2fsecret.txt', '/demo/..%2f..%2fsecret.txt', '/demo/%2e%2e/secret.txt', '/demo/%2e%2e%2fsecret.txt']) {
    it(`does not serve a path that escapes the build folder (${path})`, async () => {
      const res = await get(path);
      assert.equal(res.status, 404);
      assert.doesNotMatch(await res.text(), /TOP-SECRET/);
    });
  }
});
