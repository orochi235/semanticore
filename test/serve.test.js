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

test('a browser with picks of its own writes them back over a stale file', { skip }, async (t) => {
  const { url, state } = await servedWithPicks(t, READER);
  const profile = mkdtempSync(join(tmpdir(), 'semanticore-profile-'));
  const ctx = await chromium.launchPersistentContext(profile, {});
  t.after(() => { ctx.close(); rmSync(profile, { recursive: true, force: true }); });
  const page = await ctx.newPage();
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  writeFileSync(state, JSON.stringify({ ...READER, picks: { edit: 'patch' }, chosen: {}, locked: {} }, null, 2));
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  const after = JSON.parse(readFileSync(state, 'utf8'));
  assert.deepEqual(after.picks, READER.picks);
  assert.deepEqual(after.chosen, READER.chosen);
});
