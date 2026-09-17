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

test('an enshrined role ignores clicks, survives reset and clear, and undoes', { skip }, async () => {
  const { page, errors } = await open(build('queue-lock', load('../examples/queue.json')));
  const words = page.locator('#t-worker .rows .w:not(.keep)');
  await words.nth(0).click();
  const first = (await words.nth(0).textContent()).trim();
  await page.click('#t-worker .sc-lock');
  assert.equal(await page.locator('#t-worker .sc-lock').getAttribute('aria-pressed'), 'true');
  await words.nth(1).click();
  const row = page.locator('#mine td.mine[data-for="worker"]');
  assert.equal(await row.textContent(), first);
  assert.ok(await page.locator('#write-worker').isDisabled());
  await page.click('#clear');
  await page.click('#reset');
  assert.equal(await row.textContent(), first);
  assert.ok(await page.locator('.r.sub.locked[data-r="worker"]').count() > 0);
  await page.click('#undo');
  await page.click('#undo');
  await page.click('#undo');
  assert.equal(await page.locator('#t-worker .sc-lock').getAttribute('aria-pressed'), 'false');
  await words.nth(1).click();
  assert.notEqual(await row.textContent(), first);
  assert.deepEqual(errors, []);
});

test('an informal role shows italic with a dashed underline and no box, and undoes', { skip }, async () => {
  const { page, errors } = await open(build('queue-informal', load('../examples/queue.json')));
  await page.locator('#t-worker .rows .w:not(.keep)').first().click();
  const sub = page.locator('main p a.r[data-r="worker"]').first();
  assert.notEqual(await sub.evaluate((e) => getComputedStyle(e).borderTopStyle), 'none');
  await page.locator('#t-worker .sc-informal').click();
  const style = await sub.evaluate((e) => { const c = getComputedStyle(e); return [c.fontStyle, c.borderTopStyle, c.textDecorationStyle]; });
  assert.deepEqual(style, ['italic', 'none', 'dashed']);
  assert.ok(await page.locator('#t-worker .sc-informal input').isChecked());
  await page.click('#undo');
  assert.equal(await sub.evaluate((e) => getComputedStyle(e).fontStyle), 'normal');
  assert.deepEqual(errors, []);
});

test('shift-click crosses a word off, blocks picking it, and undoes', { skip }, async () => {
  const { page, errors } = await open(build('queue-strike', load('../examples/queue.json')));
  const word = page.locator('#t-worker .rows .w:not(.keep)').first();
  const text = (await word.textContent()).trim();
  await word.click();
  await word.click({ modifiers: ['Shift'] });
  assert.ok(await word.evaluate((b) => b.classList.contains('struck') && getComputedStyle(b).textDecorationLine.includes('line-through')));
  const row = page.locator('#mine td.mine[data-for="worker"]');
  assert.equal(await row.textContent(), '', 'crossing off the pick unpicks it');
  await word.click();
  assert.equal(await row.textContent(), '', 'a crossed-off word ignores a plain click');
  assert.equal(await page.locator('#t-worker .w.struck').count(), 1);
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('semanticore:tern-vocabulary-struck'))), { worker: { [text]: true } });
  await page.click('#undo');
  assert.equal(await page.locator('#t-worker .w.struck').count(), 0);
  assert.equal(await row.textContent(), text);
  assert.equal((await page.locator('#t-worker h3').textContent()).trim(), text, 'the heading is not capitalized');
  assert.deepEqual(errors, []);
});

test('two roles of one kind with the same word are flagged in the sidebar and headings', { skip }, async () => {
  const { page, errors } = await open(build('queue-conflict', load('../examples/queue.json')));
  await page.fill('#write-worker', 'queue');
  const nav = (t) => page.locator(`nav.toc a[href="#t-${t}"]`).locator('..');
  assert.ok(await nav('worker').evaluate((li) => li.classList.contains('conflict')));
  assert.ok(await nav('queue').evaluate((li) => li.classList.contains('conflict')));
  assert.match(await page.locator('nav.toc a[href="#t-worker"]').getAttribute('title'), /queue/);
  assert.equal(await page.locator('#t-queue .sc-conflict').isVisible(), true);
  await page.fill('#write-worker', '');
  assert.ok(!(await nav('worker').evaluate((li) => li.classList.contains('conflict'))));
  assert.equal(await page.locator('.sc-conflict:not([hidden])').count(), 0);
  assert.deepEqual(errors, []);
});

