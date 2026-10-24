#!/usr/bin/env node
// Count the words a codebase leans on: identifier parts in code, words in prose, and type names.
// Usage: node words.mjs <dir> [--top 60] [--json]
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const CODE = new Set(['.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx', '.py', '.rb', '.go', '.rs', '.java', '.kt', '.swift',
  '.c', '.h', '.cc', '.cpp', '.hpp', '.cs', '.m', '.scala', '.ex', '.exs', '.php', '.lua', '.sh', '.zig']);
const PROSE = new Set(['.md', '.markdown', '.txt', '.rst', '.adoc']);
const SKIP_DIRS = new Set(['.git', 'node_modules', 'dist', 'build', 'out', 'target', 'vendor', '.venv', '__pycache__']);
const MAX_BYTES = 1 << 20;
// Types count only where the codebase declares them, so imported library types stay out.
const DECLARED = /^[ \t]*(?:(?:export|default|abstract|declare|public|private|internal|final|sealed|data|open|pub(?:\([a-z]+\))?)\s+)*(?:class|interface|type|struct|enum|trait|protocol|record)\s+([A-Z][A-Za-z0-9]*)(?=\s*[=<{(:]|\s+(?!as\b)[a-z])/gm;

const BLOCK = String.raw`"""[\s\S]*?"""|'''[\s\S]*?'''|/\*[\s\S]*?\*/`;
const QUOTED = String.raw`"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|` + '`(?:\\\\.|[^`\\\\])*`';
const LINE = { '.py': '#', '.rb': '#', '.sh': '#', '.ex': '#', '.exs': '#', '.lua': '--' };

// Comments are prose and string literals are neither, so neither inflates the identifier counts.
export function splitCode(text, ext) {
  const line = (LINE[ext] || '//') + String.raw`[^\n]*`;
  const re = new RegExp(`${BLOCK}|${line}|${QUOTED}`, 'g');
  const prose = [];
  const code = text.replace(re, (m) => {
    if (!/^["'`]/.test(m) || /^("""|''')/.test(m)) prose.push(m);
    return ' ';
  });
  return { code, prose: prose.join('\n') };
}

const STOP = new Set(`the and for are but not you all any can had has have was were with that this from they will would
there their what about which when make like just into your some could them than then now only its over also after how
well way even want because these give most use used uses using here each other more such may should must one two get
gets set sets see does did done been being both same very where while why who whom out off our per via let new
const var function return else elif import export class true false null nil none undefined self def int str string
number boolean bool void public private protected static async await type types interface extends implements default
case switch break continue try catch throw throws finally package func struct impl pub mut use mod match enum trait
require module exports value values data args arg err error opts options name names test tests todo fixme http https
www com org html css src lib index main obj item items list key keys len length size count rather own every
nothing never always without within whether still though since until instead first last next once already another
before whole anything something everything much many few less least made makes put puts call calls called find found
show shows don doesn isn won can't it's describe expect assert equal equals beforeeach aftereach mock spec max min
typeof readonly cannot under left right three json math join promise object`.split(/\s+/));

// fooBarBaz, FooBAR_baz and foo-bar all split into lowercase parts.
export function splitIdentifier(id) {
  return id
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[^A-Za-z]+/)
    .map((p) => p.toLowerCase())
    .filter((p) => p.length >= 3 && !STOP.has(p));
}

function listFiles(dir) {
  try {
    return execFileSync('git', ['ls-files', '-z'], { cwd: dir, encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] })
      .split('\0').filter(Boolean);
  } catch {
    const out = [];
    const walk = (d) => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        if (e.name.startsWith('.') && e.name !== '.') continue;
        if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(join(d, e.name)); }
        else if (e.isFile()) out.push(relative(dir, join(d, e.name)));
      }
    };
    walk(dir);
    return out;
  }
}

export function scan(dir) {
  const words = new Map();
  const types = new Map();
  const declared = new Set();
  const bump = (map, k, field, file) => {
    if (!map.has(k)) map.set(k, { word: k, code: 0, prose: 0, files: new Set() });
    const e = map.get(k);
    e[field]++;
    e.files.add(file);
  };
  for (const file of listFiles(dir)) {
    if (file.split('/').some((p) => SKIP_DIRS.has(p))) continue;
    const ext = extname(file).toLowerCase();
    const kind = CODE.has(ext) ? 'code' : PROSE.has(ext) ? 'prose' : null;
    if (!kind) continue;
    const path = join(dir, file);
    let text;
    try { if (statSync(path).size > MAX_BYTES) continue; text = readFileSync(path, 'utf8'); } catch { continue; }
    let prose = text;
    if (kind === 'code') {
      const parts = splitCode(text, ext);
      prose = parts.prose;
      for (const [, name] of parts.code.matchAll(DECLARED)) declared.add(name);
      for (const [id] of parts.code.matchAll(/[A-Za-z_][A-Za-z0-9_]*/g)) {
        if (/^[A-Z]/.test(id)) bump(types, id, 'code', file);
        for (const p of splitIdentifier(id)) bump(words, p, 'code', file);
      }
    }
    for (const [w] of prose.toLowerCase().matchAll(/[a-z]{3,}/g)) if (!STOP.has(w)) bump(words, w, 'prose', file);
  }
  // A plural folds into its singular when both appear: zones into zone, entries into entry.
  for (const [w, e] of words) {
    const stem = [w.endsWith('ies') && w.slice(0, -3) + 'y', w.endsWith('es') && w.slice(0, -2), !w.endsWith('ss') && w.endsWith('s') && w.slice(0, -1)]
      .find((c) => c && words.has(c));
    if (!stem) continue;
    const into = words.get(stem);
    into.code += e.code; into.prose += e.prose;
    for (const f of e.files) into.files.add(f);
    words.delete(w);
  }
  for (const k of types.keys()) if (!declared.has(k)) types.delete(k);
  const rank = (map) => [...map.values()]
    .map((e) => ({ word: e.word, code: e.code, prose: e.prose, files: e.files.size }))
    .sort((a, b) => b.files - a.files || b.code + b.prose - (a.code + a.prose) || a.word.localeCompare(b.word));
  return { words: rank(words), types: rank(types).map(({ word, code, files }) => ({ type: word, uses: code, files })) };
}

function table(rows, cols) {
  const [first, ...nums] = cols;
  const w = Math.max(first.length, ...rows.map((r) => r[first].length));
  return [[first.padEnd(w), ...nums.map((c) => c.padStart(5))].join('  '),
    ...rows.map((r) => [r[first].padEnd(w), ...nums.map((c) => String(r[c]).padStart(5))].join('  '))].join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const at = args.indexOf('--top');
  const top = at >= 0 ? Number(args.splice(at, 2)[1]) : 60;
  const json = args.includes('--json');
  const dir = args.find((a) => !a.startsWith('--'));
  if (!dir) { console.error('usage: node words.mjs <dir> [--top 60] [--json]'); process.exit(2); }
  const { words, types } = scan(dir);
  const cut = { words: words.slice(0, top), types: types.slice(0, top) };
  if (json) console.log(JSON.stringify(cut, null, 2));
  else console.log(`${table(cut.types, ['type', 'files', 'uses'])}\n\n${table(cut.words, ['word', 'files', 'code', 'prose'])}`);
}
