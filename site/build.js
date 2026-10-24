#!/usr/bin/env node
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, statSync, readdirSync, copyFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { dirname, join, extname, normalize, relative, sep } from 'node:path';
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
const DEFAULT_JOB = join(here, '../examples/queue.json');
const DEFAULT_IMG = join(here, 'img');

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

export function build(outDir, { job = DEFAULT_JOB, img = DEFAULT_IMG } = {}) {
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
  const images = existsSync(img) ? filesUnder(img) : [];
  for (const rel of images) {
    mkdirSync(dirname(join(outDir, 'img', rel)), { recursive: true });
    copyFileSync(join(img, rel), join(outDir, 'img', rel));
  }
  return [...Object.keys(files), ...images.map((rel) => `img/${rel.split(sep).join('/')}`)];
}

const filesUnder = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile())
  .map((e) => relative(dir, join(e.parentPath, e.name)))
  .filter((rel) => !rel.split(sep).some((part) => part.startsWith('.')));

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.js': 'text/javascript' };

export function preview(dir, port) {
  return createServer((req, res) => {
    let path;
    try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); }
    catch { res.writeHead(400).end('bad request'); return; }
    let p = normalize(join(dir, path));
    if (p !== dir && !p.startsWith(dir + sep)) { res.writeHead(403).end(); return; }
    if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.html');
    if (!existsSync(p)) { res.writeHead(404).end('not found'); return; }
    res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }).end(readFileSync(p));
  }).listen(port, '::', function () {
    const { port } = this.address();
    const lan = Object.values(networkInterfaces()).flat().find((a) => a.family === 'IPv4' && !a.internal);
    console.log(`http://localhost:${port}/${lan ? `  http://${lan.address}:${port}/` : ''}`);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dist = join(here, 'dist');
  for (const f of build(dist)) console.log(`site/dist/${f}`);
  if (process.argv.includes('--serve')) preview(dist, 4871);
}
