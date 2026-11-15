import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readJson, writeAtomic } from '../src/store.js';

test('writeAtomic leaves only the target behind', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'semanticore-store-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'a.json');
  writeAtomic(path, '{"n":1}');
  writeAtomic(path, '{"n":2}');
  assert.deepEqual(readJson(path), { n: 2 });
  assert.deepEqual(readdirSync(dir), ['a.json']);
});

test('readJson moves an unreadable file aside instead of letting it be overwritten', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'semanticore-store-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'a.json');
  assert.equal(readJson(path), null);
  writeFileSync(path, '{"half');
  assert.equal(readJson(path), null);
  const [kept] = readdirSync(dir);
  assert.match(kept, /^a\.json\.unreadable-\d+$/);
  assert.equal(readFileSync(join(dir, kept), 'utf8'), '{"half');
});
