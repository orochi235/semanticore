import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AXES, VENN } from '../src/relations.js';

test('relations.md lists exactly the relations in src/relations.js, by axis', () => {
  const doc = readFileSync(new URL('../relations.md', import.meta.url), 'utf8');
  const sections = doc.slice(0, doc.indexOf('## Marginal cases')).split(/^### /m).slice(1);
  assert.deepEqual(sections.map((s) => s.split('\n')[0].split(':')[0].trim().toLowerCase()), AXES.map(([a]) => a));
  sections.forEach((s, i) => {
    const rows = [...s.matchAll(/^\| \*\*([^|*]+)\*\* \| ([^|]+?) \|/gm)].map((m) => [m[1], m[2]]);
    assert.deepEqual(rows, AXES[i][2], `axis ${AXES[i][0]}`);
  });
});

test('every contrast relation shades a different set of Venn regions', () => {
  const contrast = AXES.find(([a]) => a === 'contrast')[2].map(([rel]) => rel);
  assert.deepEqual(Object.keys(VENN).sort(), [...contrast].sort());
  const shadings = contrast.map((rel) => [...VENN[rel]].sort().join(','));
  assert.equal(new Set(shadings).size, shadings.length);
  for (const regions of Object.values(VENN)) {
    assert.ok(regions.length > 0 && regions.length < 4);
    for (const r of regions) assert.ok(['a', 'ab', 'b', 'n'].includes(r));
  }
});
