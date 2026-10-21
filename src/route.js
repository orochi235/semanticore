import { round, cuts, along, smooth, cubic } from './curves.js';

const PAD = 12;
const TRUNK = 24;

// Arrows and labels for boxes already placed by layout(), framed with padding.
export function route({ ids, rows, rowOf, box, lines, merged, isWay, labelW, H, STAGGER, GAP }) {
  // The gaps an edge can thread in each tier of a staggered row, including past either end.
  const tiers = new Map();
  rows.forEach((row, i) => {
    const real = row.filter((id) => !isWay(id)).map((id) => box.get(id));
    if (!real[0]?.lane) return;
    tiers.set(i, [false, true].map((dropped) => {
      const t = real.filter((b) => b.dropped === dropped).sort((p, q) => p.x - q.x);
      return [t[0].x - GAP / 2, ...t.slice(1).map((b, k) => (t[k].x + t[k].w + b.x) / 2), t[t.length - 1].x + t[t.length - 1].w + GAP / 2];
    }));
  });

  const center = (b) => [b.x + b.w / 2, b.y + b.h / 2];
  const clip = (b, tx, ty) => {
    const [cx, cy] = center(b);
    const dx = tx - cx, dy = ty - cy;
    const t = Math.min(dx ? b.w / 2 / Math.abs(dx) : Infinity, dy ? b.h / 2 / Math.abs(dy) : Infinity);
    return [cx + dx * t, cy + dy * t];
  };
  // Three or more links into one role by the same relation from the same side join into one trunk
  // with one label, so a role many things are a kind or state of is not a knot of arrows.
  const bundles = new Map();
  for (const e of lines) {
    const rf = rowOf.get(e.from), rt = rowOf.get(e.to);
    if (rf === rt || e.symmetric || merged.has(`${e.to}\n${e.from}`)) continue;
    const k = `${e.to}\n${e.label}\n${rf > rt}`;
    if (!bundles.has(k)) bundles.set(k, []);
    bundles.get(k).push(e);
  }
  const joins = [];
  for (const members of bundles.values()) {
    if (members.length < 3) continue;
    const { to, label } = members[0];
    const b = box.get(to);
    const below = rowOf.get(members[0].from) > rowOf.get(to);
    const jy = below ? (b.lane && !b.dropped ? b.lane[1] + 8 : b.y + b.h + TRUNK) : (b.lane && b.dropped ? b.lane[0] - 8 : b.y - TRUNK);
    const j = { id: to, x: b.x + b.w / 2, y: jy, w: 0, h: 0, below, label };
    for (const e of members) e.join = j;
    joins.push(j);
  }

  // Arrows meeting one side of a box spread along it in the order of their far ends, so they
  // arrive side by side instead of at one point.
  const sides = new Map();
  const meet = (id, top, far, set) => {
    const k = `${id}\n${top}`;
    if (!sides.has(k)) sides.set(k, []);
    sides.get(k).push({ far, set });
  };
  for (const e of lines) {
    const ra = rowOf.get(e.from), rb = rowOf.get(e.to);
    if (ra === rb) continue;
    const [ax] = center(box.get(e.from)), [bx] = center(box.get(e.to));
    meet(e.from, rb < ra, bx, (x) => { e.portFrom = x; });
    if (!e.join) meet(e.to, ra < rb, ax, (x) => { e.portTo = x; });
  }
  for (const j of joins) meet(j.id, !j.below, j.x, (x) => { j.x = x; });
  for (const [k, ends] of sides) {
    const b = box.get(k.split('\n')[0]);
    const step = ends.length > 1 ? Math.min(16, b.w * 0.6 / (ends.length - 1)) : 0;
    ends.sort((p, q) => p.far - q.far).forEach((end, i) => end.set(b.x + b.w / 2 + (i - (ends.length - 1) / 2) * step));
  }
  const port = (b, x, other) => [x, other[1] < b.y ? b.y : b.y + b.h];
  const trunks = joins.map((j) => {
    const b = box.get(j.id);
    const end = [j.x, j.below ? b.y + b.h : b.y];
    return { from: j.id, to: j.id, label: j.label, symmetric: false, d: `M${round(j.x)},${round(j.y)} L${round(end[0])},${round(end[1])}`, at: along([[j.x, j.y], end]) };
  });
  const geo = lines.map((e) => {
    const a = box.get(e.from), b = e.join || box.get(e.to);
    const back = merged.has(`${e.to}\n${e.from}`);
    const sameRow = rowOf.get(e.from) === rowOf.get(e.to);
    const row = rows[rowOf.get(e.from)];
    const adjacent = sameRow && Math.abs(row.indexOf(e.from) - row.indexOf(e.to)) === 1;
    if (sameRow && !adjacent) {
      const [ax] = center(a), [bx] = center(b);
      const lift = 22 + 6 * Math.abs(row.indexOf(e.from) - row.indexOf(e.to));
      // In a staggered row only two top-tier boxes arc over; anything else arcs under the lane,
      // since a box's center line clears its row's other tier.
      if (a.lane && (a.dropped || b.dropped)) {
        const ya = a.y + a.h, yb = b.y + b.h, low = a.lane[1] + lift - 16;
        return { ...e, d: `M${round(ax)},${ya} C${round(ax)},${round(low)} ${round(bx)},${round(low)} ${round(bx)},${yb}`, at: cubic([ax, ya], [ax, low], [bx, low], [bx, yb]), top: low };
      }
      const top = a.y - lift;
      return { ...e, d: `M${round(ax)},${a.y} C${round(ax)},${round(top)} ${round(bx)},${round(top)} ${round(bx)},${b.y}`, at: cubic([ax, a.y], [ax, top], [bx, top], [bx, b.y]), top };
    }
    // Through a staggered row an edge passes the gap in the near tier closest to its straight line,
    // then the far tier's gap closest to that.
    const [sx] = center(a), [tx] = center(b);
    const pts = e.via.flatMap((id, k) => {
      const v = box.get(id);
      if (!v.threads) return [center(v)];
      const want = sx + (tx - sx) * (k + 1) / (e.via.length + 1);
      const down = rowOf.get(e.to) > rowOf.get(e.from);
      const [near, far] = down ? tiers.get(rowOf.get(id)) : [...tiers.get(rowOf.get(id))].reverse();
      const closest = (xs, to) => xs.reduce((p, q) => (Math.abs(q - to) < Math.abs(p - to) ? q : p));
      const n = closest(near, want), f = closest(far, (n + want) / 2);
      const top = v.y + H / 2, bottom = v.y + STAGGER + H / 2;
      return down ? [[n, top], [f, bottom]] : [[n, bottom], [f, top]];
    });
    // Leaving a staggered row, an edge that would cross the row's other line first runs straight
    // up or down through the gap beside it.
    const exit = (x, other) => {
      if (!x.lane) return [];
      const up = rowOf.get(other) < rowOf.get(x.id);
      if (up !== x.dropped) return [];
      const from = center(x), to = pts.length ? pts[x === a ? 0 : pts.length - 1] : center(box.get(other));
      const crosses = rows[rowOf.get(x.id)].some((id) => id !== x.id && !isWay(id) && box.get(id).dropped !== x.dropped && cuts(from, to, box.get(id)));
      return crosses ? [[from[0], up ? x.lane[0] : x.lane[1]]] : [];
    };
    const mid = [...exit(a, e.to), ...pts, ...exit(b, e.from).reverse()];
    const head = (m) => (e.portFrom !== undefined ? port(a, e.portFrom, m) : clip(a, ...m));
    const tail = (m) => (e.portTo !== undefined ? port(b, e.portTo, m) : clip(b, ...m));
    if (!sameRow && mid.length) return { ...e, ...smooth([head(mid[0]), ...mid, tail(mid[mid.length - 1])]), ...(e.join && { label: '', feed: true }) };
    const [bx, by] = center(b);
    const [ax, ay] = center(a);
    const [x1, y1] = head([bx, by]);
    const [x2, y2] = tail([ax, ay]);
    if (e.join) return { ...e, label: '', feed: true, d: `M${round(x1)},${round(y1)} L${round(x2)},${round(y2)}` };
    if (!back) return { ...e, d: `M${round(x1)},${round(y1)} L${round(x2)},${round(y2)}`, at: along([[x1, y1], [x2, y2]]) };
    // A pair linked both ways bows apart so the two edges and their labels stay separate.
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    const nx = -(y2 - y1) / len * 14, ny = (x2 - x1) / len * 14;
    const mx = (x1 + x2) / 2 + nx, my = (y1 + y2) / 2 + ny;
    return { ...e, d: `M${round(x1)},${round(y1)} Q${round(mx)},${round(my)} ${round(x2)},${round(y2)}`, at: cubic([x1, y1], [x1 + (mx - x1) * 2 / 3, y1 + (my - y1) * 2 / 3], [x2 + (mx - x2) * 2 / 3, y2 + (my - y2) * 2 / 3], [x2, y2]) };
  }).concat(trunks);

  // Each label takes the first spot along its edge that clears the boxes and the labels before it.
  const real = ids.map((id) => box.get(id));
  const taken = real.map((b) => [b.x - 2, b.y - 2, b.x + b.w + 2, b.y + b.h + 2]);
  const hits = (r) => taken.some((o) => r[0] < o[2] && r[2] > o[0] && r[1] < o[3] && r[3] > o[1]);
  const overlap = (r) => taken.reduce((s, o) => s + Math.max(0, Math.min(r[2], o[2]) - Math.max(r[0], o[0])) * Math.max(0, Math.min(r[3], o[3]) - Math.max(r[1], o[1])), 0);
  for (const g of geo) {
    if (!g.label) continue;
    const w = labelW(g);
    const rect = ([x, y]) => [x - w / 2 - 3, y - 8, x + w / 2 + 3, y + 7];
    const spots = [0.5, 0.38, 0.62, 0.28, 0.72, 0.2, 0.8, 0.44, 0.56, 0.33, 0.67, 0.24, 0.76, 0.15, 0.85].map(g.at);
    const spot = spots.find((p) => !hits(rect(p))) || spots.reduce((p, q) => (overlap(rect(q)) < overlap(rect(p)) ? q : p));
    [g.lx, g.ly] = spot;
    taken.push(rect(spot));
  }

  // Fit the frame to everything drawn, labels and arcs included.
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const grow = (x0, y0, x1, y1) => { minX = Math.min(minX, x0); minY = Math.min(minY, y0); maxX = Math.max(maxX, x1); maxY = Math.max(maxY, y1); };
  for (const b of real) grow(b.x, b.y, b.x + b.w, b.y + b.h);
  for (const g of geo) {
    if (!g.label) continue;
    const w = labelW(g);
    grow(g.lx - w / 2, g.ly - 9, g.lx + w / 2, g.ly + 5);
    if (g.top !== undefined) grow(g.lx, g.top, g.lx, g.top);
  }
  const dx = PAD - minX, dy = PAD - minY;
  for (const b of box.values()) { b.x += dx; b.y += dy; }
  const moved = geo.map(({ at, via, labels, join, ...g }) => ({
    ...g,
    d: g.d.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, x, y) => `${round(+x + dx)},${round(+y + dy)}`),
    ...(g.label && { lx: g.lx + dx, ly: g.ly + dy }),
  }));
  return { boxes: ids.map((id) => box.get(id)), edges: moved, width: Math.ceil(maxX - minX + 2 * PAD), height: Math.ceil(maxY - minY + 2 * PAD) };
}
