import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeLang } from '../src/lang/en.js';

const L = makeLang({ commit: ['commits', 'committed', 'committed', 'committing'] });

test('regular conjugation', () => {
  assert.deepEqual(L.forms('tick'), ['tick', 'ticks', 'ticked', 'ticked', 'ticking']);
  assert.deepEqual(L.forms('push'), ['push', 'pushes', 'pushed', 'pushed', 'pushing']);
  assert.deepEqual(L.forms('bury'), ['bury', 'buries', 'buried', 'buried', 'burying']);
  assert.deepEqual(L.forms('stop'), ['stop', 'stops', 'stopped', 'stopped', 'stopping']);
  assert.deepEqual(L.forms('scale'), ['scale', 'scales', 'scaled', 'scaled', 'scaling']);
  assert.deepEqual(L.forms('tie'), ['tie', 'ties', 'tied', 'tied', 'tying']);
});

test('irregular conjugation, built in and per job', () => {
  assert.deepEqual(L.forms('undo'), ['undo', 'undoes', 'undid', 'undone', 'undoing']);
  assert.equal(L.conjugate('commit', 2), 'committed');
});

test('a regular -ed spelling reads as the participle', () => {
  assert.equal(L.formOf('step', 'stepped'), 3);
  assert.equal(L.formOf('forget', 'forgot'), 2);
  assert.equal(L.formOf('step', 'Steps'), 1);
});

test('plurals', () => {
  assert.deepEqual(['axis', 'index', 'batch', 'query', 'job'].map(L.plural), ['axes', 'indices', 'batches', 'queries', 'jobs']);
  assert.equal(L.plural('jargon'), 'jargons', 'a counted use needs a real plural: four consistent jargons');
});

test('articles follow the first sound', () => {
  assert.deepEqual(['operation', 'unit', 'hour', 'patch', 'euler', 'honor'].map(L.article), ['an', 'a', 'an', 'a', 'a', 'an']);
});
