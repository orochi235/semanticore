import { RELATIONS } from './relations.js';

// Relations that make the source a piece or kind of the target: the target sits a row above.
const HIER = new Set(['kind of', 'instance of', 'part of', 'attribute of', 'member of', 'state of']);
export const H = 26;
const PAD = 12;
const ROW_GAP = 64;
const GAP = 32;
const WAY = 4;
const MAX_ROW = 680;
const STAGGER = H + 20;
const CLEAR = 10;
const WAY_GAP = 14;
// Relation labels are estimated at build time from an average advance of the page sans at 11px.
const LABEL_EM = 6.2;

export const round = (n) => Math.round(n * 10) / 10;
// Whether the segment p–q passes through box b, by sampling; boxes are wider than the step.
const cuts = (p, q, b) => {
  for (let i = 1; i < 40; i++) {
    const x = p[0] + (q[0] - p[0]) * i / 40, y = p[1] + (q[1] - p[1]) * i / 40;
    if (x > b.x - 2 && x < b.x + b.w + 2 && y > b.y - 2 && y < b.y + b.h + 2) return true;
  }
  return false;
};
// A point a fraction t of the way along a polyline, by length.
const along = (pts) => {
  const lens = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
  const total = lens.reduce((a, b) => a + b, 0);
  return (t) => {
    let d = t * total;
    for (let i = 0; i < lens.length; i++) {
      if (d <= lens[i] || i === lens.length - 1) { const f = lens[i] ? Math.min(1, d / lens[i]) : 0; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f]; }
      d -= lens[i];
    }
  };
};
// A curve through every point (Catmull-Rom as cubic Béziers), with a sampler along its length.
const smooth = (pts) => {
  const p = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  let d = `M${round(pts[0][0])},${round(pts[0][1])}`;
  const samples = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const c1 = [0, 1].map((k) => p(i)[k] + (p(i + 1)[k] - p(i - 1)[k]) / 6);
    const c2 = [0, 1].map((k) => p(i + 1)[k] - (p(i + 2)[k] - p(i)[k]) / 6);
    d += ` C${round(c1[0])},${round(c1[1])} ${round(c2[0])},${round(c2[1])} ${round(p(i + 1)[0])},${round(p(i + 1)[1])}`;
    const seg = cubic(p(i), c1, c2, p(i + 1));
    for (let s = 1; s <= 12; s++) samples.push(seg(s / 12));
  }
  return { d, at: along(samples) };
};
const cubic = (p0, p1, p2, p3) => (t) => {
  const u = 1 - t;
  return [0, 1].map((k) => u * u * u * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * p3[k]);
};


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
    row.forEach((id, j) => {
      const w = width.get(id);
      let left = j ? right[j - 1] + gapBefore(j) : 0;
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
    if (!row.length) return;
    const end = Math.max(...row.map((id) => box.get(id).x + box.get(id).w));
    const shift = (widest - end) / 2;
    row.forEach((id) => { box.get(id).x += shift; });
  });

  const center = (b) => [b.x + b.w / 2, b.y + b.h / 2];
  const clip = (b, tx, ty) => {
    const [cx, cy] = center(b);
    const dx = tx - cx, dy = ty - cy;
    const t = Math.min(dx ? b.w / 2 / Math.abs(dx) : Infinity, dy ? b.h / 2 / Math.abs(dy) : Infinity);
    return [cx + dx * t, cy + dy * t];
  };
  const geo = lines.map((e) => {
    const a = box.get(e.from), b = box.get(e.to);
    const back = merged.has(`${e.to}\n${e.from}`);
    const sameRow = rowOf.get(e.from) === rowOf.get(e.to);
    const row = rows[rowOf.get(e.from)];
    const adjacent = sameRow && Math.abs(row.indexOf(e.from) - row.indexOf(e.to)) === 1;
    if (sameRow && !adjacent) {
      const [ax] = center(a), [bx] = center(b);
      const lift = 22 + 6 * Math.abs(row.indexOf(e.from) - row.indexOf(e.to));
      const top = a.y - lift;
      return { ...e, d: `M${round(ax)},${a.y} C${round(ax)},${round(top)} ${round(bx)},${round(top)} ${round(bx)},${b.y}`, at: cubic([ax, a.y], [ax, top], [bx, top], [bx, b.y]), top };
    }
    // Leaving a staggered row, an edge that would cross the row's other line first runs straight
    // up or down through the gap beside it.
    const exit = (x, other) => {
      if (!x.lane) return [];
      const up = rowOf.get(other) < rowOf.get(x.id);
      if (up !== x.dropped) return [];
      const from = center(x), to = center(box.get(e.via.length ? e.via[x === a ? 0 : e.via.length - 1] : other));
      const crosses = rows[rowOf.get(x.id)].some((id) => id !== x.id && !isWay(id) && box.get(id).dropped !== x.dropped && cuts(from, to, box.get(id)));
      return crosses ? [[from[0], up ? x.lane[0] : x.lane[1]]] : [];
    };
    const mid = [...exit(a, e.to), ...e.via.map((id) => center(box.get(id))), ...exit(b, e.from).reverse()];
    if (!sameRow && mid.length) return { ...e, ...smooth([clip(a, ...mid[0]), ...mid, clip(b, ...mid[mid.length - 1])]) };
    const [bx, by] = center(b);
    const [ax, ay] = center(a);
    const [x1, y1] = clip(a, bx, by);
    const [x2, y2] = clip(b, ax, ay);
    if (!back) return { ...e, d: `M${round(x1)},${round(y1)} L${round(x2)},${round(y2)}`, at: along([[x1, y1], [x2, y2]]) };
    // A pair linked both ways bows apart so the two edges and their labels stay separate.
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    const nx = -(y2 - y1) / len * 14, ny = (x2 - x1) / len * 14;
    const mx = (x1 + x2) / 2 + nx, my = (y1 + y2) / 2 + ny;
    return { ...e, d: `M${round(x1)},${round(y1)} Q${round(mx)},${round(my)} ${round(x2)},${round(y2)}`, at: cubic([x1, y1], [x1 + (mx - x1) * 2 / 3, y1 + (my - y1) * 2 / 3], [x2 + (mx - x2) * 2 / 3, y2 + (my - y2) * 2 / 3], [x2, y2]) };
  });

  // Each label takes the first spot along its edge that clears the boxes and the labels before it.
  const real = ids.map((id) => box.get(id));
  const taken = real.map((b) => [b.x - 2, b.y - 2, b.x + b.w + 2, b.y + b.h + 2]);
  const hits = (r) => taken.some((o) => r[0] < o[2] && r[2] > o[0] && r[1] < o[3] && r[3] > o[1]);
  for (const g of geo) {
    const w = labelW(g);
    const rect = ([x, y]) => [x - w / 2 - 3, y - 8, x + w / 2 + 3, y + 7];
    const spot = [0.5, 0.38, 0.62, 0.28, 0.72, 0.2, 0.8].map(g.at).find((p) => !hits(rect(p))) || g.at(0.5);
    [g.lx, g.ly] = spot;
    taken.push(rect(spot));
  }

  // Fit the frame to everything drawn, labels and arcs included.
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const grow = (x0, y0, x1, y1) => { minX = Math.min(minX, x0); minY = Math.min(minY, y0); maxX = Math.max(maxX, x1); maxY = Math.max(maxY, y1); };
  for (const b of real) grow(b.x, b.y, b.x + b.w, b.y + b.h);
  for (const g of geo) {
    const w = labelW(g);
    grow(g.lx - w / 2, g.ly - 9, g.lx + w / 2, g.ly + 5);
    if (g.top !== undefined) grow(g.lx, g.top, g.lx, g.top);
  }
  const dx = PAD - minX, dy = PAD - minY;
  for (const b of box.values()) { b.x += dx; b.y += dy; }
  const moved = geo.map(({ at, via, labels, ...g }) => ({
    ...g,
    d: g.d.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, x, y) => `${round(+x + dx)},${round(+y + dy)}`),
    lx: g.lx + dx,
    ly: g.ly + dy,
  }));
  return { boxes: ids.map((id) => box.get(id)), edges: moved, width: Math.ceil(maxX - minX + 2 * PAD), height: Math.ceil(maxY - minY + 2 * PAD) };
}
