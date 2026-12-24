import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { validate } from '../src/validate.js';

const load = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const fixture = () => load('../examples/queue.json');
const errorsOf = (job) => validate(job).errors;
const pickable = (job) => job.roles.find((r) => r.kind === 'noun');

for (const f of [...readdirSync(new URL('../examples/', import.meta.url)).filter((f) => f.endsWith('.json') && !f.endsWith('.picks.json') && !f.endsWith('.chat.json')).map((f) => `../examples/${f}`), '../reference/2026-09-15-vocabulary.json']) {
  test(`${f} validates`, () => assert.deepEqual(validate(load(f), { base: new URL('.', new URL(f, import.meta.url)).pathname }).errors, []));
}

test('a duplicate within a role fails', () => {
  const job = fixture();
  const g = pickable(job).groups;
  g[1].words[0] = { ...g[0].words[0] };
  assert.match(errorsOf(job).join('\n'), /appears twice/);
});

test('a candidate equal to a role key warns and does not fail', () => {
  const job = fixture();
  const [a, b] = job.roles.filter((r) => r.kind === 'noun');
  a.groups[0].words[0] = { word: b.key, star: false };
  a.groups[0].words[1] = { word: a.key, star: false };
  const { errors, warnings } = validate(job);
  assert.deepEqual(errors, []);
  assert.match(warnings.join('\n'), new RegExp(`candidate "${b.key}" is another role's key`));
  assert.match(warnings.join('\n'), new RegExp(`candidate "${a.key}" repeats its own incumbent`));
});

test('a candidate equal to the incumbent warns when the incumbent differs from the key', () => {
  const job = fixture();
  const a = job.roles.find((r) => r.kind === 'noun');
  a.was = 'Card';
  a.groups[0].words[0] = { word: 'card', star: false };
  assert.match(validate(job).warnings.join('\n'), /candidate "card" repeats its own incumbent/);
});

test('a noun needs its incumbent, and a verb does not', () => {
  const job = fixture();
  assert.ok(job.verbs.length && job.verbs.every((v) => !('was' in v)));
  assert.deepEqual(errorsOf(job), []);
  const a = job.roles.find((r) => r.kind === 'noun');
  delete a.was;
  assert.deepEqual(errorsOf(job), [`role ${a.key}: missing was`]);
});

test('a role with no math group fails', () => {
  const job = fixture();
  const r = pickable(job);
  r.groups.find((g) => g.field === 'math').field = 'mathematics';
  assert.match(errorsOf(job).join('\n'), /no math group/);
});

test('a default absent from its words fails unless written', () => {
  const job = fixture();
  const r = pickable(job);
  job.written = [];
  job.defaults = { [r.key]: 'zzyzx' };
  assert.match(errorsOf(job).join('\n'), /is not among its words/);
  job.written = [r.key];
  assert.deepEqual(errorsOf(job), []);
});

test('a @v mark on a word that is not a verb fails', () => {
  const job = fixture();
  pickable(job).gloss.lead += ' Then it zzyzxes@v.';
  assert.match(errorsOf(job).join('\n'), /"zzyzxes@v" names no verb form/);
});

test('a link with an unknown relation or target fails', () => {
  const job = fixture();
  pickable(job).links = [{ rel: 'cousin of', to: 'queue' }, { rel: 'part of', to: 'nowhere' }, { rel: 'part of', to: pickable(job).key }];
  const errors = errorsOf(job).join('\n');
  assert.match(errors, /"cousin of" is not a relation/);
  assert.match(errors, /link to "nowhere" names no role/);
  assert.match(errors, /links to itself/);
});

const EXAMPLES = new URL('../examples/', import.meta.url).pathname;
const illustrated = (illustration) => {
  const job = fixture();
  pickable(job).illustration = illustration;
  return validate(job, { base: EXAMPLES });
};

test('an illustration whose file is missing fails', () => {
  assert.match(illustrated({ src: 'img/nowhere.svg', alt: 'x' }).errors.join('\n'), /img\/nowhere\.svg: no such file/);
});

test('an illustration without alt text fails', () => {
  assert.match(illustrated({ src: 'img/history.svg', alt: '' }).errors.join('\n'), /illustration: missing alt/);
});

test('an illustration of an unsupported type fails', () => {
  assert.match(illustrated({ src: 'history.json', alt: 'x' }).errors.join('\n'), /illustration: history\.json is not svg, png, jpg, jpeg, webp or gif/);
});

test('an illustration checks out against the job directory', () => {
  assert.deepEqual(illustrated({ src: 'img/history.svg', alt: 'x' }).errors, []);
});
