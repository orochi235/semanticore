#!/usr/bin/env node
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, statSync, readdirSync, copyFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { render } from '../src/render.js';
import { validate } from '../src/validate.js';

const here = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(join(here, p), 'utf8');

export const PAGES = [
  { out: 'index.html', src: 'pages/index.html', title: 'semanticore', nav: 'Home' },
  { out: 'docs/process.html', src: 'pages/process.html', title: 'The process', nav: 'Process' },
  { out: 'docs/page.html', src: 'pages/page.html', title: 'The naming page', nav: 'The page' },
  { out: 'docs/cli.html', src: 'pages/cli.html', title: 'Command line', nav: 'CLI' },
];
const EXAMPLE = { out: 'example/index.html', nav: 'Example' };
const REPO = 'https://github.com/orochi235/semanticore';
const DEFAULT_JOB =join(here, '../examples/queue.json');

const up = (out) => '../'.repeat(out.split('/').length - 1);

function wrap(p, body) {
  const root = up(p.out);
  const nav = [...PAGES, EXAMPLE].map((q) =>
    `<a href="${root}${q.out}"${q.out === p.out ? ' aria-current="page"' : ''}>${q.nav}</a>`).join('');
  const title = p.out === 'index.html' ? p.title : `${p.title} · semanticore`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<link rel="stylesheet" href="${root}site.css">
</head>
<body>
<header class="site-nav"><a class="brand" href="${root}index.html">semanticore</a><nav>${nav}<a href="${REPO}">GitHub</a></nav></header>
<main>
${body}
</main>
</body>
</html>
`;
}

const BANNER = `<div class="sc-site-banner"><a href="${up(EXAMPLE.out)}index.html">semanticore</a> example: picks, undo and snapshots work here; chat needs <code>semanticore serve</code>.</div>
<style>.sc-site-banner{background:var(--code-bg);color:var(--muted);font:14px/1.4 system-ui,sans-serif;padding:8px 16px;border-bottom:1px solid var(--rule)}.sc-site-banner a{color:var(--accent-ink)}</style>`;

function example(jobPath) {
  const job = JSON.parse(readFileSync(jobPath, 'utf8'));
  const { errors } = validate(job, { base: dirname(jobPath) });
  if (errors.length) throw new Error(`example job ${jobPath}: ${errors.join('; ')}`);
  return render(job, { base: dirname(jobPath) }).replace(/<body[^>]*>/, (m) => m + BANNER);
}

export function build(outDir, { job = DEFAULT_JOB } = {}) {
  const exampleHtml = example(job);
  rmSync(outDir, { recursive: true, force: true });
  const files = {
    'site.css': read('../src/tokens.css') + read('site.css'),
    ...Object.fromEntries(PAGES.map((p) => [p.out, wrap(p, read(p.src))])),
    [EXAMPLE.out]: exampleHtml,
  };
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(outDir, rel)), { recursive: true });
    writeFileSync(join(outDir, rel), text);
  }
  const img = join(here, 'img');
  const images = existsSync(img) ? readdirSync(img).map((f) => `img/${f}`) : [];
  if (images.length) mkdirSync(join(outDir, 'img'), { recursive: true });
  for (const rel of images) copyFileSync(join(here, rel), join(outDir, rel));
  return [...Object.keys(files), ...images];
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.js': 'text/javascript' };

function preview(dir, port) {
  createServer((req, res) => {
    let p = normalize(join(dir, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    if (!p.startsWith(dir)) { res.writeHead(403).end(); return; }
    if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.html');
    if (!existsSync(p)) { res.writeHead(404).end('not found'); return; }
    res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }).end(readFileSync(p));
  }).listen(port, '::', () => console.log(`http://localhost:${port}/`));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dist = join(here, 'dist');
  for (const f of build(dist)) console.log(`site/dist/${f}`);
  if (process.argv.includes('--serve')) preview(dist, 4871);
}
