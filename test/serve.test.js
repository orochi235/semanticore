import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from '../src/serve.js';

const JOB = new URL('../examples/semanticore.json', import.meta.url).pathname;

// The page is rebuilt on a 150ms debounce, so every check polls rather than sleeps once.
async function pageHas(port, text, ms = 4000) {
  const until = Date.now() + ms;
  for (;;) {
    const body = await (await fetch(`http://localhost:${port}/`)).text();
    if (body.includes(text)) return true;
    if (Date.now() > until) return false;
    await new Promise((ok) => setTimeout(ok, 50));
  }
}

function setStatus(path, status, { replace }) {
  const job = JSON.parse(readFileSync(path, 'utf8'));
  job.status = status;
  const text = JSON.stringify(job, null, 2);
  if (!replace) return writeFileSync(path, text);
  // What sed -i and most editors do: write a new file, then rename it over the old one. The job
  // keeps its path and loses its inode.
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, text);
  renameSync(tmp, path);
}

test('the page keeps rebuilding when the job is replaced rather than written in place', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'semanticore-serve-'));
  const job = join(dir, 'job.json');
  cpSync(JOB, job);
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const { ready, close } = serve(job, { port: 0, model: 'sonnet' });
  const port = await ready;
  t.after(() => close());

  assert.ok(await pageHas(port, 'semanticore'), 'serves the job at startup');

  setStatus(job, 'WRITTEN-IN-PLACE', { replace: false });
  assert.ok(await pageHas(port, 'WRITTEN-IN-PLACE'), 'rebuilds after a write in place');

  setStatus(job, 'REPLACED-ONCE', { replace: true });
  assert.ok(await pageHas(port, 'REPLACED-ONCE'), 'rebuilds after the file is replaced');

  setStatus(job, 'REPLACED-TWICE', { replace: true });
  assert.ok(await pageHas(port, 'REPLACED-TWICE'), 'the watch survived the first replacement');
});
