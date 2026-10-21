import { layout, round, H } from './layout.js';
import { words } from './validate.js';

// Words are estimated at build time from an average advance of the page sans at 13px; the page
// squeezes a word that still overflows.
const WORD_EM = 7.4;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Everything a role's diagram node needs: its live label markup and the widest word it can show.
function nodeFor(r) {
  const verb = r.kind === 'verb' || r.kind === 'operation';
  const id = verb ? `v-${r.key}` : r.key;
  const longest = Math.max(r.key.length, ...words(r).map((w) => w.length));
  const label = r.kind === 'fixed'
    ? `<text>${esc(r.key)}</text>`
    : verb
      ? `<text class="vb" data-v="${id}" data-form="0" data-cap="">${esc(r.key)}</text>`
      : `<text class="r" data-r="${id}" data-plural="" data-cap="">${esc(r.key)}</text>`;
  return { id, kind: verb ? 'verb' : r.kind, label, w: Math.ceil(longest * WORD_EM + 20) };
}

function draw({ boxes, edges, width, height }, nodes, self) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const node = (b) => {
    const n = byId.get(b.id);
    const cls = ['sc-node', n.kind, b.id === self && 'self'].filter(Boolean).join(' ');
    const rx = n.kind === 'verb' ? H / 2 : 4;
    const text = n.label.replace('<text', `<text x="${round(b.x + b.w / 2)}" y="${round(b.y + b.h / 2)}" data-fit="${b.w - 12}"`);
    return `<a class="${cls}" href="#t-${b.id}"><rect x="${round(b.x)}" y="${round(b.y)}" width="${b.w}" height="${b.h}" rx="${rx}"/>${text}</a>`;
  };
  const edge = (e) => `<path class="sc-edge${e.symmetric ? ' sym' : ''}${e.feed ? ' feed' : ''}" d="${e.d}"/>${e.label ? `<text class="sc-rel" x="${round(e.lx)}" y="${round(e.ly)}">${esc(e.label)}</text>` : ''}`;
  return `<svg class="sc-diagram" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-hidden="true">${edges.map(edge).join('')}${boxes.map(node).join('')}</svg>`;
}

// Drawn once per page; every diagram's edges point at it.
export const DEFS = '<svg class="sc-defs" width="0" height="0" aria-hidden="true"><defs><marker id="sc-arrow" viewBox="0 0 8 8" refX="7.5" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L8,4 L0,8 z"/></marker></defs></svg>';

function linksOf(ix, relName) {
  const pickKey = (r) => (r.kind === 'verb' || r.kind === 'operation' ? `v-${r.key}` : r.key);
  return [...ix.roles, ...ix.verbs].flatMap((r) => (r.links || []).map((l) => ({ from: pickKey(r), to: l.to, rel: l.rel, label: relName(l.rel) })));
}

// The whole job: every role or verb with at least one link. Null when nothing links.
export function mapDiagram(ix, relName = (r) => r) {
  const edges = linksOf(ix, relName);
  if (!edges.length) return null;
  const linked = new Set(edges.flatMap((e) => [e.from, e.to]));
  const nodes = [...ix.roles, ...ix.verbs].map(nodeFor).filter((n) => linked.has(n.id));
  return draw(layout(nodes, edges), nodes, null);
}

// One role and the roles it links to, in either direction. Null when it has no links.
export function roleDiagram(ix, key, relName = (r) => r) {
  const edges = linksOf(ix, relName).filter((e) => e.from === key || e.to === key);
  if (!edges.length) return null;
  const near = new Set(edges.flatMap((e) => [e.from, e.to]));
  const nodes = [...ix.roles, ...ix.verbs].map(nodeFor).filter((n) => near.has(n.id));
  return draw(layout(nodes, edges), nodes, key);
}
