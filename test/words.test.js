import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { splitIdentifier, splitCode, scan } from '../skills/semanticore-scan/words.mjs';

const dir = mkdtempSync(join(tmpdir(), 'sc-words-'));
after(() => rmSync(dir, { recursive: true, force: true }));

test('identifiers split on case, underscores and acronyms, dropping stopwords and short parts', () => {
  assert.deepEqual(splitIdentifier('leaseRenewalTimeout'), ['lease', 'renewal', 'timeout']);
  assert.deepEqual(splitIdentifier('HTTPJobQueue'), ['job', 'queue']);
  assert.deepEqual(splitIdentifier('lease_retry_count'), ['lease', 'retry']);
  assert.deepEqual(splitIdentifier('id'), []);
});

test('comments go to prose and string literals go nowhere', () => {
  const ts = splitCode('const lease = "worker text"; // the lease holder\n/* renewal */ `tmpl`', '.ts');
  assert.match(ts.code, /lease/);
  assert.doesNotMatch(ts.code, /worker|holder|renewal|tmpl/);
  assert.match(ts.prose, /holder/);
  assert.match(ts.prose, /renewal/);
  assert.doesNotMatch(ts.prose, /worker|tmpl/);
  const py = splitCode('def renew(): # extends the lease\n    """Docstring about holders."""\n    return "x"', '.py');
  assert.doesNotMatch(py.code, /extends|holders/);
  assert.match(py.prose, /extends/);
  assert.match(py.prose, /holders/);
});

test('scan counts code and prose separately, ranks by files, and skips vendored directories', () => {
  writeFileSync(join(dir, 'a.ts'), 'import {\n  type Lease as L,\n  type Other,\n} from "./b";\nexport class JobQueue { lease: Lease; renewLease() {} }');
  writeFileSync(join(dir, 'b.ts'), 'const lease = new Lease();');
  writeFileSync(join(dir, 'README.md'), 'A lease is held by one worker. Leases expire.');
  mkdirSync(join(dir, 'node_modules'));
  writeFileSync(join(dir, 'node_modules/x.js'), 'lease lease lease worker');
  const { words, types } = scan(dir);
  const lease = words.find((w) => w.word === 'lease');
  assert.deepEqual(lease, { word: 'lease', code: 6, prose: 2, files: 3 });
  assert.equal(words[0].word, 'lease');
  assert.deepEqual(words.find((w) => w.word === 'worker'), { word: 'worker', code: 0, prose: 1, files: 1 });
  assert.deepEqual(types.map((t) => t.type), ['JobQueue']);
});
