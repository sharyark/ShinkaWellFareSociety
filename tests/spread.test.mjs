import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spread } from '../src/staff/spread.js';

const GAP = 40;
const minDistance = (pts) => {
  let min = Infinity;
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++) min = Math.min(min, Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y));
  return min;
};

test('markers far apart stay where they are', () => {
  const pts = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 100 }];
  assert.deepEqual(spread(pts, GAP), pts.map((p, i) => ({ ...p, cx: p.x, cy: p.y, group: i })));
});

test('markers on the same spot fan out without overlapping', () => {
  for (const n of [2, 3, 5, 12]) {
    const pts = Array.from({ length: n }, () => ({ x: 200, y: 200 }));
    const out = spread(pts, GAP);
    assert.ok(minDistance(out) >= GAP - 1e-9, `n=${n}`);
    const cx = out.reduce((s, p) => s + p.x, 0) / n;
    const cy = out.reduce((s, p) => s + p.y, 0) / n;
    assert.ok(Math.hypot(cx - 200, cy - 200) < 1e-6, 'centred on the shared spot');
  }
});

test('a chain of close markers is one group and keeps its left-right order', () => {
  const pts = [{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 60, y: 0 }, { x: 500, y: 500 }];
  const out = spread(pts, GAP);
  assert.ok(minDistance(out.slice(0, 3)) >= GAP - 1e-9);
  assert.ok(out[0].x < out[2].x, 'west stays west of east');
  assert.deepEqual(out[3], { x: 500, y: 500, cx: 500, cy: 500, group: 3 });
  assert.deepEqual([out[0].cx, out[0].cy], [30, 0]);
  assert.equal(new Set(out.slice(0, 3).map((p) => p.group)).size, 1);
  assert.notEqual(out[0].group, out[3].group);
});