test('an adjective role never pluralizes, and participle keys start as adjectives', { skip }, async () => {
  const { page, errors } = await open(build('queue-pos', load('../examples/queue.json')));
  const plural = page.locator('a.r[data-r="job"][data-plural="1"]').first();
  await page.locator('#t-job .rows .w:not(.keep)').first().click();
  const word = (await page.locator('#t-job .rows .w.picked').textContent()).trim();
  assert.notEqual((await plural.textContent()).toLowerCase(), word);
  await page.click('#t-job .sc-pos');
  assert.equal(await page.locator('#t-job .sc-pos').textContent(), 'adjective');
  assert.equal((await plural.textContent()).toLowerCase(), word);
  await page.click('#undo');
  assert.equal(await page.locator('#t-job .sc-pos').textContent(), 'noun');

  const sc = await open(build('semanticore-pos', load('../examples/semanticore.json')));
  assert.equal(await sc.page.locator('#t-kept .sc-pos').textContent(), 'adjective');
  assert.equal(await sc.page.locator('#t-role .sc-pos').textContent(), 'noun');
  assert.deepEqual([...errors, ...sc.errors], []);
});

test('notes beside the word bank persist and undo as one step per focus', { skip }, async () => {
  const { page, errors } = await open(build('queue-notes', load('../examples/queue.json')));
  const box = page.locator('#t-worker .sc-notes');
  await box.click();
  await box.pressSequentially('too corporate');
  await box.blur();
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('semanticore:tern-vocabulary-notes'))), { worker: 'too corporate' });
  await page.click('#undo');
  assert.equal(await box.inputValue(), '');
  await page.reload();
  assert.equal(await page.locator('#t-worker .sc-notes').inputValue(), '');
  assert.deepEqual(errors, []);
});

test('slash then typing scrolls to the role whose current word matches', { skip }, async () => {
  const { page, errors } = await open(build('queue-search', load('../examples/queue.json')));
  await page.locator('#t-worker .rows .w:not(.keep)').first().click();
  const word = (await page.locator('#t-worker .rows .w.picked').textContent()).trim();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.keyboard.press('/');
  await page.keyboard.type(word.slice(0, 4), { delay: 20 });
  await page.waitForTimeout(700);
  const top = await page.locator('#t-worker').evaluate((el) => el.getBoundingClientRect().top);
  assert.ok(top > 0 && top < 800, `worker block in view, top=${top}`);
  assert.ok(await page.locator('#t-worker.sc-flash').count() === 1);
  assert.deepEqual(errors, []);
});

test('controls named after a role show that role’s current word', { skip }, async () => {
  const { page, errors } = await open(build('semanticore-ui', load('../examples/semanticore.json')));
  const click = (term, word) => page.locator(`.term[data-term="${term}"] .rows .w`, { hasText: new RegExp(`^${word}`) }).first().click();
  await click('v-enshrine', 'freeze');
  assert.equal(await page.locator('#t-role .sc-lock').textContent(), 'freeze');
  await click('enshrined', 'frozen');
  await click('role', 'concept');
  await page.click('#t-role .sc-lock');
  assert.equal(await page.locator('#t-role .sc-lock').textContent(), 'frozen');
  await click('informal', 'loose');
  assert.equal(await page.locator('#t-role .sc-informal [data-ui]').textContent(), 'loose');
  assert.equal(await page.locator('#t-role .sc-important [data-ui]').textContent(), 'important');
  assert.deepEqual(errors, []);
});

test('the concepts heading follows the role role’s word', { skip }, async () => {
  const { page, errors } = await open(build('semanticore-concepts', load('../examples/semanticore.json')));
  assert.equal(await page.locator('nav.toc .grp [data-ui="concepts"]').textContent(), 'concepts');
  await page.locator('#t-role .rows .w', { hasText: /^slot/ }).first().click();
  assert.equal(await page.locator('nav.toc .grp [data-ui="concepts"]').textContent(), 'slots');
  await page.locator('#t-role .rows .w', { hasText: /^concept/ }).first().click();
  assert.equal(await page.locator('h2#concepts').textContent(), 'Concepts');
  const q = await open(build('queue-concepts', load('../examples/queue.json')));
  assert.equal(await q.page.locator('nav.toc .grp [data-ui="concepts"]').textContent(), 'concepts');
  assert.deepEqual([...errors, ...q.errors], []);
});

test('a written word already on the list clears the box and picks the button', { skip }, async () => {
  const { page, errors } = await open(build('queue-writein-match', load('../examples/queue.json')));
  const word = (await page.locator('#t-worker .rows .w:not(.keep)').nth(3).textContent()).trim();
  await page.fill('#write-worker', word.toUpperCase());
  await page.press('#write-worker', 'Enter');
  assert.equal(await page.locator('#write-worker').inputValue(), '');
  assert.equal((await page.locator('#t-worker .rows .w.picked').textContent()).trim(), word);
  assert.ok(await page.locator('#t-worker .rows .w.picked').evaluate((b) => b.classList.contains('chosen')));
  assert.equal((await page.evaluate(() => JSON.parse(localStorage.getItem('semanticore:tern-vocabulary-written')))).worker, undefined);
  await page.click('#undo');
  assert.notEqual(await page.locator('#mine td.mine[data-for="worker"]').textContent(), word);
  await page.fill('#write-worker', 'zzyzx');
  await page.press('#write-worker', 'Enter');
  assert.equal(await page.locator('#write-worker').inputValue(), 'zzyzx');
  assert.deepEqual(errors, []);
});
