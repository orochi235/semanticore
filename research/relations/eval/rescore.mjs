// Score a proposal file against a job's current links, folding old relation names into the core list.
import { existsSync, readFileSync } from 'node:fs';
import { AXES, RELATIONS } from '../../../src/relations.js';
const [jobPath, propPath] = process.argv.slice(2);
const FOLD = { 'special case of': 'kind of', 'variant of': 'kind of', 'synonym of': 'same as', 'alias of': 'same as', 'aspect of': 'attribute of',
  'portion of': 'part of', 'layer of': 'part of', 'step of': 'part of', 'entry in': 'member of', 'phase of': 'state of', 'measure of': 'attribute of',
  'unit of': 'attribute of', 'value of': 'attribute of', 'limit of': 'constrains', 'names': 'identifies', 'indexes': 'identifies', 'view of': 'derived from',
  'snapshot of': 'derived from', 'copy of': 'derived from', 'version of': 'derived from', 'fork of': 'derived from', 'encoding of': 'implements',
  'depends on': 'requires', 'configures': 'constrains', 'parameter of': 'constrains', 'schedules': 'constrains', 'prevents': 'constrains',
  'transforms': 'modifies', 'extends': 'modifies', 'ends': 'consumes', 'merges': 'consumes', 'deprecates': 'supersedes', 'successor of': 'precedes',
  'opposite of': 'mutually exclusive with', 'fallback for': 'alternative to', 'realizes': 'implements', 'wraps': 'implements', 'adapter for': 'implements', 'shorthand for': 'same as', 'reads': 'consumes', 'contained in': 'member of' };
const job = JSON.parse(readFileSync(jobPath, 'utf8'));
const pk = (r) => (r.kind === 'verb' || r.kind === 'operation' ? `v-${r.key}` : r.key);
const truth = [...job.roles, ...(job.verbs || [])].flatMap((r) => (r.links || []).map((l) => ({ from: pk(r), rel: l.rel, to: l.to })));
const raw = JSON.parse(readFileSync(propPath, 'utf8'));
const unfoldable = raw.filter((l) => !RELATIONS[l.rel] && !FOLD[l.rel]);
const links = raw.filter((l) => RELATIONS[l.rel] || FOLD[l.rel]).map((l) => ({ ...l, rel: RELATIONS[l.rel] ? l.rel : FOLD[l.rel] }));
const SYM = new Set(Object.entries(RELATIONS).filter(([a, b]) => a === b).map(([a]) => a));
const norm = (l) => (SYM.has(l.rel) && l.to < l.from ? { ...l, from: l.to, to: l.from } : l);
const pair = (l) => [l.from, l.to].sort().join('~');
const L = links.map(norm), T = truth.map(norm);
const same = L.filter((l) => T.some((t) => t.from === l.from && t.to === l.to && t.rel === l.rel));
const other = L.filter((l) => !same.includes(l) && T.some((t) => pair(t) === pair(l)));
const extra = L.filter((l) => !T.some((t) => pair(t) === pair(l)));
const missed = T.filter((t) => !L.some((l) => pair(t) === pair(l)));
console.log(`${raw.length} proposed (${unfoldable.length} with no core relation: ${unfoldable.map((l) => l.rel).join(', ')}) · ${same.length} exact · ${other.length} same pair, other relation · ${extra.length} extra · ${missed.length}/${T.length} hand links missed`);

// The same links scored by group rather than label: a shared pair counts when both relations fall on one axis, or in one
// cluster of the matrix's k=9 Ward clustering (out/analysis.json, from matrix/analyze.py). Long-list names are looked up in
// the clustering before folding, since it clusters all of them.
const axisOf = Object.fromEntries(AXES.flatMap(([axis, , rels]) => rels.map(([r]) => [r, axis])));
const analysis = existsSync(new URL('../out/analysis.json', import.meta.url)) ? JSON.parse(readFileSync(new URL('../out/analysis.json', import.meta.url), 'utf8')) : null;
const clusterOf = analysis && Object.fromEntries(analysis.names.map((n, i) => [n, analysis.k9[i]]));
const rawRel = new Map(raw.map((l) => [`${l.from}|${l.to}`, l.rel]));
const shared = L.filter((l) => T.some((t) => pair(t) === pair(l)));
const byGroup = (name, groupOf, rawName = (l) => l.rel) => {
  const hit = shared.filter((l) => T.some((t) => pair(t) === pair(l) && groupOf[rawName(l)] === groupOf[t.rel]));
  const counts = {};
  for (const t of T) counts[groupOf[t.rel]] = (counts[groupOf[t.rel]] || 0) + 1;
  const chance = Object.values(counts).reduce((s, c) => s + (c / T.length) ** 2, 0);
  console.log(`by ${name.padEnd(7)} ${String(hit.length).padStart(2)}/${shared.length} shared pairs agree (chance ${(100 * chance).toFixed(0).padStart(2)}%)`);
};
console.log(`by label   ${String(same.length).padStart(2)}/${shared.length} shared pairs agree`);
byGroup('axis', axisOf);
if (clusterOf) byGroup('cluster', clusterOf, (l) => (clusterOf[rawRel.get(`${l.from}|${l.to}`)] !== undefined ? rawRel.get(`${l.from}|${l.to}`) : l.rel));
