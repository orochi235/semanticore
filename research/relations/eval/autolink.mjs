// Propose relation links for a job's concepts with claude -p, check them, and score against the job's own links.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { RELATIONS } from '../../../src/relations.js';

const [jobPath, outDir, model = 'sonnet'] = process.argv.slice(2);
const job = JSON.parse(readFileSync(jobPath, 'utf8'));
// The doc's example column quotes links from the example jobs, so it is cut: it would hand over the answers.
const doc = readFileSync(new URL('../../../relations.md', import.meta.url), 'utf8');
const table = doc.slice(doc.indexOf('### '), doc.indexOf('## Marginal cases')).split('\n').map((l) => (l.startsWith('|') ? l.split(' | ').slice(0, 4).join(' | ') + ' |' : l)).join('\n');
const pk = (r) => (r.kind === 'verb' || r.kind === 'operation' ? `v-${r.key}` : r.key);
const all = [...job.roles, ...(job.verbs || [])];
const concepts = all.map((r) => `- ${pk(r)} (${r.kind}): ${r.description}. ${r.gloss.lead} ${r.gloss.items.join(' ')}`.replace(/<[^>]+>/g, '')).join('\n');
const truth = all.flatMap((r) => (r.links || []).map((l) => ({ from: pk(r), rel: l.rel, to: l.to })));

const ask = (label, prompt) => {
  const t = Date.now();
  process.stdout.write(`${label}… `);
  const res = spawnSync('claude', ['-p', prompt, '--output-format', 'json', '--model', model, '--setting-sources', 'project', '--strict-mcp-config'], { encoding: 'utf8', maxBuffer: 1e8, cwd: outDir });
  const out = JSON.parse(res.stdout);
  const u = out.usage || {};
  console.log(`${((Date.now() - t) / 1000).toFixed(1)}s, in ${u.input_tokens + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0)} out ${u.output_tokens}`);
  const text = out.result;
  return JSON.parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1));
};

const axes = `The relations are grouped into axes. Each axis is one question about two concepts (what is it, what is it made of, what condition is it in, what does it point at, what does it need, what does it do to the other, how do they fall in time, can they go together, how is it made real), and its relations run from one end of the answers to the other. For every pair of concepts, go through all nine questions; for each question whose answer is a real relation between the two, pick the one relation on that axis that fits best. Do not skip the time and contrast axes: pairs of states, alternatives between verbs, and what replaces or overrides what are easy to miss.`;
const rules = `Rules: a link must hold from both ends (read it forward, then read it back with the inverse name). When two relations both hold, use the narrower one. Leave a pair unlinked rather than stretch a relation to fit. Use only relation names from the first column. Keys are exactly as listed; verbs and operations start with v-. Never link a concept to itself.`;

const proposed = ask('propose', `You are linking the concepts of a naming job with semantic relations.\n\n${table}\n\nConcepts:\n${concepts}\n\n${axes}\n\n${rules}\n\nReply with only a JSON array of {"from","axis","rel","to"} objects, one per link, and nothing else.`);
writeFileSync(`${outDir}/proposed.json`, JSON.stringify(proposed, null, 1));

const checked = process.env.CHECK ? ask('check', `Below are proposed semantic links between concepts. Check each one.\n\n${table}\n\nConcepts:\n${concepts}\n\nProposed links:\n${JSON.stringify(proposed)}\n\n${rules}\n\nFor each link, read it forward and backward with the inverse name. Keep it if both readings are true of these concepts as glossed; replace the relation with a narrower one if one fits; drop it otherwise. Reply with only a JSON array of {"from","rel","to","verdict"} where verdict is "keep", "narrowed from <old rel>" or "drop", covering every proposed link, and nothing else.`) : proposed.map((l) => ({ ...l, verdict: 'keep' }));
writeFileSync(`${outDir}/checked.json`, JSON.stringify(checked, null, 1));

const SYM = new Set(Object.entries(RELATIONS).filter(([a, b]) => a === b).map(([a]) => a));
const norm = (l) => (SYM.has(l.rel) && l.to < l.from ? { from: l.to, rel: l.rel, to: l.from } : l);
const pair = (l) => [l.from, l.to].sort().join('~');
const score = (name, links) => {
  const bad = links.filter((l) => !RELATIONS[l.rel] || !all.some((r) => pk(r) === l.to) || !all.some((r) => pk(r) === l.from));
  const L = links.map(norm), T = truth.map(norm);
  const same = L.filter((l) => T.some((t) => t.from === l.from && t.to === l.to && t.rel === l.rel));
  const otherRel = L.filter((l) => !same.includes(l) && T.some((t) => pair(t) === pair(l)));
  const extra = L.filter((l) => !T.some((t) => pair(t) === pair(l)));
  const missed = T.filter((t) => !L.some((l) => pair(t) === pair(l)));
  console.log(`\n${name}: ${links.length} links · ${same.length} match the hand links exactly · ${otherRel.length} same pair, different relation · ${extra.length} pairs the hand links don't have · ${missed.length} hand links missed · ${bad.length} invalid`);
  return { same, otherRel, extra, missed, bad };
};
const s1 = score('proposed', proposed);
const s2 = process.env.CHECK ? score('after check', checked.filter((l) => l.verdict !== 'drop')) : null;
writeFileSync(`${outDir}/score.json`, JSON.stringify({ truth, s1, s2 }, null, 1));
