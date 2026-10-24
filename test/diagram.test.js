import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { layout } from '../src/layout.js';
import { mapDiagram } from '../src/diagram.js';
import { indexJob, validate } from '../src/validate.js';
import { render } from '../src/render.js';

const load = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const JOBS = ['../examples/queue.json', '../examples/history.json', '../examples/semanticore.json', '../reference/2026-09-15-vocabulary.json'];
const pickKey = (r) => (r.kind === 'verb' || r.kind === 'operation' ? `v-${r.key}` : r.key);

function graph(job) {
  const ix = indexJob(job);
  const edges = [...ix.roles, ...ix.verbs].flatMap((r) => (r.links || []).map((l) => ({ from: pickKey(r), to: l.to, rel: l.rel, label: l.rel })));
  const linked = new Set(edges.flatMap((e) => [e.from, e.to]));
  const nodes = [...ix.roles, ...ix.verbs].map((r) => ({ id: pickKey(r), w: 40 + 7 * r.key.length })).filter((n) => linked.has(n.id));
  return { nodes, edges };
}

for (const path of JOBS) {
  test(`${path}: no two boxes overlap`, () => {
    const { boxes } = layout(...Object.values(graph(load(path))));
    for (const [i, a] of boxes.entries()) {
      for (const b of boxes.slice(i + 1)) {
        const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
        assert.ok(apart, `${a.id} overlaps ${b.id}`);
      }
    }
  });

  test(`${path}: a whole sits above its parts and kinds`, () => {
    const { nodes, edges } = graph(load(path));
    const at = new Map(layout(nodes, edges).boxes.map((b) => [b.id, b]));
    for (const e of edges.filter((e) => ['part of', 'member of', 'attribute of', 'kind of', 'instance of', 'state of'].includes(e.rel))) {
      assert.ok(at.get(e.to).y < at.get(e.from).y, `${e.from} ${e.rel} ${e.to}`);
    }
  });

  test(`${path}: the same job lays out the same way every time`, () => {
    const ix = indexJob(load(path));
    assert.equal(mapDiagram(ix), mapDiagram(indexJob(load(path))));
  });
}

test('every box fits its role’s longest candidate', () => {
  const job = load('../examples/queue.json');
  const svg = mapDiagram(indexJob(job));
  const lease = job.roles.find((r) => r.key === 'lease');
  const longest = Math.max(...lease.groups.flatMap((g) => g.words).map((w) => w.word.length));
  const width = +svg.match(/<a class="sc-node[^"]*" href="#t-lease"><rect [^>]*width="(\d+)"/)[1];
  assert.ok(width >= longest * 7, `${width}px for ${longest} letters`);
});

test('diagrams lists which kinds a page draws', () => {
  const job = load('../examples/queue.json');
  const count = (html) => [(html.match(/<div class="sc-map">/g) || []).length, (html.match(/<div class="gloss">(?:(?!<\/div>).)*<svg class="sc-diagram"/g) || []).length];
  const [map, roles] = count(render(job));
  assert.equal(map, 1);
  assert.ok(roles > 0);
  assert.deepEqual(count(render({ ...job, diagrams: ['roles'] })), [0, roles]);
  assert.deepEqual(count(render({ ...job, diagrams: ['map'] })), [1, 0]);
  assert.deepEqual(count(render({ ...job, diagrams: [] })), [0, 0]);
});

test('a diagrams entry other than map or roles fails validation', () => {
  const job = { ...load('../examples/queue.json'), diagrams: ['map', 'venn'] };
  assert.match(validate(job).errors.join('\n'), /diagrams must be a list/);
});

for (const path of JOBS) {
  test(`${path}: the map fits the column`, () => {
    const svg = mapDiagram(indexJob(load(path)));
    const width = +svg.match(/viewBox="0 0 (\d+) /)[1];
    // The page column, measured inside the map's border at desktop width.
    assert.ok(width <= 747, `${width}px`);
  });

  test(`${path}: the map stays under 400px tall, so it fits a window`, () => {
    const height = +mapDiagram(indexJob(load(path))).match(/viewBox="0 0 \d+ (\d+)"/)[1];
    assert.ok(height <= 400, `${height}px`);
  });
}

test('links that share a target and a relation draw one label', () => {
  const svg = mapDiagram(indexJob(load('../examples/semanticore.json')));
  const labels = [...svg.matchAll(/<text class="sc-rel"[^>]*>([^<]*)</g)].map((m) => m[1]);
  // pick's five states join into one trunk; informal and important each keep their own.
  assert.equal(labels.filter((l) => l === 'state of').length, 3);
  assert.equal(labels.filter((l) => l === 'kind of').length, 1);
});
