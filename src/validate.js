import { makeLang } from './lang/en.js';
import { findMarks, resolveMark } from './marks.js';
import { RELATIONS } from './relations.js';
import { checkIllustration } from './illustrate.js';

const LANGS = { en: makeLang };

export function langFor(job) {
  const make = LANGS[job.lang || 'en'];
  if (!make) throw new Error(`no language module for "${job.lang}"`);
  return make(job.irregular);
}

export function indexJob(job) {
  const lang = langFor(job);
  const roles = job.roles || [];
  const verbs = job.verbs || [];
  return {
    lang,
    roles,
    verbs,
    nouns: roles.filter((r) => r.kind !== 'fixed'),
    fixed: roles.filter((r) => r.kind === 'fixed'),
    host: verbs.filter((v) => v.kind === 'verb'),
    ops: verbs.filter((v) => v.kind === 'operation'),
    byPickKey: new Map([...roles.map((r) => [r.key, r]), ...verbs.map((v) => [`v-${v.key}`, v])]),
  };
}

export const words = (role) => (role.groups || []).flatMap((g) => g.words.map((w) => w.word));

// Every HTML string in the job that may carry inline marks, with a label for error messages.
function proseStrings(job) {
  const out = [];
  for (const r of [...(job.roles || []), ...(job.verbs || [])]) {
    out.push([`${r.key} gloss`, r.gloss?.lead || '']);
    (r.gloss?.items || []).forEach((it, i) => out.push([`${r.key} gloss item ${i + 1}`, it]));
    if (r.illustration?.caption) out.push([`${r.key} illustration caption`, r.illustration.caption]);
  }
  (job.relations || []).forEach((r, i) => out.push([`relation ${i + 1}`, `${r.formula} ${r.gloss}`]));
  (job.algebra || []).forEach((a) => out.push([`algebra ${a.key}`, a.body]));
  for (const [k, p] of Object.entries(job.prose || {})) if (p) out.push([`prose ${k}`, p.body]);
  for (const [k, v] of Object.entries(job.header || {})) out.push([`header ${k}`, v]);
  return out;
}

