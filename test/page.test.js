import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { render, slug } from '../src/render.js';

const load = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const EXAMPLES = new URL('../examples/', import.meta.url).pathname;
const dir = mkdtempSync(join(tmpdir(), 'semanticore-'));
function build(name, job) {
  const path = join(dir, `${name}.html`);
  writeFileSync(path, render(job, { base: EXAMPLES }));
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
  const html = render(load('../examples/history.json'), { base: EXAMPLES });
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

test('an settled role ignores clicks, survives reset and clear, and undoes', { skip }, async () => {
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

test('x over a word crosses it off, blocks picking it, and undoes', { skip }, async () => {
  const { page, errors } = await open(build('queue-strike', load('../examples/queue.json')));
  const word = page.locator('#t-worker .rows .w:not(.keep)').first();
  const text = (await word.textContent()).trim();
  await word.click();
  await word.hover();
  await page.keyboard.press('x');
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
  await click('v-settle', 'freeze');
  assert.equal(await page.locator('#t-role .sc-lock').textContent(), 'freeze');
  await click('settled', 'frozen');
  await click('role', 'concept');
  await page.click('#t-role .sc-lock');
  assert.equal(await page.locator('#t-role .sc-lock').textContent(), 'frozen');
  await click('informal', 'loose');
  assert.equal(await page.locator('#t-role .sc-informal [data-ui]').textContent(), 'loose');
  assert.equal(await page.locator('#t-role .sc-important [data-ui]').textContent(), 'important');
  assert.deepEqual(errors, []);
});

test('the roles heading follows the role role’s word', { skip }, async () => {
  const { page, errors } = await open(build('semanticore-roles', load('../examples/semanticore.json')));
  assert.equal(await page.locator('nav.toc .grp [data-ui="roles"]').textContent(), 'roles');
  await page.locator('#t-role .rows .w', { hasText: /^slot/ }).first().click();
  assert.equal(await page.locator('nav.toc .grp [data-ui="roles"]').textContent(), 'slots');
  await page.locator('#t-role .rows .w', { hasText: /^concept/ }).first().click();
  assert.equal(await page.locator('h2#roles').textContent(), 'Concepts');
  const q = await open(build('queue-roles', load('../examples/queue.json')));
  assert.equal(await q.page.locator('nav.toc .grp [data-ui="roles"]').textContent(), 'roles');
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
  assert.equal(await page.locator('#write-worker').inputValue(), '');
  assert.equal((await page.locator('#t-worker .w.picked').textContent()).trim(), 'zzyzx');
  assert.deepEqual(errors, []);
});

test('"was" hides while the current word is the incumbent', { skip }, async () => {
  const { page, errors } = await open(build('queue-was', load('../examples/queue.json')));
  const now = page.locator('#t-worker .term-head .now');
  await page.locator('#t-worker .w.keep').click();
  assert.equal(await now.isVisible(), false);
  await page.locator('#t-worker .rows .w:not(.keep)').first().click();
  assert.equal(await now.isVisible(), true);
  assert.equal(await page.locator('#t-v-push .term-head .now').isVisible(), false);
  assert.deepEqual(errors, []);
});

test('informal and important exclude each other', { skip }, async () => {
  const { page, errors } = await open(build('queue-exclusive', load('../examples/queue.json')));
  const inf = page.locator('#t-worker .sc-informal input');
  const imp = page.locator('#t-worker .sc-important input');
  await imp.check();
  await inf.check();
  assert.deepEqual([await inf.isChecked(), await imp.isChecked()], [true, false]);
  await imp.check();
  assert.deepEqual([await inf.isChecked(), await imp.isChecked()], [false, true]);
  await page.click('#undo');
  assert.deepEqual([await inf.isChecked(), await imp.isChecked()], [true, false]);
  assert.deepEqual(errors, []);
});

test('an informal heading is not bold', { skip }, async () => {
  const { page, errors } = await open(build('queue-informal-weight', load('../examples/queue.json')));
  const h3 = page.locator('#t-worker .term-head h3');
  assert.equal(await h3.evaluate((e) => getComputedStyle(e).fontWeight), '600');
  await page.locator('#t-worker .sc-informal input').check();
  assert.equal(await h3.evaluate((e) => getComputedStyle(e).fontWeight), '400');
  assert.deepEqual(errors, []);
});

test('a confirmed informal pick is neutral in the sidebar', { skip }, async () => {
  const { page, errors } = await open(build('queue-informal-nav', load('../examples/queue.json')));
  await page.locator('#t-worker .rows .w:not(.keep)').first().click();
  await page.locator('#t-worker .sc-informal input').check();
  const colors = await page.evaluate(() => {
    const a = document.querySelector('nav.toc a[href="#t-worker"]');
    return [getComputedStyle(a.querySelector('.r')).color, getComputedStyle(a).color];
  });
  assert.equal(colors[0], colors[1]);
  assert.deepEqual(errors, []);
});

test('the incumbent row is labeled with the incumbent role’s word', { skip }, async () => {
  const q = await open(build('queue-incumbent-label', load('../examples/queue.json')));
  assert.equal(await q.page.locator('#t-worker .field [data-ui="incumbent"]').textContent(), 'provisional');
  const sc = await open(build('semanticore-incumbent-label', load('../examples/semanticore.json')));
  const label = sc.page.locator('#t-role .field [data-ui="incumbent"]');
  assert.equal(await label.textContent(), 'provisional');
  await sc.page.locator('#t-incumbent .rows .w', { hasText: /^suggested$/ }).click();
  assert.equal(await label.textContent(), 'suggested');
  assert.deepEqual([...q.errors, ...sc.errors], []);
});

test('f over a word stars it with a filled star; the job’s stars are hollow', { skip }, async () => {
  const { page, errors } = await open(build('queue-stars', load('../examples/queue.json')));
  const plain = page.locator('#t-worker .rows .w:not(.keep):not(.star)').first();
  const jobStar = page.locator('#t-worker .rows .w.star').first();
  const after = (loc) => loc.evaluate((b) => getComputedStyle(b, '::after').content);
  assert.equal(await after(jobStar), '" ☆"');
  const row = page.locator('#mine td.mine[data-for="worker"]');
  const before = await row.textContent();
  await plain.hover();
  await page.keyboard.press('f');
  assert.equal(await after(plain), '" ★"');
  assert.equal(await row.textContent(), before, 'starring does not pick');
  await jobStar.hover();
  await page.keyboard.press('f');
  assert.equal(await after(jobStar), '" ★"');
  await page.click('#undo');
  assert.equal(await after(jobStar), '" ☆"');
  assert.deepEqual(errors, []);
});

test('f stars a word while a write-in is picked, with or without the box focused', { skip }, async () => {
  const { page, errors } = await open(build('queue-stars-writein', load('../examples/queue.json')));
  const [one, two] = [0, 1].map((i) => page.locator('#t-worker .rows .w:not(.keep):not(.star)').nth(i));
  const after = (loc) => loc.evaluate((b) => getComputedStyle(b, '::after').content);
  const wi = page.locator('#write-worker');
  await wi.fill('pal');
  await one.hover();
  await page.keyboard.press('f');
  assert.equal(await after(one), '" ★"', 'stars while the box has focus');
  assert.equal(await wi.inputValue(), 'pal', 'the f does not reach the box');
  await wi.blur();
  await page.waitForTimeout(400);
  await two.hover();
  await page.keyboard.press('f');
  assert.equal(await after(two), '" ★"', 'stars once the box is left');
  assert.equal(await wi.inputValue(), 'pal');
  await wi.focus();
  await page.keyboard.type('fox');
  assert.equal(await wi.inputValue(), 'palfox', 'a pointer resting on a word does not take typed keys');
  assert.equal(await after(two), '" ★"');
  assert.deepEqual(errors, []);
});

test('update files informal roles in their own sidebar section, sorted, above notes', { skip }, async () => {
  const { page, errors } = await open(build('history-filed', load('../examples/history.json')));
  for (const t of ['history', 'batch', 'cursor']) await page.locator(`#t-${t} .sc-informal input`).check();
  const order = () => page.evaluate(() => [...document.querySelectorAll('nav.toc ol > li')].filter((li) => !li.hidden).map((li) => li.textContent.trim()));
  const before = await order();
  assert.ok(!before.includes('informal'), 'ticking alone does not move anything');
  await page.evaluate(() => document.querySelector('.sc-learn').click());
  const after = await order();
  const at = after.indexOf('informal');
  const words = after.slice(at + 1, at + 4);
  assert.deepEqual(words, [...words].sort());
  assert.equal(after[at + 4], 'Notes');
  const body = await page.evaluate(() => [...document.querySelectorAll('main > h2, main > section.term')].map((e) => e.id));
  const h = body.indexOf('informal');
  assert.deepEqual(body.slice(h + 1, h + 4).map((id) => id.slice(2)).sort(), ['batch', 'cursor', 'history']);
  const bodyWords = await page.evaluate((ids) => ids.map((id) => document.querySelector(`#${id} h3`).textContent.trim()), body.slice(h + 1, h + 4));
  assert.deepEqual(bodyWords, words, 'the page and the sidebar list them in the same order');
  await page.reload();
  assert.deepEqual(await order(), after, 'the filing survives a reload');
  assert.deepEqual(errors, []);
});

test('a filled write-in shrinks to a button when left and grows back on focus', { skip }, async () => {
  const { page, errors } = await open(build('queue-writein-fit', load('../examples/queue.json')));
  const wi = page.locator('#write-worker');
  const width = () => wi.evaluate((e) => e.getBoundingClientRect().width);
  await wi.fill('pal');
  const typing = await width();
  await wi.blur();
  await page.waitForTimeout(400);
  assert.ok(await wi.evaluate((e) => e.classList.contains('compact')));
  assert.ok((await width()) < typing, 'narrower once left');
  const button = await page.locator('#t-worker .rows .w:not(.keep)').first().evaluate((b) => b.getBoundingClientRect().height);
  assert.ok(Math.abs((await wi.evaluate((e) => e.getBoundingClientRect().height)) - button) <= 1, 'as tall as a button');
  await wi.focus();
  await page.waitForTimeout(900);
  assert.ok(Math.abs((await width()) - typing) <= 1, 'back to typing width');
  assert.deepEqual(errors, []);
});

test('a tab opened from file:// keeps another tab’s pick when it picks', { skip }, async () => {
  const url = build('two-tabs', load('../examples/history.json'));
  const ctx = await browser.newContext();
  const open = async () => { const p = await ctx.newPage(); await p.goto(url); return p; };
  const click = (page, term, word) => page.locator(`.term[data-term="${term}"] .w`, { hasText: new RegExp(`^${word}$`) }).first().click();
  const stale = await open();
  const fresh = await open();
  await click(fresh, 'history', 'trace');
  await click(stale, 'cursor', 'pointer');
  const picks = (page) => page.evaluate(() => [...document.querySelectorAll('.term .w.picked')].map((b) => `${b.closest('.term').dataset.term}:${b.textContent.trim()}`).sort());
  const reopened = await open();
  const stored = Object.fromEntries((await picks(reopened)).map((p) => p.split(':')));
  await ctx.close();
  assert.equal(stored.history, 'trace');
  assert.equal(stored.cursor, 'pointer');
});

// A role whose title is not its key used to render its heading and nav entry as bare text, so it
// showed neither its pick nor whether it was settled, and looked settled beside the ones that did.
test('every role heading and nav entry is live: shows its pick and its status', { skip }, async () => {
  const job = load('../examples/history.json');
  const role = job.roles.find((r) => r.kind !== 'fixed');
  job.roles.push({ ...role, key: 'zzlate', title: 'Latecomer', was: 'latecomer' });
  const word = role.groups[0].words[1].word;
  const { page, errors } = await open(build('late', job), { storage: { [`semanticore:${slug(job.title)}`]: { [role.key]: word } } });
  const bare = await page.evaluate(() => [...document.querySelectorAll('.term:not(.fixed)')].flatMap((t) => {
    const key = t.getAttribute('data-term');
    const nav = document.querySelector(`nav.toc a[href="#t-${key}"]`);
    return [[key, 'heading', t.querySelector('.term-head h3 .r, .term-head h3 .vb')], [key, 'nav', nav?.querySelector('.r, .vb')]].filter(([, , el]) => !el).map(([k, w]) => `${k} ${w}`);
  }));
  assert.deepEqual(bare, []);
  const late = await page.evaluate(() => { const el = document.querySelector('.term[data-term="zzlate"] h3 .r'); return [el.textContent, getComputedStyle(el).borderTopStyle]; });
  assert.deepEqual(late, ['latecomer', 'dashed'], 'an unpicked role shows its title, outlined');
  assert.equal(await page.evaluate((k) => document.querySelector(`nav.toc a[href="#t-${k}"] .r`).textContent, role.key), word, 'the nav shows the pick');
  assert.deepEqual(errors, []);
});

test('hovering a linked term shows its current word and the first paragraph of its definition', { skip }, async () => {
  const { page, errors } = await open(build('history-tip', load('../examples/history.json')));
  const tip = page.locator('.sc-tip');
  const mention = page.locator('a.r[data-r="edit"]').filter({ hasNot: page.locator('xpath=ancestor::*[@id="t-edit"]') }).first();
  await mention.scrollIntoViewIfNeeded();
  await mention.hover();
  await tip.waitFor({ state: 'visible' });
  assert.equal(await tip.locator('b').textContent(), 'patch');
  assert.match(await tip.locator('p').textContent(), /cannot be split/);
  assert.equal(await tip.locator('ul, .links').count(), 0);

  await page.mouse.move(0, 0);
  await tip.waitFor({ state: 'hidden' });

  await page.locator('#t-edit .w', { hasText: /^delta$/ }).first().click();
  await mention.hover();
  await tip.waitFor({ state: 'visible' });
  assert.equal(await tip.locator('b').textContent(), 'delta');

  // A link to a fixed term gets one too.
  const fixed = page.locator('.page a[href="#t-revision"]:not(nav a):not(#t-revision a)').first();
  await page.mouse.move(0, 0);
  await fixed.scrollIntoViewIfNeeded();
  await fixed.hover();
  await tip.waitFor({ state: 'visible' });
  assert.equal(await tip.locator('b').textContent(), 'revision');
  assert.deepEqual(errors, []);
});

test('an SVG illustration sits in its definition and its labels follow the picks', { skip }, async () => {
  const { page, errors } = await open(build('history-illus', load('../examples/history.json')));
  const svg = page.locator('#t-history .gloss figure.illus svg');
  assert.equal(await svg.getAttribute('role'), 'img');
  assert.match(await svg.getAttribute('aria-label'), /^Three edits in a row/);
  assert.equal(await page.locator('#t-history .gloss > :nth-child(2)').evaluate((e) => e.tagName), 'FIGURE');
  assert.ok(await page.locator('#sc-history-head').count(), 'internal ids carry the term key');

  const labels = () => svg.locator('tspan.r[data-r="edit"]').allTextContents();
  assert.deepEqual(await labels(), ['patch', 'patch', 'patch', 'patch']);
  await page.locator('#t-edit .w', { hasText: /^delta$/ }).first().click();
  assert.deepEqual(await labels(), ['delta', 'delta', 'delta', 'delta']);
  assert.equal(await svg.locator('a, span').count(), 0, 'nothing HTML lands inside the SVG');
  assert.match(await page.locator('#t-history figcaption').textContent(), /starts a \w+ rather than/);
  assert.deepEqual(errors, []);
});

test('diagram boxes show the current word, squeeze a long write-in, and link to their role', { skip }, async () => {
  const { page, errors } = await open(build('queue-diagram', load('../examples/queue.json')));
  const label = (where) => page.locator(`${where} .sc-node[href="#t-lease"] text`);
  assert.equal(await label('.sc-map').textContent(), 'hold', 'recommended pick on load');
  await page.locator('#t-lease .w', { hasText: /^mutex$/ }).click();
  assert.equal(await label('.sc-map').textContent(), 'mutex');
  assert.equal(await label('#t-lease .gloss').textContent(), 'mutex', 'the role’s own diagram follows too');
  assert.ok(await page.evaluate(() => document.querySelector('.sc-map .sc-node[href="#t-lease"]').matches(':has(.r.sub:not(.default))')), 'chosen state reaches the box');

  await page.locator('#write-lease').fill('extraordinarily-long-write-in');
  await page.locator('#write-lease').blur();
  const fit = await label('.sc-map').evaluate((t) => [t.getAttribute('textLength'), +t.getAttribute('data-fit'), t.getBBox().width]);
  assert.equal(+fit[0], fit[1], 'squeezed to the box');
  assert.ok(fit[2] <= fit[1] + 1);

  await page.locator('.sc-map .sc-node[href="#t-job"]').click();
  assert.equal(new URL(page.url()).hash, '#t-job');
  assert.deepEqual(errors, []);
});

test('a long relation, title or map never widens the page or scrolls', { skip }, async () => {
  const job = load('../examples/history.json');
  job.title = 'Supercalifragilisticexpialidocious vocabulary';
  job.relations.push({ formula: `edit = ${Array(30).fill('cursor').join(' + ')}`, gloss: 'long enough to overflow any column' });
  const url = build('wide', job);
  for (const width of [1280, 390]) {
    const { page, errors } = await open(url);
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    const map = await page.evaluate(() => { const m = document.querySelector('.sc-map'); return [m.scrollWidth - m.clientWidth, m.scrollHeight - m.clientHeight]; });
    assert.deepEqual(map, [0, 0], 'the map shows whole, with no scroll box');
    assert.deepEqual(errors, []);
    await page.close();
  }
});
