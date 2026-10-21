export const round = (n) => Math.round(n * 10) / 10;
// Whether the segment p–q passes through box b, by sampling; boxes are wider than the step.
export const cuts = (p, q, b) => {
  for (let i = 1; i < 40; i++) {
    const x = p[0] + (q[0] - p[0]) * i / 40, y = p[1] + (q[1] - p[1]) * i / 40;
    if (x > b.x - 2 && x < b.x + b.w + 2 && y > b.y - 2 && y < b.y + b.h + 2) return true;
  }
  return false;
};
// A point a fraction t of the way along a polyline, by length.
export const along = (pts) => {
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
export const smooth = (pts) => {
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
export const cubic = (p0, p1, p2, p3) => (t) => {
  const u = 1 - t;
  return [0, 1].map((k) => u * u * u * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * p3[k]);
};
