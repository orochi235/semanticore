import { RELATIONS } from './relations.js';
import { round } from './curves.js';
import { route } from './route.js';

export { round };

// Relations that make the source a piece or kind of the target: the target sits a row above.
const HIER = new Set(['kind of', 'instance of', 'part of', 'attribute of', 'member of', 'state of']);
export const H = 26;
const ROW_GAP = 40;
const GAP = 32;
const WAY = 4;
const MAX_ROW = 680;
const STAGGER = H + 20;
const CLEAR = 10;
const WAY_GAP = 14;
// Relation labels are estimated at build time from an average advance of the page sans at 11px.
const LABEL_EM = 6.2;

// Nodes are { id, w }; edges { from, to, rel, label }. Returns boxes and edge geometry in one frame.
export function layout(nodes, edges) {
  const ids = nodes.map((n) => n.id);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const up = new Map(ids.map((id) => [id, []]));
  const anchored = new Set();
  for (const e of edges) {
    if (!HIER.has(e.rel)) continue;
    up.get(e.from).push(e.to);
    anchored.add(e.from); anchored.add(e.to);
  }

  const rank = new Map();
  const visiting = new Set();
  const rankOf = (id) => {
    if (rank.has(id)) return rank.get(id);
    if (visiting.has(id)) return -1;
    visiting.add(id);
    let r = 0;
    for (const p of up.get(id)) { const pr = rankOf(p); if (pr >= 0) r = Math.max(r, pr + 1); }
    visiting.delete(id);
    rank.set(id, r);
    return r;
  };
  for (const id of ids) if (anchored.has(id)) rankOf(id);

  // A role outside every hierarchy sits a row below the role it links to most.
  const neighbors = new Map(ids.map((id) => [id, []]));
  for (const e of edges) { neighbors.get(e.from).push(e.to); neighbors.get(e.to).push(e.from); }
  for (let changed = true; changed;) {
    changed = false;
    for (const id of ids) {
      if (rank.has(id)) continue;
      const tally = new Map();
      for (const n of neighbors.get(id)) if (rank.has(n)) tally.set(n, (tally.get(n) || 0) + 1);
      if (!tally.size) continue;
      const [best] = [...tally].sort((a, b) => b[1] - a[1] || ids.indexOf(a[0]) - ids.indexOf(b[0]))[0];
      rank.set(id, rank.get(best) + 1);
      changed = true;
    }
  }
  for (const id of ids) if (!rank.has(id)) rank.set(id, 0);

  // A row too wide even staggered sends its roles outside every hierarchy down a row, last first.
  const tight = (row) => {
    const ws = row.map((id) => byId.get(id).w);
    const flat = ws.reduce((s, w) => s + w, 0) + GAP * (ws.length - 1);
    if (flat <= MAX_ROW || ws.length <= 2) return flat;
    return ws.reduce((s, w, j) => s + (j ? Math.max(w / 2, CLEAR) + CLEAR : w), 0) + ws[ws.length - 1] / 2;
  };
  for (let r = 0; r <= Math.max(...rank.values()); r++) {
    for (;;) {
      const row = ids.filter((id) => rank.get(id) === r);
      const free = row.filter((id) => !anchored.has(id));
      if (!free.length || tight(row) <= MAX_ROW) break;
      rank.set(free[free.length - 1], r + 1);
    }
  }

  // Merge links between the same two roles in the same direction into one edge with both labels.
  const merged = new Map();
  for (const e of edges) {
    const k = `${e.from}\n${e.to}`;
    if (merged.has(k)) merged.get(k).labels.push(e.label);
    else merged.set(k, { from: e.from, to: e.to, rel: e.rel, labels: [e.label], symmetric: RELATIONS[e.rel] === e.rel });
  }
  const lines = [...merged.values()].map((e) => ({ ...e, label: e.labels.join(', '), via: [] }));
  const labelW = (e) => e.label.length * LABEL_EM;

  const used = [...new Set(rank.values())].sort((a, b) => a - b);
  let rows = used.map((r) => ids.filter((id) => rank.get(id) === r));
  const rowOf = new Map();
  const index = () => rows.forEach((row, i) => row.forEach((id) => rowOf.set(id, i)));
  const width = new Map(nodes.map((n) => [n.id, n.w]));
  const adj = new Map(ids.map((id) => [id, []]));
  const join = (a, b) => { adj.get(a).push(b); adj.get(b).push(a); };

  // Barycenter sweeps: each row is ordered by where its neighbors in other rows sit.
  const sweep = () => {
    const posOf = (id) => { const row = rows[rowOf.get(id)]; return row.indexOf(id) - (row.length - 1) / 2; };
    for (let pass = 0; pass < 8; pass++) {
      const order = pass % 2 ? [...rows.keys()].reverse() : [...rows.keys()];
      for (const i of order) {
        const bary = new Map(rows[i].map((id) => {
          const ns = adj.get(id).filter((n) => rowOf.get(n) !== i);
          return [id, ns.length ? ns.reduce((s, n) => s + posOf(n), 0) / ns.length : posOf(id)];
        }));
        rows[i] = [...rows[i]].sort((a, b) => bary.get(a) - bary.get(b));
      }
    }
  };
  index();
  for (const e of lines) join(e.from, e.to);
  sweep();

  // An edge that skips rows passes through a waypoint in each row it crosses, so the ordering and
  // spacing below route it between boxes instead of through them.
  for (const id of ids) adj.set(id, []);
  lines.forEach((e, k) => {
    const ra = rowOf.get(e.from), rb = rowOf.get(e.to);
    const step = rb > ra ? 1 : -1;
    let prev = e.from;
    for (let r = ra + step; Math.abs(rb - ra) > 1 && r !== rb; r += step) {
      const id = `\0${k}:${r}`;
      rows[r].push(id); rowOf.set(id, r); width.set(id, WAY); adj.set(id, []);
      join(prev, id); e.via.push(id); prev = id;
    }
    join(prev, e.to);
  });
  const isWay = (id) => id[0] === '\0';
  sweep();

  // A row wider than the page column staggers: every other box drops half a row, so the row packs
  // into about half its width and each dropped box's edges pass between the boxes above it.
  const box = new Map();
  let widest = 0, y = 0;
  rows.forEach((row) => {
    const gapBefore = (j) => {
      const prev = row[j - 1], id = row[j];
      if (isWay(prev) || isWay(id)) return WAY_GAP;
      const between = lines.filter((e) => (e.from === prev && e.to === id) || (e.from === id && e.to === prev));
      return Math.max(GAP, ...between.map((e) => labelW(e) + 20));
    };
    const flat = row.reduce((s, id, j) => s + width.get(id) + (j ? gapBefore(j) : 0), 0);
    const stagger = flat > MAX_ROW && row.filter((id) => !isWay(id)).length > 2;
    let x = 0;
    const right = [], center = [];
    // A staggered row takes no waypoints: an edge crossing it threads a gap in each tier instead.
    const placed = stagger ? row.filter((id) => !isWay(id)) : row;
    if (stagger) row.filter(isWay).forEach((id) => box.set(id, { id, y, w: WAY, h: H, threads: true }));
    placed.forEach((id, j) => {
      const w = width.get(id);
      let left = j ? right[j - 1] + gapBefore(row.indexOf(id)) : 0;
      // Each box centers past its neighbor's edge, so every edge leaving a box vertically clears it.
      if (stagger && j) left = Math.max(j > 1 ? right[j - 2] + GAP : 0, right[j - 1] + CLEAR - w / 2, center[j - 1] + CLEAR);
      const dropped = stagger && j % 2 === 1;
      box.set(id, { id, x: left, y: y + (dropped ? STAGGER : 0), w, h: H, dropped, lane: stagger ? [y - 6, y + STAGGER + H + 6] : null });
      right[j] = left + w;
      center[j] = left + w / 2;
      x = Math.max(x, left + w);
    });
    widest = Math.max(widest, x);
    y += H + ROW_GAP + (stagger ? STAGGER : 0);
  });
  rows.forEach((row) => {
    const real = row.filter((id) => !box.get(id).threads);
    if (!real.length) return;
    const end = Math.max(...real.map((id) => box.get(id).x + box.get(id).w));
    const shift = (widest - end) / 2;
    real.forEach((id) => { box.get(id).x += shift; });
  });
  return route({ ids, rows, rowOf, box, lines, merged, isWay, labelW, H, STAGGER, GAP });
}
