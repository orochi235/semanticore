import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { acquireLock, readJson, writeAtomic } from '../src/store.js';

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

test('a held lock refuses a second holder and names the first, until it is released', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'semanticore-store-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'a.lock');
  const lock = acquireLock(path);
  lock.note({ port: 4870 });
  assert.throws(() => acquireLock(path), { code: 'ELOCKED', message: new RegExp(`held by process ${process.pid} on port 4870`) });
  lock.release();
  assert.equal(existsSync(path), false);
  const next = acquireLock(path);
  lock.release();
  assert.equal(existsSync(path), true, 'a spent lock cannot drop its successor');
  next.release();
});

test('a lock left by a dead process, or unreadable, is taken over', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'semanticore-store-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'a.lock');
  const { pid } = spawnSync(process.execPath, ['-e', '']);
  for (const left of [JSON.stringify({ pid, port: 4870 }), '']) {
    writeFileSync(path, left);
    acquireLock(path);
    assert.equal(readJson(path).pid, process.pid);
  }
});
