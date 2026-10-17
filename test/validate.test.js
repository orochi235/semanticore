import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { validate } from '../src/validate.js';

const load = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const fixture = () => load('../examples/queue.json');
const errorsOf = (job) => validate(job).errors;
const pickable = (job) => job.roles.find((r) => r.kind === 'noun');

for (const f of [...readdirSync(new URL('../examples/', import.meta.url)).filter((f) => f.endsWith('.json') && !f.endsWith('.picks.json') && !f.endsWith('.chat.json')).map((f) => `../examples/${f}`), '../reference/2026-09-15-vocabulary.json']) {
  test(`${f} validates`, () => assert.deepEqual(errorsOf(load(f)), []));
}

test('nineteen words warns and does not fail', () => {
  const job = fixture();
  pickable(job).groups[0].words.pop();
  const { errors, warnings } = validate(job);
  assert.deepEqual(errors, []);
  assert.match(warnings.join('\n'), /19 words, expected 20/);
});

test('twenty-one words warns and does not fail', () => {
  const job = fixture();
  pickable(job).groups[0].words.push({ word: 'zzyzx', star: false });
  const { errors, warnings } = validate(job);
  assert.deepEqual(errors, []);
  assert.match(warnings.join('\n'), /21 words, expected 20/);
});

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
