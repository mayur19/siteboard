import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Scorer } from '../src/score/scorer.js';
import type { Truth } from '../src/score/types.js';

const truths: Truth[] = [
  { id: 'a', case: 'moved', replot: false, orphan: false, x: 10, y: 10 },
  { id: 'b', case: 'moved', replot: true, orphan: false, x: 0, y: 0 },
  { id: 'c', case: 'deleted', replot: false, orphan: true },
  { id: 'd', case: 'replaced', replot: false, orphan: true },
  { id: 'e', case: 'unchanged', replot: false, orphan: false, x: 5, y: 5 },
];

test('hand-worked scoring', () => {
  const s = new Scorer();
  s.add(truths, [
    { id: 'a', orphan: false, x: 10.6, y: 10.7 }, // 0.92 mm: hit
    { id: 'b', orphan: false, x: 1.01, y: 0 }, // 1.01 mm: miss
    { id: 'c', orphan: true }, // hit
    { id: 'd', orphan: false, x: 0, y: 0 }, // missed orphan
    { id: 'e', orphan: true }, // false orphan
    { id: 'zzz', orphan: true }, // unknown id
  ]);
  const r = s.report();
  assert.equal(r.markups, 5);
  assert.equal(r.positioned, 3);
  assert.equal(r.positionedHits, 1);
  assert.equal(r.orphans, 2);
  assert.equal(r.orphansFlagged, 1);
  assert.equal(r.missedOrphans, 1);
  assert.equal(r.falseOrphans, 1);
  assert.equal(r.unknownResults, 1);
  assert.equal(r.replot.total, 1);
  assert.equal(r.replot.hits, 0);
  assert.equal(r.byCase.moved.hits, 1);
  assert.equal(r.pass.all, false);
});

test('missing results are misses', () => {
  const s = new Scorer();
  s.add(truths, []);
  const r = s.report();
  assert.equal(r.positionedHits + r.orphansFlagged, 0);
  assert.equal(r.missing, 5);
});

test('a perfect answer passes only when every case is present', () => {
  const s = new Scorer();
  s.add(truths, truths.map((t) => ({ id: t.id, orphan: t.orphan, x: t.x, y: t.y })));
  const r = s.report();
  assert.equal(r.pass.placed, true);
  assert.equal(r.pass.orphans, true);
  assert.equal(r.pass.cases, false, 'rotated, rescaled, ... have no markups');
});
