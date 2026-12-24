import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from '../src/serve.js';

const JOB = new URL('../examples/semanticore.json', import.meta.url).pathname;

// The page is rebuilt on a 150ms debounce, so every check polls rather than sleeps once.
async function pageHas(port, text, ms = 4000) {
  const until = Date.now() + ms;
  for (;;) {
    const body = await (await fetch(`http://localhost:${port}/`)).text();
    if (body.includes(text)) return true;
    if (Date.now() > until) return false;
    await new Promise((ok) => setTimeout(ok, 50));
  }
}

function setStatus(path, status, { replace }) {
  const job = JSON.parse(readFileSync(path, 'utf8'));
  job.status = status;
  const text = JSON.stringify(job, null, 2);
  if (!replace) return writeFileSync(path, text);
  // What sed -i and most editors do: write a new file, then rename it over the old one. The job
  // keeps its path and loses its inode.
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, text);
  renameSync(tmp, path);
}

test('the page keeps rebuilding when the job is replaced rather than written in place', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'semanticore-serve-'));
  const job = join(dir, 'job.json');
  cpSync(JOB, job);
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const { ready, close } = serve(job, { port: 0, model: 'sonnet' });
  const port = await ready;
  t.after(() => close());

  assert.ok(await pageHas(port, 'semanticore'), 'serves the job at startup');

  setStatus(job, 'WRITTEN-IN-PLACE', { replace: false });
  assert.ok(await pageHas(port, 'WRITTEN-IN-PLACE'), 'rebuilds after a write in place');

  setStatus(job, 'REPLACED-ONCE', { replace: true });
  assert.ok(await pageHas(port, 'REPLACED-ONCE'), 'rebuilds after the file is replaced');

  setStatus(job, 'REPLACED-TWICE', { replace: true });
  assert.ok(await pageHas(port, 'REPLACED-TWICE'), 'the watch survived the first replacement');
});

test('a second server on the same job is refused, and closing the first frees it', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'semanticore-serve-'));
  const job = join(dir, 'job.json');
  cpSync(JOB, job);
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const first = serve(job, { port: 0, model: 'sonnet' });
  const port = await first.ready;
  assert.throws(() => serve(job, { port: 0, model: 'sonnet' }), { code: 'ELOCKED', message: new RegExp(`on port ${port}`) });
  await first.close();

  const next = serve(job, { port: 0, model: 'sonnet' });
  await next.ready;
  await next.close();
});

// The picks file is the only copy of the reader's set a browser without localStorage has, so a
// page must read it before it posts, or an empty browser saves its recommended set over the lot.
const READER = {
  picks: { edit: 'delta', history: 'chain', 'v-undo': 'retract' },
  chosen: { edit: true, history: true, 'v-undo': true },
  written: {}, locked: { edit: true }, informal: {}, struck: {}, important: {}, pos: {}, notes: {}, starred: {},
};
let chromium;
try { ({ chromium } = await import('playwright-core')); } catch {}
const skip = !chromium && 'playwright-core is not installed';

async function servedWithPicks(t, picks) {
  const dir = mkdtempSync(join(tmpdir(), 'semanticore-picks-'));
  const job = join(dir, 'job.json');
  cpSync(new URL('../examples/history.json', import.meta.url).pathname, job);
  cpSync(new URL('../examples/img', import.meta.url).pathname, join(dir, 'img'), { recursive: true });
  const state = join(dir, 'job.picks.json');
  writeFileSync(state, JSON.stringify(picks, null, 2));
  const { ready, close } = serve(job, { port: 0, model: 'sonnet' });
  t.after(() => { close(); rmSync(dir, { recursive: true, force: true }); });
  return { url: `http://localhost:${await ready}/`, state };
}

test('a browser with no picks of its own adopts the saved set rather than overwriting it', { skip }, async (t) => {
  const { url, state } = await servedWithPicks(t, READER);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  const after = JSON.parse(readFileSync(state, 'utf8'));
  assert.deepEqual(after.picks, READER.picks);
  assert.deepEqual(after.chosen, READER.chosen);
  assert.deepEqual(after.locked, READER.locked);
  assert.equal(await page.evaluate(() => document.querySelector('.term[data-term="edit"] .w.picked')?.textContent.trim()), 'delta');
});

// The file is the truth: a browser's own copy of the picks can be older than it, because another tab,
// another browser, or a restore from git wrote it since.
test('a browser with picks of its own adopts the file rather than writing over it', { skip }, async (t) => {
  const { url, state } = await servedWithPicks(t, READER);
  const profile = mkdtempSync(join(tmpdir(), 'semanticore-profile-'));
  const ctx = await chromium.launchPersistentContext(profile, {});
  t.after(() => { ctx.close(); rmSync(profile, { recursive: true, force: true }); });
  const page = await ctx.newPage();
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  const restored = { ...READER, picks: { ...READER.picks, cursor: 'pointer' }, chosen: { ...READER.chosen, cursor: true } };
  writeFileSync(state, JSON.stringify(restored, null, 2));
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  assert.deepEqual(JSON.parse(readFileSync(state, 'utf8')).picks, restored.picks);
  assert.equal(await page.evaluate(() => document.querySelector('.term[data-term="cursor"] .w.picked')?.textContent.trim()), 'pointer');
});

