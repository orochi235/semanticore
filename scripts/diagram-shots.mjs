// Screenshot each example job's whole map, its pane's height cap lifted, and one role's diagram,
// light and dark, into out/shots/.
// Usage: node scripts/diagram-shots.mjs [job.json ...] [--role <key>]
// The directory is emptied on every run, so it holds only the latest set.
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { render } from '../src/render.js';

const args = process.argv.slice(2);
const at = args.indexOf('--role');
const role = at >= 0 ? args.splice(at, 2)[1] : null;
const jobs = args.length ? args : ['examples/queue.json', 'examples/history.json', 'examples/semanticore.json'];
const dir = 'out/shots';
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });

const browser = await chromium.launch();
for (const [i, path] of jobs.entries()) {
  const name = basename(path, '.json');
  const html = join(dir, `${name}.html`);
  writeFileSync(html, render(JSON.parse(readFileSync(path, 'utf8')), { base: dirname(resolve(path)) }));
  for (const scheme of ['light', 'dark']) {
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 }, colorScheme: scheme, deviceScaleFactor: 2 });
    await page.goto(pathToFileURL(html).href);
    await page.evaluate(() => document.fonts.ready);
    await page.addStyleTag({ content: '.sc-map { max-height: none; }' });
    const map = page.locator('.sc-map');
    if (await map.count()) await map.screenshot({ path: join(dir, `${name}-map-${scheme}.png`) });
    const key = role || await page.evaluate(() => {
      const all = [...document.querySelectorAll('.term')].map((s) => [s.getAttribute('data-term'), s.querySelectorAll('.gloss .sc-node').length]);
      return all.sort((a, b) => b[1] - a[1])[0]?.[0];
    });
    const gloss = page.locator(`.term[data-term="${key}"] .gloss`);
    if (key && await gloss.count()) await gloss.screenshot({ path: join(dir, `${name}-${key}-${scheme}.png`) });
    await page.close();
  }
  console.log(`${i + 1}/${jobs.length} ${name}`);
}
await browser.close();
