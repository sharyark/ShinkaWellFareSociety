// Positions for map markers so none overlap on screen. Points closer than `gap` pixels
// (directly or through a chain of neighbours) form a group, and a group's markers sit
// evenly on a circle around the group's centre, in the same order as their real
// directions from it. Returns one { x, y, cx, cy, group } per input point, in input order:
// (cx, cy) is the centre of the point's group (the point itself when it stands alone) and
// `group` is the same number for every point in one group.
export function spread(points, gap) {
  const parent = points.map((_, i) => i);
  const root = (i) => (parent[i] === i ? i : (parent[i] = root(parent[i])));
  for (let i = 0; i < points.length; i++)
    for (let j = i + 1; j < points.length; j++)
      if (Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y) < gap) parent[root(i)] = root(j);

  const groups = new Map();
  points.forEach((_, i) => {
    const r = root(i);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r).push(i);
  });

  const out = points.map((p, i) => ({ x: p.x, y: p.y, cx: p.x, cy: p.y, group: root(i) }));
  for (const members of groups.values()) {
    if (members.length < 2) continue;
    const cx = members.reduce((s, i) => s + points[i].x, 0) / members.length;
    const cy = members.reduce((s, i) => s + points[i].y, 0) / members.length;
    // Neighbours on the circle must be at least `gap` apart: chord = 2r·sin(π/n).
    const radius = Math.max(gap * 0.8, gap / (2 * Math.sin(Math.PI / members.length)));
    const angle = (i) => {
      const dx = points[i].x - cx;
      const dy = points[i].y - cy;
      // Points on the same spot have no direction; keep their input order.
      return Math.hypot(dx, dy) < 0.5 ? i * 1e-3 - Math.PI / 2 : Math.atan2(dy, dx);
    };
    const ordered = [...members].sort((a, b) => angle(a) - angle(b));
    const start = angle(ordered[0]);
    ordered.forEach((i, k) => {
      const a = start + (2 * Math.PI * k) / members.length;
      out[i] = { x: cx + radius * Math.cos(a), y: cy + radius * Math.sin(a), cx, cy, group: out[i].group };
    });
  }
  return out;
}
