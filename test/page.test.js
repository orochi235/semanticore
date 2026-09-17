import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { render } from '../src/render.js';

const load = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const dir = mkdtempSync(join(tmpdir(), 'semanticore-'));
function build(name, job) {
  const path = join(dir, `${name}.html`);
  writeFileSync(path, render(job));
  return pathToFileURL(path).href;
}

let browser;
let chromium;
try { ({ chromium } = await import('playwright-core')); } catch {}

before(async () => { if (chromium) browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

async function open(url, { storage } = {}) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g/.test(m.text())) errors.push(m.text()); });
  if (storage) await page.addInitScript((s) => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(v)); }, storage);
  await page.goto(url);
  return { page, errors };
}

const skip = !chromium && 'playwright-core is not installed';

test('the generated page is one file with no external scripts', () => {
  const html = render(load('../examples/history.json'));
  assert.doesNotMatch(html, /<script[^>]+src=/);
  assert.equal((html.match(/<html/g) || []).length, 1);
});

test('picking substitutes everywhere, with inflection, articles and conjugation', { skip }, async () => {
  const job = load('../examples/history.json');
  const { page, errors } = await open(build('history', job));
  const click = (term, word) => page.locator(`.term[data-term="${term}"] .w`, { hasText: new RegExp(`^${word}$`) }).first().click();

  // Recommended on load: filled, no inner border, dashed in prose.
  const edit = page.locator('#t-edit .w', { hasText: /^patch$/ });
  assert.deepEqual(await edit.evaluate((b) => [b.classList.contains('picked'), b.classList.contains('default'), b.classList.contains('chosen')]), [true, true, false]);

  const vowel = job.roles.find((r) => r.key === 'edit').groups.flatMap((g) => g.words).map((w) => w.word).find((w) => /^[aeiou]/.test(w));
  await click('edit', vowel);
  const state = await page.evaluate((vowel) => {
    const subs = [...document.querySelectorAll('.r[data-r="edit"]')];
    return {
      heading: document.querySelector('#t-edit h3').textContent,
      chosen: document.querySelector('#t-edit .w.picked').classList.contains('chosen'),
      row: document.querySelector('#mine td.mine[data-for="edit"]').textContent,
      rel: [...document.querySelectorAll('.rel .r[data-r="edit"]')].length > 0 && [...document.querySelectorAll('.rel .r[data-r="edit"]')].every((e) => e.textContent.toLowerCase().startsWith(vowel)),
      plural: subs.some((e) => e.getAttribute('data-plural') && e.textContent.endsWith('s')),
      capital: subs.some((e) => e.getAttribute('data-cap') && e.textContent[0] === e.textContent[0].toUpperCase()),
      articles: subs.filter((e) => /(^|\s)(a|an)\s+$/i.test(e.previousSibling?.nodeValue || '')).every((e) => /an\s+$/i.test(e.previousSibling.nodeValue)),
    };
  }, vowel);
  assert.equal(state.heading.toLowerCase(), vowel);
  assert.ok(state.chosen, 'a clicked word carries the inner border');
  assert.equal(state.row, vowel);
  assert.ok(state.rel, 'relations substitute');
  assert.ok(state.plural && state.capital, 'plural and capitalized occurrences inflect');
  assert.ok(state.articles, 'a before a vowel-initial pick becomes an');

  // Irregular pick in every form, then a regular one.
  await click('v-undo', 'rewind');
  const forms = await page.evaluate(() => [...new Set([...document.querySelectorAll('.vb[data-v="v-undo"]')].map((e) => `${e.getAttribute('data-form') || 0}:${e.textContent.toLowerCase()}`))].sort());
  assert.deepEqual(forms, ['0:rewind', '1:rewinds', '2:rewound', '3:rewound', '4:rewinding']);

  // Keep the incumbent: boxed in the text color.
  await page.locator('#t-edit .w.keep').click();
  assert.ok(await page.locator('.r[data-r="edit"]').first().evaluate((e) => e.classList.contains('kept')));

  // Undo returns the previous pick and reveals it; redo reapplies.
  await page.locator('#undo').click();
  assert.equal(await page.locator('#mine td.mine[data-for="edit"]').textContent(), vowel);
  await page.locator('#redo').click();
  assert.equal(await page.locator('#mine td.mine[data-for="edit"]').textContent(), 'edit');

  await page.locator('#clear').click();
  assert.equal(await page.locator('.w.picked').count(), 0);
  await page.locator('#reset').click();
  assert.equal(await page.locator('.w.picked.default').count(), Object.keys(job.defaults).length);
  assert.equal(await page.locator('.w.picked.chosen').count(), 0);

  assert.equal(await page.locator('a a').count(), 0);
  assert.deepEqual(errors, []);
});

test('a kept English use is untouched, a stale pick is dropped, a write-in survives', { skip }, async () => {
  const job = load('../reference/2026-09-15-vocabulary.json');
  const { page, errors } = await open(build('blits', job), {
    storage: {
      'semanticore:blits-vocabulary': { offset: 'nosuchbutton', channel: 'strand', table: 'domain' },
      'semanticore:blits-vocabulary-written': { channel: 'strand' },
    },
  });
  const r = await page.evaluate(() => ({
    keep: [...document.querySelectorAll('.keep')].map((e) => e.textContent),
    offset: document.querySelector('#mine td.mine[data-for="offset"]').textContent,
    channel: document.querySelector('#mine td.mine[data-for="channel"]').textContent,
    wi: document.querySelector('#write-channel').value,
  }));
  assert.ok(r.keep.includes('rests') && r.keep.includes('offsets'), 'marked English uses keep their words');
  assert.equal(r.offset, '');
  assert.equal(r.channel, 'strand');
  assert.equal(r.wi, 'strand');
  assert.equal(await page.locator('a a').count(), 0);
  assert.deepEqual(errors, []);
});

test('snapshots save and restore', { skip }, async () => {
  const { page, errors } = await open(build('queue', load('../examples/queue.json')));
  await page.locator('#t-worker .w:not(.keep)').first().click();
  await page.fill('#snap-name', 'first');
  await page.click('#snap-save');
  await page.click('#clear');
  await page.locator('#snap-list button', { hasText: 'restore' }).click();
  assert.notEqual(await page.locator('#mine td.mine[data-for="worker"]').textContent(), '');
  assert.match(await page.locator('#snap-list').textContent(), /first/);
  assert.deepEqual(errors, []);
});