// A tab left open since before another one picked must not drop that pick when it picks too.
test('a stale tab posts only the role it changed, and its undo reverts only that', { skip }, async (t) => {
  const { url, state } = await servedWithPicks(t, READER);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const ctx = await browser.newContext();
  const open = async () => { const p = await ctx.newPage(); await p.goto(url, { waitUntil: 'networkidle' }); await p.waitForTimeout(500); return p; };
  const click = (page, term, word) => page.locator(`.term[data-term="${term}"] .w`, { hasText: new RegExp(`^${word}$`) }).first().click();
  const picks = () => JSON.parse(readFileSync(state, 'utf8')).picks;
  const stale = await open();
  const fresh = await open();
  await click(fresh, 'history', 'trace');
  await fresh.waitForTimeout(300);
  await click(stale, 'cursor', 'pointer');
  await stale.waitForTimeout(300);
  assert.equal(picks().history, 'trace', 'the stale tab kept the other tab\'s pick');
  assert.equal(picks().cursor, 'pointer');
  assert.equal(await stale.evaluate(() => document.querySelector('.term[data-term="history"] .w.picked')?.textContent.trim()), 'trace', 'the stale tab shows the other tab\'s pick');
  await stale.locator('#undo').click();
  await stale.waitForTimeout(300);
  assert.equal(picks().cursor, undefined);
  assert.equal(picks().history, 'trace', 'undo left the other tab\'s pick alone');
});

// A save the server never confirmed has to go again, not vanish behind a catch that ignores it.
test('a pick made while the server is down lands once it is back', { skip }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'semanticore-down-'));
  const job = join(dir, 'job.json');
  cpSync(new URL('../examples/history.json', import.meta.url).pathname, job);
  cpSync(new URL('../examples/img', import.meta.url).pathname, join(dir, 'img'), { recursive: true });
  const state = join(dir, 'job.picks.json');
  writeFileSync(state, JSON.stringify(READER, null, 2));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  let srv = serve(job, { port: 0, model: 'sonnet' });
  const port = await srv.ready;
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(`http://localhost:${port}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await srv.close();
  await page.locator('.term[data-term="cursor"] .w', { hasText: /^pointer$/ }).first().click();
  await page.waitForTimeout(300);
  assert.equal(JSON.parse(readFileSync(state, 'utf8')).picks.cursor, undefined);
  assert.ok(await page.evaluate(() => document.querySelector('.sc-chat')?.textContent.includes('Not saved')), 'the page says the pick did not save');
  srv = serve(job, { port, model: 'sonnet' });
  t.after(() => srv.close());
  await srv.ready;
  const until = Date.now() + 8000;
  while (JSON.parse(readFileSync(state, 'utf8')).picks.cursor !== 'pointer' && Date.now() < until) await page.waitForTimeout(200);
  assert.equal(JSON.parse(readFileSync(state, 'utf8')).picks.cursor, 'pointer');
  assert.equal(JSON.parse(readFileSync(state, 'utf8')).picks.history, 'chain', 'the resend touched only its own role');
});

// A tab opened before the server was upgraded speaks an older protocol; its saves used to be refused
// and dropped without a word.
test('a tab built from other code reloads, and its unsaved pick lands', { skip }, async (t) => {
  const { url, state } = await servedWithPicks(t, READER);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route(url, async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, body: (await res.text()).replace(/"code":"[0-9a-f]+"/, '"code":"0000000000"') });
  }, { times: 1 });
  await page.route('**/api/events*', (route) => route.abort(), { times: 1 });
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await page.locator('.term[data-term="cursor"] .w', { hasText: /^pointer$/ }).first().click();
  const until = Date.now() + 8000;
  while (JSON.parse(readFileSync(state, 'utf8')).picks.cursor !== 'pointer' && Date.now() < until) await page.waitForTimeout(200);
  assert.equal(JSON.parse(readFileSync(state, 'utf8')).picks.cursor, 'pointer');
  assert.equal(await page.evaluate(() => document.querySelector('.term[data-term="cursor"] .w.picked')?.textContent.trim()), 'pointer');
});

test('a tab that connects with other code is told to reload', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'semanticore-code-'));
  const job = join(dir, 'job.json');
  cpSync(JOB, job);
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const { ready, close } = serve(job, { port: 0, model: 'sonnet' });
  const port = await ready;
  t.after(() => close());
  const first = async (path) => {
    const ac = new AbortController();
    const res = await fetch(`http://localhost:${port}${path}`, { signal: ac.signal });
    const reader = res.body.getReader();
    const { value } = await reader.read();
    ac.abort();
    return new TextDecoder().decode(value);
  };
  assert.match(await first('/api/events'), /^event: rebuilt/);
  const post = await fetch(`http://localhost:${port}/api/state`, { method: 'POST', body: JSON.stringify({ picks: {} }) });
  assert.equal(post.status, 409);
});

test('the page rebuilds when an illustration changes, even one replaced by rename', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'semanticore-serve-'));
  const job = join(dir, 'job.json');
  cpSync(new URL('../examples/history.json', import.meta.url).pathname, job);
  cpSync(new URL('../examples/img', import.meta.url).pathname, join(dir, 'img'), { recursive: true });
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const { ready, close } = serve(job, { port: 0, model: 'sonnet' });
  const port = await ready;
  t.after(() => close());
  assert.ok(await pageHas(port, '>batch</text>'), 'serves the illustration at startup');

  const svg = join(dir, 'img', 'history.svg');
  writeFileSync(svg, readFileSync(svg, 'utf8').replace('>batch<', '>IN-PLACE<'));
  assert.ok(await pageHas(port, '>IN-PLACE</text>'), 'rebuilds after the image is written in place');

  writeFileSync(`${svg}.tmp`, readFileSync(svg, 'utf8').replace('>IN-PLACE<', '>RENAMED<'));
  renameSync(`${svg}.tmp`, svg);
  assert.ok(await pageHas(port, '>RENAMED</text>'), 'rebuilds after the image is replaced');
});
