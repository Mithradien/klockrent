import test from 'node:test';
import assert from 'node:assert/strict';
import { smooth } from '../public/charts.js';

test('kurvan går genom punkterna och skjuter aldrig över', () => {
  const pts = [[0, 100], [10, 100], [20, 60], [30, 60], [40, 10]];
  const c = [...smooth(pts).matchAll(/C([^C]+)/g)].map(m => m[1].split(' ').map(Number));
  c.forEach((s, i) => {
    assert.deepEqual(s.slice(4), pts[i + 1]);
    const lo = Math.min(pts[i][1], pts[i + 1][1]), hi = Math.max(pts[i][1], pts[i + 1][1]);
    for (const y of [s[1], s[3]]) assert.ok(y >= lo - 1e-9 && y <= hi + 1e-9);
  });
});
