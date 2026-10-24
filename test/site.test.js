import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { build, preview } from '../site/build.js';

const out = mkdtempSync(join(tmpdir(), 'sc-site-'));
after(() => rmSync(out, { recursive: true, force: true }));
const written = build(out);

const links = (html) => [...html.matchAll(/\b(?:href|src)="([^"]+)"/g)].map((m) => m[1])
  .filter((u) => !/^(https?:|mailto:|#|data:)/.test(u));

test('writes every page and the example', () => {
  for (const p of ['index.html', 'docs/process.html', 'docs/page.html', 'docs/cli.html', 'example/index.html', 'site.css'])
    assert.ok(written.includes(p) && existsSync(join(out, p)), p);
});

test('every internal link is relative, names a file, and resolves', () => {
  for (const p of written.filter((p) => p.endsWith('.html') && !p.startsWith('example/'))) {
    for (const u of links(readFileSync(join(out, p), 'utf8'))) {
      const path = u.split('#')[0];
      assert.ok(!path.startsWith('/'), `${p}: ${u} is absolute`);
      assert.ok(/\.[a-z]+$/.test(path), `${p}: ${u} names a directory`);
      assert.ok(existsSync(join(out, dirname(p), path)), `${p}: ${u} does not resolve`);
    }
  }
});

test('homepage carries the tagline', () => {
  assert.match(readFileSync(join(out, 'index.html'), 'utf8'),
    /Spend less time naming things, and more time worrying about cache invalidation\./);
});

test('a stranger can get the code: clone step and a repo link on every page', () => {
  assert.match(readFileSync(join(out, 'index.html'), 'utf8'), /git clone https:\/\/github\.com\/orochi235\/semanticore\.git/);
  for (const p of written.filter((p) => p.endsWith('.html') && !p.startsWith('example/')))
    assert.match(readFileSync(join(out, p), 'utf8'), /<header class="site-nav">.*href="https:\/\/github\.com\/orochi235\/semanticore"/, p);
});

test('the job-file table gives prose its shape and standard keys', () => {
  const row = readFileSync(join(out, 'docs/cli.html'), 'utf8').match(/<tr><td><code>prose<\/code><\/td>.*<\/tr>/)[0];
  for (const k of ['{ title, body }', 'why', 'relations', 'algebraIntro', 'sets', 'terms', 'verbs', 'operations', 'recommendation', 'any other key'])
    assert.ok(row.includes(k), k);
});

test('example page says chat needs serve', () => {
  assert.match(readFileSync(join(out, 'example/index.html'), 'utf8'), /chat needs <code>semanticore serve<\/code>/);
});

test('a rebuild removes stale files', () => {
  mkdirSync(join(out, 'old'), { recursive: true });
  writeFileSync(join(out, 'old/gone.html'), '');
  build(out);
  assert.ok(!existsSync(join(out, 'old/gone.html')));
});

test('an invalid example job fails the build', () => {
  const bad = join(out, 'bad.json');
  writeFileSync(bad, JSON.stringify({ title: 'x', roles: [] }));
  assert.throws(() => build(join(out, 'b'), { job: bad }), /example job/);
});

let chromium;
try { ({ chromium } = await import('playwright-core')); } catch {}

test('homepage image is copied', () => {
  assert.ok(written.includes('img/example.png') && existsSync(join(out, 'img/example.png')));
});

test('image copy keeps subdirectories and skips dotfiles', () => {
  const img = mkdtempSync(join(tmpdir(), 'sc-img-'));
  try {
    mkdirSync(join(img, 'shots'));
    writeFileSync(join(img, 'a.png'), '');
    writeFileSync(join(img, 'shots/b.png'), '');
    writeFileSync(join(img, '.DS_Store'), '');
    const dest = join(out, 'imgs');
    const got = build(dest, { img }).filter((p) => p.startsWith('img/'));
    assert.deepEqual(got.sort(), ['img/a.png', 'img/shots/b.png']);
    assert.ok(existsSync(join(dest, 'img/shots/b.png')) && !existsSync(join(dest, 'img/.DS_Store')));
  } finally { rmSync(img, { recursive: true, force: true }); }
});

test('preview answers 400 on a malformed URL and 403 outside its directory, and keeps serving', async () => {
  const root = join(out, 'dist');
  build(root);
  mkdirSync(join(out, 'dist-x'), { recursive: true });
  writeFileSync(join(out, 'dist-x/secret.txt'), 'no');
  const server = preview(root, 0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://localhost:${server.address().port}`;
  try {
    assert.equal((await fetch(`${base}/%E0%A4%A`)).status, 400);
    assert.equal((await fetch(`${base}/..%2fdist-x/secret.txt`)).status, 403);
    assert.equal((await fetch(`${base}/`)).status, 200);
  } finally { server.close(); }
});

test('no page scrolls sideways at 375px', { skip: !chromium && 'playwright-core is not installed' }, async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 375, height: 800 } });
    for (const p of written.filter((p) => p.endsWith('.html'))) {
      await page.goto('file://' + join(out, p));
      const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
      assert.ok(sw <= cw, `${p}: scrollWidth ${sw} > ${cw}`);
    }
  } finally { await browser.close(); }
});