export function validate(job, { base } = {}) {
  const errors = [];
  const warnings = [];
  const err = (m) => errors.push(m);

  for (const f of ['title', 'status', 'date']) if (typeof job[f] !== 'string' || !job[f]) err(`job: missing ${f}`);
  if (!Array.isArray(job.roles) || !job.roles.length) { err('job: no roles'); return { errors, warnings }; }
  if (!Array.isArray(job.fields)) err('job: fields must be a list');
  if (job.diagrams !== undefined && (!Array.isArray(job.diagrams) || job.diagrams.some((d) => !['map', 'roles'].includes(d)))) err('job: diagrams must be a list of "map" and "roles"');

  let index;
  try { index = indexJob(job); } catch (e) { err(e.message); return { errors, warnings }; }

  const nounKeys = new Set();
  const verbKeys = new Set();
  const allKeys = new Set();
  for (const r of job.roles) {
    if (!/^[a-z][a-z0-9-]*$/.test(r.key || '')) err(`role "${r.key}": key must be lowercase letters, digits and hyphens`);
    if (!['noun', 'fixed'].includes(r.kind)) err(`role ${r.key}: kind must be noun or fixed, not ${r.kind}`);
    if (nounKeys.has(r.key)) err(`role ${r.key}: duplicate key`);
    if (r.pos !== undefined && !['noun', 'adjective'].includes(r.pos)) err(`role ${r.key}: pos must be noun or adjective, not ${r.pos}`);
    nounKeys.add(r.key); allKeys.add(r.key);
  }
  for (const v of job.verbs || []) {
    if (!/^[a-z][a-z0-9-]*$/.test(v.key || '')) err(`verb "${v.key}": key must be lowercase letters, digits and hyphens`);
    if (!['verb', 'operation'].includes(v.kind)) err(`verb ${v.key}: kind must be verb or operation, not ${v.kind}`);
    if (verbKeys.has(v.key)) err(`verb ${v.key}: duplicate key`);
    if (!v.signature) err(`verb ${v.key}: missing signature`);
    verbKeys.add(v.key); allKeys.add(v.key);
  }

  for (const r of [...job.roles, ...(job.verbs || [])]) {
    const label = `${r.kind === 'noun' || r.kind === 'fixed' ? 'role' : r.kind} ${r.key}`;
    const isVerb = r.kind === 'verb' || r.kind === 'operation';
    for (const f of ['title', ...(isVerb ? [] : ['was']), 'description']) if (!r[f]) err(`${label}: missing ${f}`);
    if (!r.gloss || typeof r.gloss.lead !== 'string') err(`${label}: missing gloss.lead`);
    if (r.illustration) {
      const ill = checkIllustration(r.illustration, base, label);
      ill.errors.forEach(err);
      warnings.push(...ill.warnings);
    }
    const self = isVerb ? `v-${r.key}` : r.key;
    for (const l of r.links || []) {
      if (!Object.hasOwn(RELATIONS, l.rel)) err(`${label}: "${l.rel}" is not a relation; see relations.md`);
      if (!index.byPickKey.has(l.to)) err(`${label}: link to "${l.to}" names no role (verbs are v-<key>)`);
      else if (l.to === self) err(`${label}: links to itself`);
    }
    if (r.kind === 'fixed') {
      if (r.groups?.length) err(`${label}: a fixed role has no candidates`);
      continue;
    }
    const ws = words(r);
    const seen = new Set();
    for (const w of ws) {
      if (seen.has(w)) err(`${label}: "${w}" appears twice`);
      seen.add(w);
      if (w === r.key || (!isVerb && w === String(r.was).toLowerCase())) warnings.push(`${label}: candidate "${w}" repeats its own incumbent`);
      else if (allKeys.has(w)) warnings.push(`${label}: candidate "${w}" is another role's key; picking it reads as that role`);
      if (w !== w.toLowerCase() || !w.trim()) err(`${label}: candidate "${w}" must be lowercase`);
    }
    if (!(r.groups || []).some((g) => g.field === 'math')) err(`${label}: no math group`);
    const stars = (r.groups || []).flatMap((g) => g.words).filter((w) => w.star).length;
    if (!stars) warnings.push(`${label}: nothing starred`);
  }

  for (const s of job.sets || []) {
    if (!index.nouns.some((r) => r.key === s.role)) err(`sets: "${s.role}" is not a pickable noun role`);
    for (const f of Object.keys(s.words || {})) if (!job.fields.includes(f)) err(`sets ${s.role}: "${f}" is not in fields`);
  }

  const written = new Set(job.written || []);
  for (const [key, word] of Object.entries(job.defaults || {})) {
    const role = index.byPickKey.get(key);
    if (!role) { err(`defaults: "${key}" names no role (verbs are v-<key>)`); continue; }
    if (role.kind === 'fixed') { err(`defaults: ${key} is fixed`); continue; }
    if (!words(role).includes(word) && word !== role.key && !written.has(key)) err(`defaults: ${key} = "${word}" is not among its words; list "${key}" in written if it is a write-in`);
  }
  for (const key of written) if (!(job.defaults || {})[key]) err(`written: "${key}" has no default`);

  for (const a of job.algebra || []) if (!allKeys.has(a.key)) warnings.push(`algebra: "${a.key}" is not a role key`);

  for (const [where, html] of proseStrings(job)) {
    for (const m of findMarks(html)) {
      if (!resolveMark(m.word, m.sense, index)) err(`${where}: "${m.word}@${m.sense}" names no ${m.sense === 'v' ? 'verb' : 'noun'} form`);
    }
  }
  for (const [key, token] of [['relations', '<?relations?>'], ['map', '<?map?>'], ['algebraIntro', '<?algebra?>']]) {
    const p = job.prose?.[key];
    if (p && !p.body.includes(token)) warnings.push(`prose ${key}: no ${token} placeholder; the block goes after the body`);
  }

  return { errors, warnings };
}
